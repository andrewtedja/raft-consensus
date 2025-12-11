import {
	ApplyMembershipRequest,
	ApplyMembershipResponse,
} from "../../proto/raft";
import { IRaftNode } from "../interface/IRaftNode";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";
import { createRaftClient } from "../../rpc/client/RaftRpcClient";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";

export async function handleApplyMembership(
	node: IRaftNode,
	req: ApplyMembershipRequest
): Promise<ApplyMembershipResponse> {
	const newNodeAddress = req.newNodeAddress;

	// Cek kalo node leader, kalo ngga bakal di redirect
	if (node.state.role !== "leader") {
		console.log(
			`[${node.id}] Rejecting membership request (not leader), redirecting to ${node.currentLeader}`
		);
		return {
			status: "redirected",
			leaderAddress: node.currentLeader || node.contactAddress || "",
			log: [],
			clusterAddresses: [],
		};
	}

	// Check if node already member
	if (node.peers.includes(newNodeAddress)) {
		console.log(`[${node.id}] Node ${newNodeAddress} is already a member`);
		return {
			status: "already-member",
			leaderAddress: node.address,
			log: toProtoLog(node.state.persistent.log),
			clusterAddresses: [node.address, ...node.peers],
		};
	}

	// Add new peer
	console.log(`[${node.id}][LEADER] Adding node ${newNodeAddress} to cluster`);
	node.peers.push(newNodeAddress);

	// Persist cluster membership
	node.state.persistent.clusterMembers = node.peers;
	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

	// Initialize replication state for new peer
	if (node.state.leaderState) {
		// New peer starts with nextIndex = leader loglength
		// (assume mereka belum punya log sama sekali)
		node.state.leaderState.nextIndex[newNodeAddress] =
			node.state.persistent.log.length;

		// matchIndex starts at -1 (nothing replicated yet)
		node.state.leaderState.matchIndex[newNodeAddress] = -1;
	}

	// Create RPC client for new peer
	// (biar leader bisa send heartbeat/AppendEntries ke peer baru)
	node.rpcClients[newNodeAddress] = createRaftClient(newNodeAddress);
	console.log(`[${node.id}] Created RPC client for ${newNodeAddress}`);

	console.log(
		`[${node.id}] Successfully added ${newNodeAddress}. Cluster size: ${
			node.peers.length + 1
		}`
	);

	return {
		status: "success",
		leaderAddress: node.address,
		log: toProtoLog(node.state.persistent.log),
		clusterAddresses: [node.address, ...node.peers],
	};
}
