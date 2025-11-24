import { ExecuteRequest, ExecuteResponse } from "../../../proto/raft";
import * as grpc from "@grpc/grpc-js";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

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
