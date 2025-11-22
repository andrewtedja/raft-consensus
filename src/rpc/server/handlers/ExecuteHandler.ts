import { ExecuteRequest, ExecuteResponse } from "../../../proto/raft";
import { IRaftNode } from "../../../raft/RaftNode";
import * as grpc from "@grpc/grpc-js";

export function createExecuteHandler(node: IRaftNode) {
  return async function ExecuteHandler(
    call: grpc.ServerUnaryCall<ExecuteRequest, ExecuteResponse>,
    callback: grpc.sendUnaryData<ExecuteResponse>
  ) {
    const req = call.request;
    const res = await node.handleExecute(req);
    callback(null, res);
  };
}
