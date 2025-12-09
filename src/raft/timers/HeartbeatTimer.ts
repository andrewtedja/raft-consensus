import { IRaftNode } from "../interface/IRaftNode";
import { sendAppendEntries } from "../../rpc/client/RaftRpcClient";
import { HEARTBEAT_INTERVAL } from "../../constants/constants";
import { InternalLogEntry } from "../LogEntry";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";

export function startHeartbeat(
	node: IRaftNode,
	rpcClients: Record<string, any>
): void {
	if (node.heartbeatTimer) {
		clearInterval(node.heartbeatTimer);
	}

	if (node.state.role !== "leader") {
		return;
	}

	// Send initial heartbeat immediately
	sendHeartbeat(node, rpcClients);

	// periodic heartbeat every heartbeat interval
	node.heartbeatTimer = setInterval(() => {
		if (node.state.role === "leader") {
			sendHeartbeat(node, rpcClients);
		} else {
			// No longer leader, clear timer
			if (node.heartbeatTimer) {
				clearInterval(node.heartbeatTimer);
				node.heartbeatTimer = null;
			}
		}
	}, HEARTBEAT_INTERVAL);
}

export async function sendHeartbeat(
	node: IRaftNode,
	rpcClients: Record<string, any>
): Promise<void> {
	console.log(
		`[${node.id}] Sending heartbeat/appendEntries to ${node.peers.length} peers (term ${node.state.persistent.currentTerm})`
	);

	const heartbeatPromises = node.peers
		.filter((p) => p !== node.address)
		.map(async (peerAddress) => {
		try {
			const leaderState = node.state.leaderState;
			if (!leaderState) return;

			const nextIdx = leaderState.nextIndex[peerAddress];
			if (nextIdx === undefined || nextIdx === null) return;

			const prevLogIndex = nextIdx - 1;
			// getPrevLogTerm should handle -1 (no previous) — guard fallback to 0
			let prevLogTerm = node.getPrevLogTerm(prevLogIndex);
			if (prevLogIndex < 0 && (prevLogTerm === undefined || prevLogTerm === null)) {
				prevLogTerm = 0;
			}

			const log = node.state.persistent.log;

			// prepare entries: slice from nextIdx onward
			let entries: InternalLogEntry[] = [];
			if (nextIdx < log.length) {
				entries = log.slice(nextIdx);
			}

			// Convert entries to proto. Pass nextIdx so ConvertLog can set correct indices.
			// If your toProtoLog signature doesn't accept startIndex, change to toProtoLog(entries).
			const protoEntries = toProtoLog(entries);

			const request = {
				term: node.state.persistent.currentTerm,
				leaderId: node.id,
				prevLogIndex: prevLogIndex,
				prevLogTerm: prevLogTerm,
				entries: protoEntries,
				leaderCommit: node.state.volatile.commitIndex,
			};

			const client = rpcClients[peerAddress];
			if (!client) {
				console.error(`[${node.id}] NO RPC CLIENT FOR PEER ${peerAddress}`);
				return;
			}

			const response = await sendAppendEntries(client, request);

			// If follower has higher term -> step down
			if (!response.success && response.term > node.state.persistent.currentTerm) {
				console.log(
					`[${node.id}] Stepping down: peer ${peerAddress} has higher term ${response.term}`
				);
				node.stepDown(response.term);
				return;
			}

			// If success and we sent entries, update replication tracking
			if (response.success) {
				if (entries.length > 0) {
					// match index = index of last entry replicated on follower
					// prevLogIndex + entries.length == (nextIdx - 1) + entries.length == nextIdx + entries.length - 1
					const match = prevLogIndex + entries.length;
					leaderState.matchIndex[peerAddress] = match;
					leaderState.nextIndex[peerAddress] = match + 1;

					advanceCommitIndex(node);
				}
				// if entries.length === 0 => pure heartbeat success, nothing to update
			} else {
				// rejection due to log inconsistency: simple fallback decrement nextIndex
				const newNext = Math.max(nextIdx - 1, 0);
				leaderState.nextIndex[peerAddress] = newNext;

				// Debug: if follower provided conflict info, you can use it to jump back further.
				// e.g., if (response.conflictIndex) leaderState.nextIndex[peerAddress] = response.conflictIndex;
			}
		} catch (error: any) {
			console.error(
				`[${node.id}] Heartbeat to ${peerAddress} failed:`,
				error?.message ?? error
			);
		}
	});

	await Promise.allSettled(heartbeatPromises);
}

function advanceCommitIndex(node: IRaftNode) {
	const leaderState = node.state.leaderState;
	if (!leaderState) return;

	// Collect peers' matchIndex values
	const peerMatchIndexes = Object.values(leaderState.matchIndex).slice();

	// Include leader's own last log index (leader implicitly has its log)
	const leaderLastIndex = node.state.persistent.log.length - 1;
	const allMatchIndexes = peerMatchIndexes.concat([leaderLastIndex]);

	if (allMatchIndexes.length === 0) return;

	// Sort ascending
	allMatchIndexes.sort((a, b) => a - b);

	// majority index (median)
	const majorityPos = Math.floor(allMatchIndexes.length / 2);
	const candidateIndex = allMatchIndexes[majorityPos];

	if (candidateIndex === undefined) return;

	const currentCommit = node.state.volatile.commitIndex;

	// no progress
	if (candidateIndex <= currentCommit) return;

	// ensure entry exists and is from current term (Raft safety)
	const entry = node.state.persistent.log[candidateIndex];
	if (!entry) return;

	if (entry.term === node.state.persistent.currentTerm) {
		node.state.volatile.commitIndex = candidateIndex;
		console.log(`[${node.id}] Commit index advanced -> ${candidateIndex}`);
	}
}
