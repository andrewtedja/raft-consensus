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
		const leaderAddr = node.currentLeader || "";
		console.log(
			`[${node.id}] Rejecting membership request (not leader), redirecting to ${leaderAddr || "unknown"}`
		);
		return {
			status: "redirected",
			leaderAddress: leaderAddr,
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

	console.log(
		`[${node.id}][LEADER] Adding node ${newNodeAddress} to cluster via log entry`
	);
	node.appendLog({
		type: "add-member",
		address: newNodeAddress,
	});

	const targetIndex = node.state.persistent.log.length - 1;

	// set commitindex=0 kalo sendiri di cluster
	if (node.peers.length === 0) {
		node.state.volatile.commitIndex = targetIndex;
		console.log(
			`[${node.id}] Single-node Cluster, langsung commit index ${targetIndex}`
		);
	}

	node.peers.push(newNodeAddress);

	if (node.state.leaderState) {
		node.state.leaderState.nextIndex[newNodeAddress] =
			node.state.persistent.log.length;
		node.state.leaderState.matchIndex[newNodeAddress] = -1;
	}

	node.rpcClients[newNodeAddress] = createRaftClient(newNodeAddress);
	console.log(
		`[${node.id}] Added ${newNodeAddress} to peers, starting replication`
	);

	if (node.peers.length > 1) {
		const timeout = Date.now() + 5000;
		while (
			node.state.volatile.commitIndex < targetIndex &&
			Date.now() < timeout
		) {
			await new Promise((resolve) => setTimeout(resolve, 50));
		}

		if (node.state.volatile.commitIndex < targetIndex) {
			console.log(
				`[${node.id}] Membership change timeout (but peer already added)`
			);
		} else {
			console.log(
				`[${node.id}] Membership change committed at index ${targetIndex}`
			);
		}
	}

	console.log(
		`[${node.id}] Successfully added ${newNodeAddress}. Cluster size: ${
			node.peers.length + 1
		}`
	);

	return {
		status: "success",
		leaderAddress: node.address,
		log: toProtoLog(node.state.persistent.log),
		clusterAddresses: node.getClusterMembers(),
	};
}
