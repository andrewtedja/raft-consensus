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

	if (node.state.role !== "leader") {
		return {
			status: "redirected",
			leaderAddress: node.currentLeader || node.contactAddress || "",
			log: [],
			clusterAddresses: [],
		};
	}

	if (!node.peers.includes(newNodeAddress)) {
		node.peers.push(newNodeAddress);
	} else {
		return {
			status: "already-member",
			leaderAddress: node.address,
			log: toProtoLog(node.state.persistent.log),
			clusterAddresses: [node.address, ...node.peers],
		};
	}

	return {
		status: "success",
		leaderAddress: node.address,
		log: toProtoLog(node.state.persistent.log),
		clusterAddresses: [node.address, ...node.peers],
	};
}
