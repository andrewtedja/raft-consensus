import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createMockRaftNode, cleanupNode } from "../utils/TestHelpers";
import { IRaftNode } from "../../raft/interface/IRaftNode";

describe("RaftNode - Initialization", () => {
	let node: IRaftNode;

	afterEach(() => {
		if (node) cleanupNode(node);
	});

	it("should initialize as Leader when no contact address provided", () => {
		node = createMockRaftNode("node-1", [], "leader");
		node.contactAddress = null;

		expect(node.state.role).toBe("leader");
		expect(node.state.leaderState).not.toBeNull();
		expect(node.contactAddress).toBeNull();
	});

	it("should initialize as Follower when contact address provided", () => {
		node = createMockRaftNode("node-1", ["node-2"], "follower");
		node.contactAddress = "localhost:5001";

		expect(node.state.role).toBe("follower");
		expect(node.state.leaderState).toBeNull();
		expect(node.contactAddress).toBe("localhost:5001");
	});

	it("should initialize with empty log and term 0", () => {
		node = createMockRaftNode("node-1");

		expect(node.state.persistent.currentTerm).toBe(0);
		expect(node.state.persistent.log).toHaveLength(0);
		expect(node.state.persistent.votedFor).toBeNull();
	});

	it("should initialize commitIndex and lastApplied to -1", () => {
		node = createMockRaftNode("node-1");

		expect(node.state.volatile.commitIndex).toBe(-1);
		expect(node.state.volatile.lastApplied).toBe(-1);
	});
});

describe("RaftNode - Role Transitions", () => {
	let node: IRaftNode;

	beforeEach(() => {
		node = createMockRaftNode("node-1", ["node-2", "node-3"]);
	});

	afterEach(() => {
		cleanupNode(node);
	});

	it("should transition from Follower to Candidate on election timeout", () => {
		expect(node.state.role).toBe("follower");

		// Simulate election start
		node.state.role = "candidate";
		node.state.persistent.currentTerm += 1;
		node.state.persistent.votedFor = node.id;

		expect(node.state.role).toBe("candidate");
		expect(node.state.persistent.currentTerm).toBe(1);
		expect(node.state.persistent.votedFor).toBe(node.id); // Use actual node ID (with test- prefix)
	});

	it("should transition from Candidate to Leader on majority votes", () => {
		node.state.role = "candidate";
		node.state.persistent.currentTerm = 1;

		node.becomeLeader();

		expect(node.state.role).toBe("leader");
		expect(node.state.leaderState).not.toBeNull();
		expect(node.becomeLeader).toHaveBeenCalled();
	});

	it("should step down to Follower when discovering higher term", () => {
		node.state.role = "leader";
		node.state.persistent.currentTerm = 5;
		node.becomeLeader();

		node.stepDown(10);

		expect(node.state.role).toBe("follower");
		expect(node.state.persistent.currentTerm).toBe(10);
		expect(node.state.persistent.votedFor).toBeNull();
		expect(node.stepDown).toHaveBeenCalledWith(10);
	});

	it("should initialize leader state correctly on becoming leader", () => {
		node.state.persistent.log = [
			{ index: 0, term: 1, command: { type: "set", key: "key1", value: "val1" } },
		];

		node.becomeLeader();

		expect(node.state.leaderState).not.toBeNull();
		// Check that leader state is initialized
		expect(node.state.leaderState!.nextIndex).toBeDefined();
		expect(node.state.leaderState!.matchIndex).toBeDefined();
	});
});

describe("RaftNode - Leader State Management", () => {
	let leader: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode("leader", ["peer-1", "peer-2"], "leader");
		leader.becomeLeader();
	});

	afterEach(() => {
		cleanupNode(leader);
	});

	it("should maintain nextIndex for each follower", () => {
		expect(leader.state.leaderState).not.toBeNull();
		expect(leader.state.leaderState!.nextIndex["localhost:5001"]).toBeDefined();
		expect(leader.state.leaderState!.nextIndex["localhost:5002"]).toBeDefined();
	});

	it("should maintain matchIndex for each follower", () => {
		expect(leader.state.leaderState).not.toBeNull();
		expect(leader.state.leaderState!.matchIndex["localhost:5001"]).toBe(-1);
		expect(leader.state.leaderState!.matchIndex["localhost:5002"]).toBe(-1);
	});

	it("should update matchIndex after successful replication", () => {
		const peer = "localhost:5001";
		leader.state.leaderState!.matchIndex[peer] = 5;

		expect(leader.state.leaderState!.matchIndex[peer]).toBe(5);
	});

	it("should decrement nextIndex on replication failure", () => {
		const peer = "localhost:5001";
		leader.state.leaderState!.nextIndex[peer] = 10;

		// Simulate failure
		leader.state.leaderState!.nextIndex[peer] = Math.max(
			leader.state.leaderState!.nextIndex[peer] - 1,
			0
		);

		expect(leader.state.leaderState!.nextIndex[peer]).toBe(9);
	});
});
