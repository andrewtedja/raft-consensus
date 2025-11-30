import * as grpc from "@grpc/grpc-js";
import {
	ApplyMembershipRequest,
	ApplyMembershipResponse,
} from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createApplyMembershipController(node: IRaftNode) {
	return async function ApplyMembershipController(
		call: grpc.ServerUnaryCall<ApplyMembershipRequest, ApplyMembershipResponse>,
		callback: grpc.sendUnaryData<ApplyMembershipResponse>
	) {
		const req = call.request;
		const result = await node.handleApplyMembership(req);

		callback(null, result);
	};
}
