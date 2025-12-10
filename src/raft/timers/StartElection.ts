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
	// Increment term and become candidate
	node.state.persistent.currentTerm += 1;
	node.state.role = "candidate";
	node.state.persistent.votedFor = node.id;

	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

	const currentTerm = node.state.persistent.currentTerm;

	console.log(`[${node.id}] Starting election for term ${currentTerm}`);

	// Reset in case we lose and need to retry
	node.resetElectionTimeout();

	// Vote for self (1 vote alrd)
	let votesReceived = 1;
	const majorityNeeded = Math.floor((node.peers.length + 1) / 2) + 1;

	console.log(
		`[${node.id}] Need ${majorityNeeded} votes out of ${
			node.peers.length + 1
		} nodes`
	);

	// Send RequestVote to all peers in parallel
	const lastLogIndex = node.getPrevLogIndex();
	const lastLogTerm = node.getPrevLogTerm();

	console.log(
		`[${node.id}] Sending RequestVote to ${
			node.peers.length
		} peers: ${node.peers.join(", ")}`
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
					`[${node.id}] Peer ${peerAddress} has higher term ${response.term}, stepping down`
				);
				node.stepDown(response.term);
				return false;
			}

			if (response.voteGranted) {
				console.log(
					`[${node.id}] Received vote from ${peerAddress} for term ${currentTerm}`
				);
				return true;
			} else {
				console.log(`[${node.id}] Vote denied by ${peerAddress}`);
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

	console.log(
		`[${node.id}] Election result: ${votesReceived}/${
			node.peers.length + 1
		} votes`
	);

	// Check if won election
	// Double-check still a candidate (might have stepped down)
	if (node.state.role !== "candidate") {
		console.log(`[${node.id}] No longer a candidate, aborting election`);
		return;
	}

	// Check term didn't change
	if (node.state.persistent.currentTerm !== currentTerm) {
		console.log(`[${node.id}] Term changed during election, aborting`);
		return;
	}

	// Check if got majority
	if (votesReceived >= majorityNeeded) {
		console.log(`[${node.id}] WON election with ${votesReceived} votes!`);
		node.becomeLeader();
	} else {
		console.log(
			`[${node.id}] LOST election with only ${votesReceived} votes (needed ${majorityNeeded})`
		);
		// Stay as candidate, will timeout and retry
	}
}
