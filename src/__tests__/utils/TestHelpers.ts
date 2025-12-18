import { IRaftNode } from "../../raft/interface/IRaftNode";
import { RaftNodeState } from "../../raft/RaftState";
import { jest } from "@jest/globals";

const basePort = 5000;
function getNodePort(id: string, index: number = 0) {
	const match = id.match(/\d+$/); // ambil angka terakhir dari id
	if (match) return basePort + parseInt(match[0]);
	return basePort + index; // fallback kalau id tidak punya angka
}

/**
 * Creates a mock RaftNode for testing without gRPC dependencies
 */
export function createMockRaftNode(
	id: string,
	peers: string[] = [],
	role: "follower" | "candidate" | "leader" = "follower"
): IRaftNode {
	// namespace "test-" buat bedain test nodes
	const testNodeId = id.startsWith("test-") ? id : `test-${id}`;

	const state: RaftNodeState = {
		role,
		persistent: {
			currentTerm: 0,
			votedFor: null,
			log: [],
		},
		volatile: {
			commitIndex: -1,
			lastApplied: -1,
		},
		leaderState:
			role === "leader"
				? {
						nextIndex: {},
						matchIndex: {},
				  }
				: null,
	};

	// Initialize leader state for peers
	if (role === "leader") {
		peers.forEach(() => {
			// Will be initialized per peer address below
		});
	}

	const nodePort = getNodePort(testNodeId);
	const node = {
		id: testNodeId,
		address: `localhost:${nodePort}`,
		peers: [
			`localhost:${nodePort}`,
			...peers.map((_, i) => `localhost:${basePort + i + 1}`),
		],
		contactAddress: null,
		state,
		kvStore: {},
		electionTimer: null,
		heartbeatTimer: null,
		rpcClients: {},
		currentLeader: null,

		// Mock methods
		stepDown: jest.fn((newTerm: number) => {
			node.state!.role = "follower";
			node.state!.persistent.currentTerm = newTerm;
			node.state!.persistent.votedFor = null;
			node.state!.leaderState = null;
		}) as any,

		becomeLeader: jest.fn(() => {
			node.state!.role = "leader";
			node.state!.leaderState = {
				nextIndex: {},
				matchIndex: {},
			};
			node
				.peers!.filter((p) => p !== node.address)
				.forEach((peer) => {
					node.state!.leaderState!.nextIndex[peer] =
						node.state!.persistent.log.length;
					node.state!.leaderState!.matchIndex[peer] = -1;
				});
		}) as any,

		resetElectionTimeout: jest.fn() as any,

		getPrevLogTerm: jest.fn((index: number) => {
			if (index < 0 || index >= state.persistent.log.length) {
				return 0;
			}
			const entry = state.persistent.log[index];
			return entry ? entry.term : 0;
		}) as any,

		// Stub handlers (not used in unit tests)
		handleAppendEntries: jest.fn() as any,
		handleRequestVote: jest.fn() as any,
		handleApplyMembership: jest.fn() as any,
		handleRemoveMembership: jest.fn() as any,
		handleRemoveMember: jest.fn() as any,
		handleExecute: jest.fn() as any,
		handleRequestLog: jest.fn() as any,
		startElection: jest.fn() as any,
		sendHeartbeat: jest.fn() as any,
		startHeartbeat: jest.fn() as any,
		applyCommand: jest.fn() as any,
		appendLog: jest.fn() as any,
		replicateLog: jest.fn() as any,
		advanceCommit: jest.fn() as any,
		getPrevLogIndex: jest.fn() as any,
		getClusterMembers: jest.fn(() => {
			const members = new Set<string>([node.address]);
			for (let i = 0; i <= state.volatile.commitIndex; i++) {
				const entry = state.persistent.log[i];
				if (!entry) continue;
				if (entry.command.type === "add-member" && entry.command.address) {
					members.add(entry.command.address);
				} else if (entry.command.type === "remove-member" && entry.command.address) {
					members.delete(entry.command.address);
				}
			}
			return Array.from(members);
		}) as any,
	};

	// Initialize leader state for actual peer addresses
	if (role === "leader" && state.leaderState) {
		node.peers
			.filter((p) => p !== node.address)
			.forEach((peer) => {
				if (state.leaderState) {
					state.leaderState.nextIndex[peer] = 0;
					state.leaderState.matchIndex[peer] = -1;
				}
			});
	}

	return node as unknown as IRaftNode;
}

/**
 * Helper to wait for async operations
 */
export function waitFor(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Helper to create log entries for testing
 */
export function createLogEntry(
	term: number,
	commandType: "set" | "get" | "del" | "append" | "strln" | "ping",
	key?: string,
	value?: string
) {
	return {
		term,
		command: {
			type: commandType,
			key,
			value,
		},
	};
}

/**
 * Clean up timers from a node
 */
export function cleanupNode(node: IRaftNode): void {
	if (node.electionTimer) {
		clearTimeout(node.electionTimer);
		node.electionTimer = null;
	}
	if (node.heartbeatTimer) {
		clearInterval(node.heartbeatTimer);
		node.heartbeatTimer = null;
	}
}
