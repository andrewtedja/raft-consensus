import * as grpc from "@grpc/grpc-js";
import {
  ApplyMembershipRequest,
  ApplyMembershipResponse,
} from "../../../proto/raft";
import { IRaftNode } from "../../../raft/interface/IRaftNode";

export function createApplyMembershipHandler(node: IRaftNode) {
  return async function ApplyMembershipHandler(
    call: grpc.ServerUnaryCall<ApplyMembershipRequest, ApplyMembershipResponse>,
    callback: grpc.sendUnaryData<ApplyMembershipResponse>
  ) {
    const req = call.request;
    const result = await node.handleApplyMembership(req);

    callback(null, result);
  };
}
