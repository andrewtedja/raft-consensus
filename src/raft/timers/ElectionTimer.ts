import { IRaftNode } from "../interface/IRaftNode";
import {
	ELECTION_TIMEOUT_MIN,
	ELECTION_TIMEOUT_MAX,
} from "../../constants/constants";

export function resetElectionTimeout(node: IRaftNode): void {
	if (node.electionTimer) {
		clearTimeout(node.electionTimer);
	}

	if (node.state.role === "leader") {
		return;
	}

	// Randomize timeout -> agar prevent split votes
	const timeout =
		ELECTION_TIMEOUT_MIN +
		Math.random() * (ELECTION_TIMEOUT_MAX - ELECTION_TIMEOUT_MIN);

	// Check if this is a reset (heartbeat received) or initial setup
	const isReset = node.electionTimer !== null;
	if (isReset) {
		console.log(
			`[${
				node.id
			}] [HEARTBEAT RECEIVED] Election timeout reset - new timeout: ${timeout.toFixed(
				0
			)}ms`
		);
	} else {
		console.log(`[${node.id}] Election timeout set to ${timeout.toFixed(0)}ms`);
	}

	// Set new election timer
	node.electionTimer = setTimeout(() => {
		// Double-check
		if (node.state.role !== "leader") {
			console.log(`[${node.id}] Election timeout expired, starting election`);
			node.startElection();
		}
	}, timeout);
}
