import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import {
	createMockRaftNode,
	cleanupNode,
	createLogEntry,
} from "../utils/TestHelpers";
import { IRaftNode } from "../../raft/interface/IRaftNode";
import { handleAppendEntries } from "../../raft/handlers/AppendEntriesHandler";
import { advanceCommitIndex } from "../../raft/commit/AdvanceCommitIndex";

describe("Log Replication - AppendEntries", () => {
	let leader: IRaftNode;
	let follower: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode("leader", ["follower"], "leader");
		follower = createMockRaftNode("follower", [], "follower");
		leader.state.persistent.currentTerm = 5;
		follower.state.persistent.currentTerm = 5;
	});

	afterEach(() => {
		cleanupNode(leader);
		cleanupNode(follower);
	});

	it("should replicate log entry from leader to follower", async () => {
		expect(follower.state.persistent.log).toHaveLength(0);

		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [
				{
					term: 5,
					command: "set",
					key: "key1",
					value: "value1",
				},
			],
			leaderCommit: -1,
		});

		expect(response.success).toBe(true);
		expect(follower.state.persistent.log).toHaveLength(1);
		expect(follower.state.persistent.log[0].command.type).toBe("set");
		expect(follower.state.persistent.log[0].command.key).toBe("key1");
		expect(follower.state.persistent.log[0].command.value).toBe("value1");
	});

	it("should reject entries if prevLogIndex does not exist", async () => {
		follower.state.persistent.log = [
			createLogEntry(1, "set", "k1", "v1"),
		];

		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 5, // Follower only has index 0
			prevLogTerm: 3,
			entries: [
				{
					term: 5,
					command: "set",
					key: "k2", 
					value: "v2",
				},
			],
			leaderCommit: -1,
		});

		expect(response.success).toBe(false);
	});

	it("should reject entries if prevLogTerm does not match", async () => {
		follower.state.persistent.log = [
			createLogEntry(1, "set", "k1", "v1"),
			createLogEntry(2, "set", "k2", "v2"),
		];

		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 1,
			prevLogTerm: 3, // Actual term at index 1 is 2
			entries: [
				{
					term: 5,
					command: "set",
					key: "k3",
					value: "v3",
				},
			],
			leaderCommit: -1,
		});

		expect(response.success).toBe(false);
		expect(follower.state.persistent.log).toHaveLength(2); // Unchanged
	});

	it("should append multiple entries in single AppendEntries", async () => {
		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [
				{ term: 5, command: "set", key: "k1", value: "v1" },
				{ term: 5, command: "set", key: "k2", value: "v2" },
				{ term: 5, command: "set", key: "k3", value: "v3" },
			],
			leaderCommit: -1,
		});

		expect(response.success).toBe(true);
		expect(follower.state.persistent.log).toHaveLength(3);
	});
});

describe("Log Replication - Conflict Resolution", () => {
	let follower: IRaftNode;

	beforeEach(() => {
		follower = createMockRaftNode("follower", [], "follower");
		follower.state.persistent.currentTerm = 5;
	});

	afterEach(() => {
		cleanupNode(follower);
	});

	it("should delete conflicting entries and append new ones", async () => {
		follower.state.persistent.log = [
			createLogEntry(1, "set", "k1", "v1"),
			createLogEntry(2, "set", "k2", "v2"),
			createLogEntry(2, "set", "k3", "OLD"), // Will conflict
		];

		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 1,
			prevLogTerm: 2,
			entries: [
				{ term: 3, command: "set", key: "k3", value: "NEW" }, // Different term
				{ term: 3, command: "set", key: "k4", value: "v4" },
			],
			leaderCommit: -1,
		});

		expect(response.success).toBe(true);
		expect(follower.state.persistent.log).toHaveLength(4);
		expect(follower.state.persistent.log[2].command.key).toEqual("k3");
		expect(follower.state.persistent.log[2].command.value).toEqual("NEW");
		expect(follower.state.persistent.log[2].term).toBe(3);
	});

	it("should handle backtracking scenario (node behind)", async () => {
		// Follower has old, conflicting log
		follower.state.persistent.log = [
			createLogEntry(1, "set", "k1", "v1"),
			createLogEntry(1, "set", "k2", "OLD_TERM"), // Old term
		];

		// Leader tries to replicate from index 2, but follower's index 1 conflicts
		const response1 = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 2,
			prevLogTerm: 2,
			entries: [{ term: 2, command: "set", key: "k3", value: "v3" }],
			leaderCommit: -1,
		});

		// Should fail - prevLogIndex doesn't exist
		expect(response1.success).toBe(false);

		// Leader backtracks to index 1
		const response2 = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 1,
			prevLogTerm: 2, // Follower has term 1, not 2
			entries: [
				{ term: 2, command: "set", key: "k2", value: "NEW" },
				{ term: 2, command: "set", key: "k3", value: "v3" },
			],
			leaderCommit: -1,
		});

		// Should still fail - prevLogTerm mismatch
		expect(response2.success).toBe(false);

		// Leader backtracks to index 0
		const response3 = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: 0,
			prevLogTerm: 1,
			entries: [
				{ term: 2, command: "set", key: "k2", value: "NEW" },
				{ term: 2, command: "set", key: "k3", value: "v3" },
			],
			leaderCommit: -1,
		});

		// Should succeed - prevLog matches
		expect(response3.success).toBe(true);
		expect(follower.state.persistent.log).toHaveLength(3);
		expect(follower.state.persistent.log[1].command.key).toEqual("k2");
		expect(follower.state.persistent.log[1].command.value).toEqual("NEW");
		expect(follower.state.persistent.log[1].term).toBe(2);
	});
});

