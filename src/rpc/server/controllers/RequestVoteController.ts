import * as grpc from "@grpc/grpc-js";
import { RequestVoteRequest, RequestVoteResponse } from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createRequestVoteController(node: IRaftNode) {
	return async function RequestVoteController(
		call: grpc.ServerUnaryCall<RequestVoteRequest, RequestVoteResponse>,
		callback: grpc.sendUnaryData<RequestVoteResponse>
	) {
		const req = call.request;
		const result = await node.handleRequestVote(req);

		callback(null, result);
	};
}
