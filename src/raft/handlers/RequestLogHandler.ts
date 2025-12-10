import { IRaftNode } from "../interface/IRaftNode";
import { RequestLogRequest, RequestLogResponse } from "../../proto/raft";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";

export async function handleRequestLog(
  node: IRaftNode,
  req: RequestLogRequest
): Promise<RequestLogResponse> {
  // Convert internal log entries to proto format
  const entries = toProtoLog(node.state.persistent.log);

  return {
    entries: entries,
  };
}
