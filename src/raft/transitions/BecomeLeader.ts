import { IRaftNode } from "../interface/IRaftNode";

export function becomeLeader(node: IRaftNode): void {
	console.log(
		`[${node.id}] Becoming LEADER for term ${node.state.persistent.currentTerm}`
	);

	node.state.role = "leader";
	node.currentLeader = node.address;
	node.contactAddress = null;

	// Initialize leaderState
	node.state.leaderState = {
		nextIndex: {},
		matchIndex: {},
	};

	// Init replication tracking
	node.peers.forEach((peer) => {
		node.state.leaderState!.nextIndex[peer] = node.state.persistent.log.length;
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
}
