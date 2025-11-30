import * as grpc from "@grpc/grpc-js";
import {
	AppendEntriesRequest,
	AppendEntriesResponse,
} from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createAppendEntriesController(node: IRaftNode) {
	return async function AppendEntriesController(
		call: grpc.ServerUnaryCall<AppendEntriesRequest, AppendEntriesResponse>,
		callback: grpc.sendUnaryData<AppendEntriesResponse>
	) {
		const req = call.request;
		const result = await node.handleAppendEntries(req);

		callback(null, result);
	};
}
