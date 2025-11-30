import {
	ApplyMembershipRequest,
	ApplyMembershipResponse,
} from "../../proto/raft";
import { IRaftNode } from "../interface/IRaftNode";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";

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
	console.log(`[${node.id}] Adding new member ${newNodeAddress} to cluster`);
	node.peers.push(newNodeAddress);

	// TODO replication state for new peer
	// (Leader perlu track nextIndex/matchIndex untuk peer baru)
	if (node.state.leaderState) {
		// New peer starts with nextIndex = leader's log length
		// (assume mereka belum punya log sama sekali)
		node.state.leaderState.nextIndex[newNodeAddress] =
			node.state.persistent.log.length;

		// matchIndex starts at -1 (nothing replicated yet)
		node.state.leaderState.matchIndex[newNodeAddress] = -1;
	}

	// TODO Create RPC client for new peer
	// (biar leader entar bs send heartbeat/AppendEntries ke peer baru)
	// Dikerjain di RaftNode.ts or passed as parameter
	// rpcClients[newNodeAddress] = createRaftClient(newNodeAddress);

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
