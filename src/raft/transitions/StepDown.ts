import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";

export function stepDown(node: IRaftNode, newTerm?: number): void {
	const oldRole = node.state.role;
	const oldTerm = node.state.persistent.currentTerm;

	// 1) STOP HEARTBEAT TIMER (leader -> follower)
	if (node.heartbeatTimer !== null) {
		clearInterval(node.heartbeatTimer);
		node.heartbeatTimer = null;
	}

	// 2) STOP ELECTION TIMER (reset follower timer later)
	if (node.electionTimer !== null) {
		clearTimeout(node.electionTimer);
		node.electionTimer = null;
	}

	// update term, votedfor
	if (newTerm && newTerm > node.state.persistent.currentTerm) {
		node.state.persistent.currentTerm = newTerm;
		node.state.persistent.votedFor = null;
		savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
	}

	// Clear current leader when stepping down
	node.currentLeader = null;

	console.log(
		`[${node.id}] Stepping down from ${oldRole} (term ${oldTerm} -> ${node.state.persistent.currentTerm})`
	);

	// become follower
	node.state.role = "follower";
	node.state.leaderState = null;

	node.resetElectionTimeout();
}
