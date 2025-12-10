import * as grpc from "@grpc/grpc-js";
import {
	RemoveMemberRequest,
	RemoveMemberResponse,
} from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createRemoveMemberController(node: IRaftNode) {
	return async function RemoveMemberController(
		call: grpc.ServerUnaryCall<RemoveMemberRequest, RemoveMemberResponse>,
		callback: grpc.sendUnaryData<RemoveMemberResponse>
	) {
		const req = call.request;
		const result = await node.handleRemoveMember(req);

		callback(null, result);
	};
}
