import { RequestLogRequest, RequestLogResponse } from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";
import * as grpc from "@grpc/grpc-js";

export function createRequestLogController(node: IRaftNode) {
	return async function requestLogController(
		call: grpc.ServerUnaryCall<RequestLogRequest, RequestLogResponse>,
		callback: grpc.sendUnaryData<RequestLogResponse>
	) {
		const req = call.request;
		const res = await node.handleRequestLog(req);
		callback(null, res);
	};
}
