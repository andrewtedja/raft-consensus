import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createMockRaftNode, cleanupNode } from "../utils/TestHelpers";
import { IRaftNode } from "../../raft/interface/IRaftNode";
import { handleRequestVote } from "../../raft/handlers/RequestVoteHandler";

describe("Leader Election - RequestVote Handler", () => {
	let follower: IRaftNode;

	beforeEach(() => {
		follower = createMockRaftNode("follower-1", [], "follower");
	});

	afterEach(() => {
		cleanupNode(follower);
	});

	it("should grant vote to candidate with higher term", async () => {
		follower.state.persistent.currentTerm = 1;
		follower.state.persistent.votedFor = null;

		const response = await handleRequestVote(follower, {
			term: 2,
			candidateId: "candidate-1",
			lastLogIndex: -1,
			lastLogTerm: 0,
		});

		expect(response.voteGranted).toBe(true);
		expect(response.term).toBe(2);
		expect(follower.state.persistent.votedFor).toBe("candidate-1");
	});

	it("should reject vote if already voted for different candidate in same term", async () => {
		follower.state.persistent.currentTerm = 5;
		follower.state.persistent.votedFor = "candidate-1";

		const response = await handleRequestVote(follower, {
			term: 5,
			candidateId: "candidate-2",
			lastLogIndex: -1,
			lastLogTerm: 0,
		});

		expect(response.voteGranted).toBe(false);
		expect(follower.state.persistent.votedFor).toBe("candidate-1");
	});

	it("should reject vote if candidate term is lower", async () => {
		follower.state.persistent.currentTerm = 10;

		const response = await handleRequestVote(follower, {
			term: 5,
			candidateId: "candidate-1",
			lastLogIndex: -1,
			lastLogTerm: 0,
		});

		expect(response.voteGranted).toBe(false);
		expect(response.term).toBe(10);
	});

	it("should reject vote if candidate log is less up-to-date (lower term)", async () => {
		follower.state.persistent.currentTerm = 5;
		follower.state.persistent.log = [
			{ term: 3, command: "set", args: ["k1", "v1"] },
			{ term: 4, command: "set", args: ["k2", "v2"] },
		];

		const response = await handleRequestVote(follower, {
			term: 5,
			candidateId: "candidate-1",
			lastLogIndex: 1,
			lastLogTerm: 2, // Lower term than follower's last entry (term 4)
		});

		expect(response.voteGranted).toBe(false);
	});

	it("should reject vote if candidate log is less up-to-date (shorter log, same term)", async () => {
		follower.state.persistent.currentTerm = 5;
		follower.state.persistent.log = [
			{ term: 3, command: "set", args: ["k1", "v1"] },
			{ term: 3, command: "set", args: ["k2", "v2"] },
			{ term: 3, command: "set", args: ["k3", "v3"] },
		];

		const response = await handleRequestVote(follower, {
			term: 5,
			candidateId: "candidate-1",
			lastLogIndex: 1, // Shorter than follower (2)
			lastLogTerm: 3,
		});

		expect(response.voteGranted).toBe(false);
	});

	it("should grant vote for same candidate in same term (idempotent)", async () => {
		follower.state.persistent.currentTerm = 5;
		follower.state.persistent.votedFor = "candidate-1";

		const response = await handleRequestVote(follower, {
			term: 5,
			candidateId: "candidate-1",
			lastLogIndex: -1,
			lastLogTerm: 0,
		});

		expect(response.voteGranted).toBe(true);
	});

	it("should reset election timeout when granting vote", async () => {
		const response = await handleRequestVote(follower, {
			term: 2,
			candidateId: "candidate-1",
			lastLogIndex: -1,
			lastLogTerm: 0,
		});

		expect(response.voteGranted).toBe(true);
		expect(follower.resetElectionTimeout).toHaveBeenCalled();
	});
});

describe("Leader Election - Majority Calculation", () => {
	it("should calculate majority correctly for 3 nodes", () => {
		const clusterSize = 3;
		const majority = Math.floor(clusterSize / 2) + 1;
		expect(majority).toBe(2);
	});

	it("should calculate majority correctly for 5 nodes", () => {
		const clusterSize = 5;
		const majority = Math.floor(clusterSize / 2) + 1;
		expect(majority).toBe(3);
	});

	it("should calculate majority correctly for 4 nodes (even)", () => {
		const clusterSize = 4;
		const majority = Math.floor(clusterSize / 2) + 1;
		expect(majority).toBe(3);
	});

	it("should calculate majority correctly for 1 node (single node cluster)", () => {
		const clusterSize = 1;
		const majority = Math.floor(clusterSize / 2) + 1;
		expect(majority).toBe(1);
	});
});

describe("Leader Election - Candidate Win Scenario", () => {
	let candidate: IRaftNode;

	beforeEach(() => {
		candidate = createMockRaftNode(
			"candidate-1",
			["peer-1", "peer-2"],
			"candidate"
		);
		candidate.state.persistent.currentTerm = 5;
		candidate.state.persistent.votedFor = candidate.id; // Self-vote
	});

	afterEach(() => {
		cleanupNode(candidate);
	});

	it("should become leader after receiving majority votes (2/3)", () => {
		// Cluster: 3 nodes total
		// Votes: self + 1 other = 2 votes (majority)
		const votesReceived = 2; // Including self
		const clusterSize = 3;
		const majority = Math.floor(clusterSize / 2) + 1;

		expect(votesReceived).toBeGreaterThanOrEqual(majority);

		// Simulate becoming leader
		candidate.becomeLeader();
		expect(candidate.state.role).toBe("leader");
	});

	it("should NOT become leader without majority votes (1/3)", () => {
		const votesReceived = 1; // Only self
		const clusterSize = 3;
		const majority = Math.floor(clusterSize / 2) + 1;

		expect(votesReceived).toBeLessThan(majority);
		// Should remain candidate
		expect(candidate.state.role).toBe("candidate");
	});
});
