import { RaftNodeState } from "./RaftState";
import { loadPersistentState } from "./PersistentStore";
import { savePersistentState } from "./PersistentStore";
import { DATA_DIRECTORY } from "../constants/constants";
import { IRaftNode } from "./interface/IRaftNode";
import { createRaftClient } from "../rpc/client/RaftRpcClient";

// Import modularized functions
import { handleAppendEntries } from "./handlers/AppendEntriesHandler";
import { handleApplyMembership } from "./handlers/MembershipHandler";
import { handleRemoveMember } from "./handlers/RemoveMemberHandler";
import { startHeartbeat, sendHeartbeat } from "./timers/HeartbeatTimer";
import { resetElectionTimeout } from "./timers/ElectionTimer";
import { stepDown } from "./transitions/StepDown";
import { becomeLeader } from "./transitions/BecomeLeader";
import { getPrevLogIndex, getPrevLogTerm } from "./utils/LogUtils";
import { handleRequestVote } from "./handlers/RequestVoteHandler";
import { startElection } from "./timers/StartElection";
import { ProtoLogEntry } from "../proto/raft";
import { handleExecute } from "./handlers/ExecuteHandler";
import { handleRequestLog } from "./handlers/RequestLogHandler";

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
					// use -1 to indicate "nothing replicated yet" for peers
					matchIndex: Object.fromEntries(config.peers.map((p) => [p, -1])),
			  },
	};

	const rpcClients = Object.fromEntries(
		config.peers.map((p) => [p, createRaftClient(p)])
	);

	const node: IRaftNode = {
		id: config.id,
		peers: config.peers,
		address: config.address,
		contactAddress: config.contactAddress,
		currentLeader: config.currentLeader,
		state,
		electionTimer: null,
		heartbeatTimer: null,
		rpcClients,
		kvStore: {},

		handleAppendEntries: function (req) {
			return handleAppendEntries(this, req);
		},

		handleRequestVote: async function (req) {
			return handleRequestVote(this, req);
		},

		handleExecute: async function (req) {
			return handleExecute(this, req);
		},

		handleRequestLog: async function (req) {
			return handleRequestLog(this, req);
		},

		handleApplyMembership: function (req) {
			return handleApplyMembership(this, req);
		},

		handleRemoveMember: function (req) {
			return handleRemoveMember(this, req);
		},

		startElection: function () {
			startElection(this, this.rpcClients);
		},

		startHeartbeat: function () {
			startHeartbeat(this, this.rpcClients);
		},

		sendHeartbeat: function () {
			return sendHeartbeat(this, this.rpcClients);
		},

		stepDown: function (newTerm) {
			stepDown(this, newTerm);
		},

		becomeLeader: function () {
			becomeLeader(this);
		},

		appendLog: function (command) {
			// create internal entry with index = current length (append position)
			const newIndex = this.state.persistent.log.length;

			const internalEntry = {
				index: newIndex,
				term: this.state.persistent.currentTerm,
				command: command,
			};

			this.state.persistent.log.push(internalEntry);

			// persist immediately (durability)
			savePersistentState(DATA_DIRECTORY, this.id, this.state.persistent);

			// trigger replication asap (fire-and-forget)
			this.sendHeartbeat();
		},

		getPrevLogIndex: function () {
			return getPrevLogIndex(this);
		},

		getPrevLogTerm: function (index) {
			return getPrevLogTerm(this, index);
		},

		resetElectionTimeout: function () {
			resetElectionTimeout(this);
		},

		getClusterMembers: (): string[] => {
			const members = new Set<string>([node.address]);

			// Scan committed log entries for membership changes
			for (let i = 0; i <= state.volatile.commitIndex; i++) {
				const entry = state.persistent.log[i];
				if (!entry) continue;

				if (entry.command.type === "add-member" && entry.command.address) {
					members.add(entry.command.address);
				} else if (
					entry.command.type === "remove-member" &&
					entry.command.address
				) {
					members.delete(entry.command.address);
				}
			}

			return Array.from(members);
		},
	};

	return node;
}
