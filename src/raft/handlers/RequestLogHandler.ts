import { IRaftNode } from "../interface/IRaftNode";
import { RequestLogRequest, RequestLogResponse } from "../../proto/raft";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";

export async function handleRequestLog(
	node: IRaftNode,
	req: RequestLogRequest
): Promise<RequestLogResponse> {
	// Convert internal log entries to proto format
	const entries = toProtoLog(node.state.persistent.log);

	if (node.state.role === "leader") {
		console.log(
			`[${node.id}][LEADER] request_log -> returning ${entries.length} entries`
		);
	} else {
		console.log(
			`[${node.id}][FOLLOWER] request_log -> redirect to leader ${node.currentLeader}`
		);
	}

	return {
		entries: entries,
	};
}
