import * as grpc from "@grpc/grpc-js";
import {
  AppendEntriesRequest,
  AppendEntriesResponse,
} from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createAppendEntriesHandler(node: IRaftNode) {
  return async function AppendEntriesHandler(
    call: grpc.ServerUnaryCall<AppendEntriesRequest, AppendEntriesResponse>,
    callback: grpc.sendUnaryData<AppendEntriesRequest>
  ) {
    const req = call.request;
    const result = await node.handleAppendEntries(req);

    callback(null, result);
  };
}