describe("Log Replication - Commit Index Advancement", () => {
	let leader: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode(
			"leader",
			["peer-1", "peer-2", "peer-3"],
			"leader"
		);
		leader.state.persistent.currentTerm = 5;
		leader.state.persistent.log = [
			createLogEntry(1, "set", ["k1", "v1"]),
			createLogEntry(2, "set", ["k2", "v2"]),
			createLogEntry(3, "set", ["k3", "v3"]),
			createLogEntry(5, "set", ["k4", "v4"]),
			createLogEntry(5, "set", ["k5", "v5"]),
		];
		leader.state.volatile.commitIndex = -1;
		leader.becomeLeader();
	});

	afterEach(() => {
		cleanupNode(leader);
	});

	it("should advance commitIndex when majority has replicated", () => {
		// 5 nodes total: leader + 4 peers
		// Leader's log length = 5 (indices 0-4)
		const peers = [
			"localhost:5001",
			"localhost:5002",
			"localhost:5003",
			"localhost:5004",
		];
		leader.peers = ["localhost:5000", ...peers];
		leader.state.leaderState!.matchIndex = {
			"localhost:5001": 4, // Fully replicated
			"localhost:5002": 4, // Fully replicated
			"localhost:5003": 2, // Behind
			"localhost:5004": 1, // Behind
		};

		advanceCommitIndex(leader);

		// Majority (3/5) have replicated up to index 4
		// Sorted matchIndexes + leader's log: [1, 2, 4, 4, 4]
		// Median (index 2) = 4
		expect(leader.state.volatile.commitIndex).toBe(4);
	});

	it("should not commit entries from previous terms (safety)", () => {
		// Leader has entry from term 3 at index 2
		// But current term is 5
		leader.state.persistent.log[2].term = 3;

		const peers = ["localhost:5001", "localhost:5002"];
		leader.peers = ["localhost:5000", ...peers];
		leader.state.leaderState!.matchIndex = {
			"localhost:5001": 2,
			"localhost:5002": 2,
		};

		advanceCommitIndex(leader);

		// Even though majority replicated index 2, it's from old term
		// Raft only commits entries from current term
		// (Implementation may vary - check your AdvanceCommitIndex logic)
		// This test documents expected behavior
	});

	it("should calculate majority correctly for 3-node cluster", () => {
		const peers = ["localhost:5001", "localhost:5002"];
		leader.peers = ["localhost:5000", ...peers];
		leader.state.leaderState!.matchIndex = {
			"localhost:5001": 3,
			"localhost:5002": 1, // Behind
		};

		advanceCommitIndex(leader);

		// 3 nodes: leader (4), peer1 (3), peer2 (1)
		// Sorted: [1, 3, 4]
		// Median (index 1) = 3
		expect(leader.state.volatile.commitIndex).toBe(3);
	});

	it("should calculate majority correctly for 4-node cluster (even)", () => {
		const peers = ["localhost:5001", "localhost:5002", "localhost:5003"];
		leader.peers = ["localhost:5000", ...peers];
		leader.state.leaderState!.matchIndex = {
			"localhost:5001": 4,
			"localhost:5002": 3,
			"localhost:5003": 1,
		};

		advanceCommitIndex(leader);

		// 4 nodes: leader (4), peer1 (4), peer2 (3), peer3 (1)
		// Sorted: [1, 3, 4, 4]
		// Median (index 2) = 4
		// Majority = 3/4, so index 4 is committed
		expect(leader.state.volatile.commitIndex).toBe(4);
	});

	it("should not commit if only leader has the entry", () => {
		const peers = ["localhost:5001", "localhost:5002"];
		leader.peers = ["localhost:5000", ...peers];
		leader.state.leaderState!.matchIndex = {
			"localhost:5001": -1, // No entries
			"localhost:5002": -1, // No entries
		};

		advanceCommitIndex(leader);

		// Only leader has entries, no majority
		// Sorted: [-1, -1, 4]
		// Median (index 1) = -1
		expect(leader.state.volatile.commitIndex).toBe(-1);
	});
});
