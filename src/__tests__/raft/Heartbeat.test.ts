import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createMockRaftNode, cleanupNode, waitFor } from "../utils/TestHelpers";
import { IRaftNode } from "../../raft/interface/IRaftNode";
import { handleAppendEntries } from "../../raft/handlers/AppendEntriesHandler";

describe("Heartbeat Mechanism", () => {
	let leader: IRaftNode;
	let follower: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode("leader", ["follower"], "leader");
		follower = createMockRaftNode("follower", ["leader"], "follower");
		leader.state.persistent.currentTerm = 5;
		follower.state.persistent.currentTerm = 5;
	});

	afterEach(() => {
		cleanupNode(leader);
		cleanupNode(follower);
	});

	it("should accept heartbeat from valid leader", async () => {
		const response = await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [], // Empty = heartbeat
			leaderCommit: -1,
		});

		expect(response.success).toBe(true);
		expect(response.term).toBe(5);
	});

	it("should reset election timeout on heartbeat receipt", async () => {
		await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: -1,
		});

		expect(follower.resetElectionTimeout).toHaveBeenCalled();
	});

	it("should reject heartbeat from leader with lower term", async () => {
		follower.state.persistent.currentTerm = 10;

		const response = await handleAppendEntries(follower, {
			term: 5, // Lower than follower's term
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: -1,
		});

		expect(response.success).toBe(false);
		expect(response.term).toBe(10);
	});

	it("should update term if heartbeat has higher term", async () => {
		follower.state.persistent.currentTerm = 3;

		const response = await handleAppendEntries(follower, {
			term: 10,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: -1,
		});

		expect(response.success).toBe(true);
		expect(follower.state.persistent.currentTerm).toBe(10);
	});

	it("should step down to follower on receiving valid heartbeat (if candidate)", async () => {
		follower.state.role = "candidate";
		follower.state.persistent.currentTerm = 5;

		await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: -1,
		});

		// After receiving heartbeat with same/higher term, should step down
		// (This behavior is in checkAndUpdateTerm)
		expect(follower.state.role).toBe("follower");
	});
});

describe("Heartbeat Frequency", () => {
	it("should define heartbeat interval constant", () => {
		const { HEARTBEAT_INTERVAL } = require("../../constants/constants");
		expect(HEARTBEAT_INTERVAL).toBeDefined();
		expect(HEARTBEAT_INTERVAL).toBe(1000); // 1 second
	});

	it("should have election timeout greater than heartbeat interval", () => {
		const {
			HEARTBEAT_INTERVAL,
			ELECTION_TIMEOUT_MIN,
		} = require("../../constants/constants");

		expect(ELECTION_TIMEOUT_MIN).toBeGreaterThan(HEARTBEAT_INTERVAL);
		expect(ELECTION_TIMEOUT_MIN).toBeGreaterThanOrEqual(2000); // At least 2x heartbeat
	});
});

describe("Heartbeat with Commit Index", () => {
	let follower: IRaftNode;

	beforeEach(() => {
		follower = createMockRaftNode("follower", [], "follower");
		follower.state.persistent.currentTerm = 5;
		follower.state.persistent.log = [
			{ term: 1, command: "set", args: ["k1", "v1"] },
			{ term: 2, command: "set", args: ["k2", "v2"] },
			{ term: 3, command: "set", args: ["k3", "v3"] },
		];
		follower.state.volatile.commitIndex = -1;
	});

	afterEach(() => {
		cleanupNode(follower);
	});

	it("should update commitIndex from leader's leaderCommit", async () => {
		expect(follower.state.volatile.commitIndex).toBe(-1);

		await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: 2, // Leader has committed up to index 2
		});

		expect(follower.state.volatile.commitIndex).toBe(2);
	});

	it("should not update commitIndex beyond own log length", async () => {
		follower.state.persistent.log = [
			{ term: 1, command: "set", args: ["k1", "v1"] },
		]; // Only 1 entry

		await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: 10, // Leader claims commit at 10, but follower only has 1 entry
		});

		// Should cap at log.length - 1 = 0
		expect(follower.state.volatile.commitIndex).toBe(0);
	});

	it("should not decrease commitIndex", async () => {
		follower.state.volatile.commitIndex = 5;

		await handleAppendEntries(follower, {
			term: 5,
			leaderId: "leader",
			prevLogIndex: -1,
			prevLogTerm: 0,
			entries: [],
			leaderCommit: 2, // Lower than current commitIndex
		});

		// commitIndex should not decrease
		expect(follower.state.volatile.commitIndex).toBe(5);
	});
});
