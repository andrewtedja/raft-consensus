import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";
import { sendRequestVote } from "../../rpc/client/RaftRpcClient";

/**
 * Notes:
 * 1. Increment term sendiri pas jadi kandidat
 * 2. Vote diri sendiri
 * 3. Send request vote, tunggu semua bales
 */

export async function startElection(
	node: IRaftNode,
	rpcClients: Record<string, any>
): Promise<void> {
	if (node.state.role !== "follower") {
		return;
	}
	node.currentLeader = null;
	// Increment term and become candidate
	node.state.role = "candidate";
	node.state.persistent.currentTerm += 1;
	node.state.persistent.votedFor = node.id;

	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

	const currentTerm = node.state.persistent.currentTerm;

	console.log(
		`[${
			node.id
		}][${node.state.role.toUpperCase()}] Timeout -> starting election (term ${currentTerm})`
	);

	// Reset in case we lose and need to retry
	node.resetElectionTimeout();

	// Vote for self (1 vote alrd)
	let votesReceived = 1;
	const majorityNeeded = Math.floor((node.peers.length + 1) / 2) + 1;

	// Send RequestVote to all peers in parallel
	const lastLogIndex = node.getPrevLogIndex();
	const lastLogTerm = node.getPrevLogTerm();

	console.log(
		`[${node.id}][CANDIDATE] RequestVote sent to ${node.peers.length} peers (term ${currentTerm})`
	);

	const votePromises = node.peers.map(async (peerAddress) => {
		try {
			let client = rpcClients[peerAddress];
			if (!client) {
				console.error(
					`[${node.id}] No RPC client for peer ${peerAddress}, creating one...`
				);
				// Try to create client barengan (fallback for persisted peers)
				const { createRaftClient } = require("../../rpc/client/RaftRpcClient");
				client = createRaftClient(peerAddress);
				rpcClients[peerAddress] = client;
				node.rpcClients[peerAddress] = client;
			}

			const request = {
				term: currentTerm,
				candidateId: node.id,
				lastLogIndex: lastLogIndex,
				lastLogTerm: lastLogTerm,
			};

			const response = await sendRequestVote(client, request);

			// Check if peer has higher term (more updated)
			if (response.term > currentTerm) {
				console.log(
					`[${node.id}][${node.state.role.toUpperCase()}] Higher term ${
						response.term
					} detected from ${peerAddress} -> stepping down`
				);
				node.stepDown(response.term);
				return false;
			}

			if (response.voteGranted) {
				return true;
			} else {
				return false;
			}
		} catch (error: any) {
			console.error(
				`[${node.id}] Failed to request vote from ${peerAddress}:`,
				error.message
			);
			return false;
		}
	});

	// Wait for all responses
	const results = await Promise.allSettled(votePromises);

	// Count votes
	for (const result of results) {
		if (result.status === "fulfilled" && result.value === true) {
			votesReceived++;
		}
	}

	// Check if won election
	// Double-check still a candidate (might have stepped down)
	if (node.state.role !== "candidate") {
		return;
	}

	// Check term didn't change
	if (node.state.persistent.currentTerm !== currentTerm) {
		return;
	}

	// Check if got majority
	if (votesReceived >= majorityNeeded) {
		console.log(
			`[${node.id}][CANDIDATE] Election won with ${votesReceived}/${
				node.peers.length + 1
			} votes -> LEADER (term ${currentTerm})`
		);
		node.becomeLeader();
	}
	// Stay as candidate, will timeout and retry (no log spam)
}
