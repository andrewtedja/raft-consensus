import { IRaftNode } from "../interface/IRaftNode";
import { createRaftClient } from "../../rpc/client/RaftRpcClient";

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

	// Init nextIndex + matchIndex (ini T7)
	node.peers.forEach((peer) => {
		node.state.leaderState!.nextIndex[peer] = node.state.persistent.log.length;
		node.state.leaderState!.matchIndex[peer] = -1;

		// Create RPC client if missing (for persisted peers after restart)
		if (!node.rpcClients[peer]) {
			node.rpcClients[peer] = createRaftClient(peer);
			console.log(`[${node.id}] Created RPC client for persisted peer ${peer}`);
		}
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
