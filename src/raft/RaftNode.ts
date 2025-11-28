import { RaftNodeState } from "./RaftState";
import { loadPersistentState, savePersistentState } from "./PersistentStore";
import {
	AppendEntriesRequest,
	AppendEntriesResponse,
	ApplyMembershipRequest,
	ApplyMembershipResponse,
} from "../proto/raft";
import { toInternalLog, toProtoLog } from "../rpc/server/helpers/ConvertLog";
import {
	DATA_DIRECTORY,
	ELECTION_TIMEOUT_MAX,
	ELECTION_TIMEOUT_MIN,
	HEARTBEAT_INTERVAL,
} from "../utils/constants/constants";
import { IRaftNode } from "./interface/IRaftNode";
import {
	createRaftClient,
	sendAppendEntries,
} from "../rpc/client/RaftRpcClient";

// Function buat create/ctr node
export function createRaftNode(config: {
	id: string;
	peers: string[];
	address: string;
	contactAddress: string | null;
	currentLeader: string | null;
}): IRaftNode {
	const persistent = loadPersistentState(DATA_DIRECTORY, config.id);
	const state: RaftNodeState = {
		role: config.contactAddress ? "follower" : "leader",
		persistent,
		volatile: {
			commitIndex: -1,
			lastApplied: -1,
		},
		leaderState: config.contactAddress
			? null
			: {
					nextIndex: Object.fromEntries(
						config.peers.map((p) => [p, persistent.log.length])
					),
					matchIndex: Object.fromEntries(config.peers.map((p) => [p, 0])),
			  },
	};
	const rpcClients = Object.fromEntries(
		config.peers.map((p) => [p, createRaftClient(p)])
	);

	return {
		id: config.id,
		peers: config.peers,
		address: config.address,
		contactAddress: config.contactAddress,
		currentLeader: config.currentLeader,
		state,
		electionTimer: null,
		heartbeatTimer: null,

		// T8 (Follower-side AppendEntries)
		handleAppendEntries: async function (
			req: AppendEntriesRequest
		): Promise<AppendEntriesResponse> {
			const node = this as IRaftNode;

			let currentTerm = node.state.persistent.currentTerm;
			const leaderTerm = req.term;

			// Outdated term -> reject
			if (leaderTerm < currentTerm) {
				return {
					term: currentTerm,
					success: false,
				};
			}

			// Update term ikutin leader
			if (leaderTerm > currentTerm) {
				node.state.persistent.currentTerm = leaderTerm;
				currentTerm = leaderTerm;
				node.state.role = "follower";
				node.state.persistent.votedFor = null;

				savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
			}

			// prevlogIndex + term check
			if (req.prevLogIndex >= 0) {
				const prevEntry = node.state.persistent.log[req.prevLogIndex];

				if (!prevEntry) {
					return { term: node.state.persistent.currentTerm, success: false };
				}

				if (prevEntry.term !== req.prevLogTerm) {
					return { term: node.state.persistent.currentTerm, success: false };
					// TODO: Backtracking: Kirim appendentries lg, ulang ampe log cocok
				}
			}

			// Conflict handling (term berbeda)
			// misal leaderkirim index sama, term beda, follower apus entry until end of followers entry
			// intinya entry nya follwoer itu irrelevant kalo tidak fit sama term dan index leader
			let insertIndex = req.prevLogIndex + 1;
			const incomingInternalLog = toInternalLog(req.entries, insertIndex);

			for (let i = 0; i < incomingInternalLog.length; i++) {
				const localLog = node.state.persistent.log[insertIndex + i];
				const incoming = incomingInternalLog[i];

				if (localLog && incoming) {
					if (localLog.term !== incoming.term) {
						node.state.persistent.log = node.state.persistent.log.slice(
							0,
							insertIndex + i
						);

						break;
					}
				}
			}

			// append missing entries
			for (let i = 0; i < incomingInternalLog.length; i++) {
				const entry = incomingInternalLog[i];
				if (!entry) continue;
				const idx = insertIndex + i;

				if (idx >= node.state.persistent.log.length) {
					node.state.persistent.log.push(entry);
				}
			}

			// updt commitIndex
			if (req.leaderCommit > node.state.volatile.commitIndex) {
				node.state.volatile.commitIndex = Math.min(
					req.leaderCommit,
					node.state.persistent.log.length - 1
				);
			}

			savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
			node.resetElectionTimeout();
			return {
				term: node.state.persistent.currentTerm,
				success: true,
			};
		},

		// T7 (RequestVote)
		handleRequestVote: async (req) => {
			return {};
		},

		handleExecute: async function (req) {
			return { status: "not-implemented" };
		},

		handleRequestLog: async function (req) {
			return { log: [] };
		},

		startElection: () => {},

		// Heartbeat (only leaders send)
		startHeartbeat: function () {
			const node = this as IRaftNode;

			if (node.heartbeatTimer) {
				clearInterval(node.heartbeatTimer);
			}

			if (node.state.role !== "leader") {
				return;
			}

			// Send initial heartbeat immediately
			node.sendHeartbeat();

			// periodic heartbeat every heartbeat interval
			node.heartbeatTimer = setInterval(() => {
				// Double-check still a leader
				if (node.state.role === "leader") {
					node.sendHeartbeat();
				} else {
					// No longer leader, clear timer
					if (node.heartbeatTimer) {
						clearInterval(node.heartbeatTimer);
						node.heartbeatTimer = null;
					}
				}
			}, HEARTBEAT_INTERVAL); // 50ms with FAST mode
		},

		sendHeartbeat: async function () {
			const node = this as IRaftNode;

			console.log(
				`[${node.id}] Sending heartbeat to ${node.peers.length} peers (term ${node.state.persistent.currentTerm})`
			);

			// Send empty AppendEntries paralel ke smua peers
			const heartbeatPromises = node.peers.map(async (peerAddress) => {
				try {
					const leaderState = node.state.leaderState;
					if (!leaderState) return;

					const nextIdx = leaderState.nextIndex[peerAddress];
					if (nextIdx === undefined) return;

					const prevLogIndex = nextIdx - 1;
					const prevLogTerm = node.getPrevLogTerm(prevLogIndex);

					// create heartbeat
					const request = {
						term: node.state.persistent.currentTerm,
						leaderId: node.id,
						prevLogIndex: prevLogIndex,
						prevLogTerm: prevLogTerm,
						entries: [],
						leaderCommit: node.state.volatile.commitIndex,
					};

					// Send to peer
					const client = rpcClients[peerAddress];
					if (!client) {
						console.error(`[${node.id}] NO RPC CLIENT FOR PEER ${peerAddress}`);
						return;
					}
					const response = await sendAppendEntries(client, request);

					// Check response
					if (
						!response.success &&
						response.term > node.state.persistent.currentTerm
					) {
						// Peer has higher term -> STEPDOWN
						console.log(
							`[${node.id}] Stepping down: peer ${peerAddress} has higher term ${response.term}`
						);
						node.stepDown(response.term);
					}

					// Note: Untuk 9 (log replication), handle nextIndex/matchIndex updates here
				} catch (error: any) {
					// Peer is unreachable, log and continue
					console.error(
						`[${node.id}] Heartbeat to ${peerAddress} failed:`,
						error.message
					);
				}
			});

			// Wait for all heartbeats (fire-and-forget, but wait to catch errors)
			await Promise.allSettled(heartbeatPromises);
		},

		// Function used ketika ada term lebi tinggi -> step down
		stepDown: function (newTerm?: number) {
			const node = this as IRaftNode;

			const oldRole = node.state;
			const oldTerm = node.state.persistent.currentTerm;

			// 1) STOP HEARTBEAT TIMER (leader -> follower)
			if (node.heartbeatTimer !== null) {
				clearInterval(node.heartbeatTimer);
				node.heartbeatTimer = null;
			}

			// 2) STOP ELECTION TIMER (reset follower timer later)
			if (node.electionTimer !== null) {
				clearTimeout(node.electionTimer);
				node.electionTimer = null;
			}

			//update term, votedfor
			if (newTerm && newTerm > node.state.persistent.currentTerm) {
				node.state.persistent.currentTerm = newTerm;
				node.state.persistent.votedFor = null; // asumsi belom bisa vote until new term
				savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
			}

			console.log(
				`[${node.id}] Stepping down from ${oldRole} (term ${oldTerm} -> ${node.state.persistent.currentTerm})`
			);

			// become follower
			node.state.role = "follower";
			node.state.leaderState = null;

			node.resetElectionTimeout();
		},

		// Turn current node into leader
		becomeLeader: function () {
			const node = this as IRaftNode;
			console.log(
				`[${node.id}] Becoming LEADER for term ${node.state.persistent.currentTerm}`
			);

			node.state.role = "leader";
			node.currentLeader = node.address;

			// Initialize leaderState
			node.state.leaderState = {
				nextIndex: {},
				matchIndex: {},
			};

			// Init replication tracking
			node.peers.forEach((peer) => {
				// index next log entry yang mau dikirim (INI ANGGEP UDA PADA CATCH UP)
				node.state.leaderState!.nextIndex[peer] =
					node.state.persistent.log.length;

				// highest log entry known to be replicated (start at -1)
				node.state.leaderState!.matchIndex[peer] = -1;
			});

			if (node.electionTimer) {
				clearTimeout(node.electionTimer);
				node.electionTimer = null;
			}

			// Start sending heartbeats immediately
			node.startHeartbeat();

			console.log(
				`[${node.id}] Leader initialized with ${node.peers.length} peers`
			);
		},
		appendLog: () => {}, // T8-T9

		handleApplyMembership: async function (
			req: ApplyMembershipRequest
		): Promise<ApplyMembershipResponse> {
			const node = this as IRaftNode;
			const newNodeAddress = req.newNodeAddress;

			if (node.state.role !== "leader") {
				return {
					status: "redirected",
					leaderAddress: node.currentLeader || node.contactAddress || "",
					log: [],
					clusterAddresses: [],
				};
			}

			if (!node.peers.includes(newNodeAddress)) {
				node.peers.push(newNodeAddress);
			} else {
				return {
					status: "already-member",
					leaderAddress: node.address,
					log: toProtoLog(node.state.persistent.log),
					clusterAddresses: [node.address, ...node.peers],
				};
			}

			return {
				status: "success",
				leaderAddress: node.address,
				log: toProtoLog(node.state.persistent.log),
				clusterAddresses: [node.address, ...node.peers],
			};
		},

		// Dipake di T9 (AppendEntries Leader Side)
		getPrevLogIndex() {
			const node = this as IRaftNode;
			return (
				node.state.persistent.log[node.state.persistent.log.length - 1]
					?.index ?? -1
			);
		},

		getPrevLogTerm(index?: number) {
			const node = this as IRaftNode;
			if (index === undefined) {
				return (
					node.state.persistent.log[node.state.persistent.log.length - 1]
						?.term ?? 0
				);
			}
			return node.state.persistent.log[index]?.term ?? 0;
		},

		// T5-T6
		// Election timeout buat candidate/followers
		resetElectionTimeout: function () {
			const node = this as IRaftNode;

			if (node.electionTimer) {
				clearTimeout(node.electionTimer);
			}

			if (node.state.role === "leader") {
				return;
			}

			// Randomize timeout -> agar prevent split votes
			const timeout =
				ELECTION_TIMEOUT_MIN +
				Math.random() * (ELECTION_TIMEOUT_MAX - ELECTION_TIMEOUT_MIN);

			console.log(
				`[${node.id}] Election timeout set to ${timeout.toFixed(0)}ms`
			);

			// Set new election timer
			node.electionTimer = setTimeout(() => {
				// Double-check
				if (node.state.role !== "leader") {
					console.log(
						`[${node.id}] Election timeout expired, starting election`
					);
					node.startElection();
				}
			}, timeout);
		},
	};
}
