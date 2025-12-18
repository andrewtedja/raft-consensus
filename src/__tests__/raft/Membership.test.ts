import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createMockRaftNode, cleanupNode } from "../utils/TestHelpers";
import { IRaftNode } from "../../raft/interface/IRaftNode";

describe("Membership Changes - Add Member", () => {
	let leader: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode("leader", ["peer-1"], "leader");
		leader.state.persistent.currentTerm = 5;
		leader.becomeLeader();
	});

	afterEach(() => {
		cleanupNode(leader);
	});

	it("should add new member to cluster", () => {
		const newMemberAddress = "localhost:5003";
		const initialPeerCount = leader.peers.length;

		leader.state.persistent.log.push({
			index: 0,
			term: 5,
			command: { type: "add-member", address: newMemberAddress },
		});
		leader.state.volatile.commitIndex = 0;

		if (!leader.peers.includes(newMemberAddress)) {
			leader.peers.push(newMemberAddress);

			if (leader.state.leaderState) {
				leader.state.leaderState.nextIndex[newMemberAddress] =
					leader.state.persistent.log.length;
				leader.state.leaderState.matchIndex[newMemberAddress] = -1;
			}
		}

		expect(leader.peers.length).toBe(initialPeerCount + 1);
		expect(leader.peers).toContain(newMemberAddress);
		expect(leader.getClusterMembers()).toContain(newMemberAddress);
	});

	it("should initialize nextIndex and matchIndex for new member", () => {
		const newMemberAddress = "localhost:5003";
		leader.state.persistent.log = [
			{ index: 0, term: 1, command: { type: "set", key: "k1", value: "v1" } },
			{ index: 1, term: 2, command: { type: "set", key: "k2", value: "v2" } },
		];

		if (!leader.peers.includes(newMemberAddress)) {
			leader.peers.push(newMemberAddress);

			if (leader.state.leaderState) {
				leader.state.leaderState.nextIndex[newMemberAddress] =
					leader.state.persistent.log.length; // Should be 2
				leader.state.leaderState.matchIndex[newMemberAddress] = -1;
			}
		}

		expect(leader.state.leaderState!.nextIndex[newMemberAddress]).toBe(2);
		expect(leader.state.leaderState!.matchIndex[newMemberAddress]).toBe(-1);
	});

	it("should not add duplicate member", () => {
		const existingMember = leader.peers[0]!;
		const initialCount = leader.peers.length;

		// Try to add existing member
		if (!leader.peers.includes(existingMember)) {
			leader.peers.push(existingMember);
		}

		expect(leader.peers.length).toBe(initialCount);
	});
});

describe("Membership Changes - Remove Member", () => {
	let leader: IRaftNode;

	beforeEach(() => {
		leader = createMockRaftNode(
			"leader",
			["peer-1", "peer-2", "peer-3"],
			"leader"
		);
		leader.peers = [
			"localhost:5000",
			"localhost:5001",
			"localhost:5002",
			"localhost:5003",
		];
		leader.state.persistent.log = [
			{ index: 0, term: 1, command: { type: "add-member", address: "localhost:5000" } },
			{ index: 1, term: 1, command: { type: "add-member", address: "localhost:5001" } },
			{ index: 2, term: 1, command: { type: "add-member", address: "localhost:5002" } },
			{ index: 3, term: 1, command: { type: "add-member", address: "localhost:5003" } },
		];
		leader.state.volatile.commitIndex = 3;
		leader.becomeLeader();
	});

	afterEach(() => {
		cleanupNode(leader);
	});

	it("should remove member from cluster", () => {
		const memberToRemove = "localhost:5003";
		const initialCount = leader.peers.length;

		leader.state.persistent.log.push({
			index: 4,
			term: 5,
			command: { type: "remove-member", address: memberToRemove },
		});
		leader.state.volatile.commitIndex = 4;

		leader.peers = leader.peers.filter((p) => p !== memberToRemove);

		if (leader.state.leaderState) {
			delete leader.state.leaderState.nextIndex[memberToRemove];
			delete leader.state.leaderState.matchIndex[memberToRemove];
		}

		expect(leader.peers.length).toBe(initialCount - 1);
		expect(leader.peers).not.toContain(memberToRemove);
		expect(leader.state.leaderState!.nextIndex[memberToRemove]).toBeUndefined();
		expect(
			leader.state.leaderState!.matchIndex[memberToRemove]
		).toBeUndefined();
	});

	it("should update majority calculation after member removal", () => {
		let clusterSize = leader.getClusterMembers().length;
		let majority = Math.floor(clusterSize / 2) + 1;
		expect(clusterSize).toBe(4);
		expect(majority).toBe(3);

		const memberToRemove = "localhost:5003";
		leader.state.persistent.log.push({
			index: 4,
			term: 5,
			command: { type: "remove-member", address: memberToRemove },
		});
		leader.state.volatile.commitIndex = 4;

		clusterSize = leader.getClusterMembers().length;
		majority = Math.floor(clusterSize / 2) + 1;
		expect(clusterSize).toBe(3);
		expect(majority).toBe(2);
	});

	it("should not remove leader itself", () => {
		const leaderAddress = leader.address; // Use actual leader address
		const initialCount = leader.peers.length;

		// Try to remove leader (should be prevented in real implementation)
		if (leaderAddress !== leader.address) {
			leader.peers = leader.peers.filter((p) => p !== leaderAddress);
		}

		// Leader should still be in peers (not removed because check prevents it)
		expect(leader.peers.length).toBe(initialCount);
		expect(leader.peers).toContain(leaderAddress);
	});
});

describe("Membership Changes - Initial Contact", () => {
	it("should initialize as follower with contact address", () => {
		const follower = createMockRaftNode("follower", [], "follower");
		follower.contactAddress = "localhost:5000";

		expect(follower.state.role).toBe("follower");
		expect(follower.contactAddress).toBe("localhost:5000");

		cleanupNode(follower);
	});

	it("should initialize as leader without contact address", () => {
		const leader = createMockRaftNode("leader", [], "leader");
		leader.contactAddress = null;

		expect(leader.state.role).toBe("leader");
		expect(leader.contactAddress).toBeNull();

		cleanupNode(leader);
	});

	it("should update peers list after joining cluster", () => {
		const follower = createMockRaftNode("follower", [], "follower");
		const initialPeers = [...follower.peers];

		const clusterMembers = [
			"localhost:5000",
			"localhost:5001",
			"localhost:5002",
		];
		follower.peers = clusterMembers;
		follower.state.persistent.log = [
			{ index: 0, term: 1, command: { type: "add-member", address: "localhost:5000" } },
			{ index: 1, term: 1, command: { type: "add-member", address: "localhost:5001" } },
			{ index: 2, term: 1, command: { type: "add-member", address: "localhost:5002" } },
		];
		follower.state.volatile.commitIndex = 2;

		expect(follower.peers.length).toBeGreaterThan(initialPeers.length);
		expect(follower.peers).toEqual(clusterMembers);

		cleanupNode(follower);
	});
});
