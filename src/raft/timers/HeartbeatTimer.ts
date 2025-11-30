import { IRaftNode } from "../interface/IRaftNode";
import { sendAppendEntries } from "../../rpc/client/RaftRpcClient";
import { HEARTBEAT_INTERVAL } from "../../constants/constants";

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
		`[${node.id}] Sending heartbeat to ${node.peers.length} peers (term ${node.state.persistent.currentTerm})`
	);

	// Send empty AppendEntries paralel ke smua peers
	const heartbeatPromises = node.peers.map(async (peerAddress) => {
		try {
			const leaderState = node.state.leaderState;
			if (!leaderState) return;

			const nextIdx = leaderState.nextIndex[peerAddress];
			if (nextIdx === undefined) return;

			const prevLogIndex = nextIdx - 1;
			const prevLogTerm = node.getPrevLogTerm(prevLogIndex);

			// create heartbeat
			const request = {
				term: node.state.persistent.currentTerm,
				leaderId: node.id,
				prevLogIndex: prevLogIndex,
				prevLogTerm: prevLogTerm,
				entries: [],
				leaderCommit: node.state.volatile.commitIndex,
			};

			// Send to peer
			const client = rpcClients[peerAddress];
			if (!client) {
				console.error(`[${node.id}] NO RPC CLIENT FOR PEER ${peerAddress}`);
				return;
			}
			const response = await sendAppendEntries(client, request);

			// Check response
			if (
				!response.success &&
				response.term > node.state.persistent.currentTerm
			) {
				// Peer has higher term -> STEPDOWN
				console.log(
					`[${node.id}] Stepping down: peer ${peerAddress} has higher term ${response.term}`
				);
				node.stepDown(response.term);
			}

			// Note: Untuk 9 (log replication), handle nextIndex/matchIndex updates here
		} catch (error: any) {
			console.error(
				`[${node.id}] Heartbeat to ${peerAddress} failed:`,
				error.message
			);
		}
	});

	await Promise.allSettled(heartbeatPromises);
}
