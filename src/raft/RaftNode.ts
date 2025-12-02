import { RaftNodeState } from "./RaftState";
import { loadPersistentState } from "./PersistentStore";
import { DATA_DIRECTORY } from "../constants/constants";
import { IRaftNode } from "./interface/IRaftNode";
import { createRaftClient } from "../rpc/client/RaftRpcClient";

// Import modularized functions
import { handleAppendEntries } from "./handlers/AppendEntriesHandler";
import { handleApplyMembership } from "./handlers/MembershipHandler";
import { startHeartbeat, sendHeartbeat } from "./timers/HeartbeatTimer";
import { resetElectionTimeout } from "./timers/ElectionTimer";
import { stepDown } from "./transitions/StepDown";
import { becomeLeader } from "./transitions/BecomeLeader";
import { getPrevLogIndex, getPrevLogTerm } from "./utils/LogUtils";
import { handleRequestVote } from "./handlers/RequestVoteHandler";
import { startElection } from "./timers/StartElection";
import { ProtoLogEntry } from "../proto/raft";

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

	const node: IRaftNode = {
		id: config.id,
		peers: persistent.clusterMembers.length > 0 ? persistent.clusterMembers : config.peers,
		address: config.address,
		contactAddress: config.contactAddress,
		currentLeader: config.currentLeader,
		state,
		electionTimer: null,
		heartbeatTimer: null,
		rpcClients,

		handleAppendEntries: function (req) {
			return handleAppendEntries(this, req);
		},

		handleRequestVote: async function (req) {
			return handleRequestVote(this, req);
		},

		handleExecute: async function (req) {
			return { status: "todo", result: "result" };
		},

		handleRequestLog: async function (req) {
			const entries: ProtoLogEntry[] = [];
			return { entries };
		},

		handleApplyMembership: function (req) {
			return handleApplyMembership(this, req);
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

		appendLog: () => {},

		getPrevLogIndex: function () {
			return getPrevLogIndex(this);
		},

		getPrevLogTerm: function (index) {
			return getPrevLogTerm(this, index);
		},

		resetElectionTimeout: function () {
			resetElectionTimeout(this);
		},
	};

	return node;
}
