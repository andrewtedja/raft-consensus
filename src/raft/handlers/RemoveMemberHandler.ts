import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";

interface RemoveMemberRequest {
	nodeAddress: string;
}

interface RemoveMemberResponse {
	success: boolean;
	leaderAddress: string;
}

export async function handleRemoveMember(
	node: IRaftNode,
	req: RemoveMemberRequest
): Promise<RemoveMemberResponse> {
	if (node.state.role !== "leader") {
		console.log(
			`[${node.id}][${node.state.role.toUpperCase()}] Redirect to leader ${
				node.currentLeader
			}`
		);
		return { success: false, leaderAddress: node.currentLeader || "" };
	}

	const targetAddress = req.nodeAddress;

	if (!node.peers.includes(targetAddress)) {
		console.log(
			`[${node.id}][LEADER] Remove rejected: ${targetAddress} not in cluster`
		);
		return { success: false, leaderAddress: node.address };
	}

	const oldClusterSize = node.peers.length + 1;

	console.log(
		`[${node.id}][LEADER] Removing node ${targetAddress} from cluster`
	);
	node.peers = node.peers.filter((p) => p !== targetAddress);

	// Clean up leader state tracking for this node
	if (node.state.leaderState) {
		delete node.state.leaderState.nextIndex[targetAddress];
		delete node.state.leaderState.matchIndex[targetAddress];
	}

	// Clean up RPC client
	if (node.rpcClients[targetAddress]) {
		// Gracefully close the gRPC client connection
		node.rpcClients[targetAddress].close();
		delete node.rpcClients[targetAddress];
	}

	// Update persistent state
	node.state.persistent.clusterMembers = node.peers;
	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

	const newClusterSize = node.peers.length + 1;
	const newMajority = Math.floor(newClusterSize / 2) + 1;

	console.log(
		`[${node.id}][LEADER] Removed ${targetAddress} from cluster (size: ${oldClusterSize} -> ${newClusterSize}, majority: ${newMajority})`
	);
	console.log(
		`[${node.id}][LEADER] Remaining peers: ${
			node.peers.length > 0 ? node.peers.join(", ") : "(none - single node)"
		}`
	);
	// kalo mo manual stop harus ctrl c

	return { success: true, leaderAddress: node.address };
}
