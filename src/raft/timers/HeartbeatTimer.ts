import { IRaftNode } from "../interface/IRaftNode";
import { sendAppendEntries } from "../../rpc/client/RaftRpcClient";
import { HEARTBEAT_INTERVAL } from "../../constants/constants";
import { InternalLogEntry } from "../LogEntry";
import { toProtoLog } from "../../rpc/server/helpers/ConvertLog";
import { advanceCommitIndex } from "../commit/AdvanceCommitIndex";
import { applyCommittedEntries } from "../statemachine/ApplyCommitted";
import { MAX_FAILURES } from "../../constants/constants";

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
		`[${node.id}][LEADER][term=${node.state.persistent.currentTerm}] SEND heartbeat to ${node.peers.length} followers`
	);

	const heartbeatPromises = node.peers
		.filter((p) => p !== node.address)
		.map(async (peerAddress) => {
			if (!node.peers.includes(peerAddress)) return;
			try {
				const leaderState = node.state.leaderState;
				if (!leaderState) return;

				const nextIdx = leaderState.nextIndex[peerAddress];
				if (nextIdx === undefined || nextIdx === null) return;

				const prevLogIndex = nextIdx - 1;
				// getPrevLogTerm should handle -1 (no previous) — guard fallback to 0
				let prevLogTerm = node.getPrevLogTerm(prevLogIndex);
				if (
					prevLogIndex < 0 &&
					(prevLogTerm === undefined || prevLogTerm === null)
				) {
					prevLogTerm = 0;
				}

				// prepare entries: slice from nextIdx onward
				let entries: InternalLogEntry[] = [];
				if (nextIdx < node.state.persistent.log.length) {
					entries = node.state.persistent.log.slice(nextIdx);
				}

				const request = {
					term: node.state.persistent.currentTerm,
					leaderId: node.address,
					prevLogIndex: prevLogIndex,
					prevLogTerm: prevLogTerm,
					entries: toProtoLog(entries),
					leaderCommit: node.state.volatile.commitIndex,
				};

				const client = rpcClients[peerAddress];
				if (!client) {
					console.error(`[${node.id}] NO RPC CLIENT FOR PEER ${peerAddress}`);
					return;
				}

				const response = await sendAppendEntries(client, request);

				// RESET counter jika berhasil konek (apapun hasilnya selama ada respon RPC)
				node.heartbeatFailures[peerAddress] = 0;

				// If follower has higher term -> step down
				if (
					!response.success &&
					response.term > node.state.persistent.currentTerm
				) {
					console.log(
						`[${node.id}][LEADER] Higher term ${response.term} detected from ${peerAddress} -> stepping down`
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

						console.log(
							`[${node.id}][LEADER] Replicating entry #${nextIdx} to ${peerAddress} (${entries.length} entries)`
						);

						advanceCommitIndex(node);
						applyCommittedEntries(node);
					}
				} else {
					// log repair (decrement nextIndex fallback)
					// nanti di appendentries kalo match di rebuild
					const newNext = Math.max(nextIdx - 1, 0);
					leaderState.nextIndex[peerAddress] = newNext;
				}
			} catch (err: any) {
				const isConnectionError =
					err?.message?.includes("ECONNREFUSED") ||
					err?.message?.includes("UNAVAILABLE");

				if (isConnectionError) {
					if (!node.peers.includes(peerAddress)) return;

					node.heartbeatFailures[peerAddress] =
						(node.heartbeatFailures[peerAddress] || 0) + 1;

					if (node.heartbeatFailures[peerAddress] >= MAX_FAILURES) {
						console.log(
							`[${node.id}][KICK] Peer ${peerAddress}, sudah ${MAX_FAILURES} failures. Appending remove-member log...`
						);
						node.appendLog({ type: "remove-member", address: peerAddress });

						// Reset counter
						node.heartbeatFailures[peerAddress] = 0;

						// autocommit only if single node
						const otherPeers = node.peers.filter(
							(p) => p !== node.address && p !== peerAddress
						);
						if (otherPeers.length === 0) {
							console.log(
								`[${node.id}] Single node cluster detected, auto committing kick entrynya`
							);
							node.state.volatile.commitIndex =
								node.state.persistent.log.length - 1;
							applyCommittedEntries(node);
						}
					}
				}
			}
		});

	await Promise.allSettled(heartbeatPromises);
}
