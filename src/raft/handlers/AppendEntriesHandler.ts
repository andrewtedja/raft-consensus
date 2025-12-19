import { AppendEntriesRequest, AppendEntriesResponse } from "../../proto/raft";
import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { toInternalLog } from "../../rpc/server/helpers/ConvertLog";
import { DATA_DIRECTORY } from "../../constants/constants";
import { checkAndUpdateTerm } from "../utils/TermUtils";
import { applyCommittedEntries } from "../statemachine/ApplyCommitted";

// Follower side
export async function handleAppendEntries(
	node: IRaftNode,
	req: AppendEntriesRequest
): Promise<AppendEntriesResponse> {
	// LOGGING HEARTBEAT
	const isHeartbeat = req.entries.length === 0;
	if (isHeartbeat) {
		console.log(
			`[${node.id}][FOLLOWER][term=${req.term}] RECV heartbeat from ${req.leaderId} (timeout reset)`
		);
	} else {
		console.log(
			`[${node.id}][FOLLOWER] Stored entry #${req.prevLogIndex + 1}: ${
				req.entries.length
			} entries from ${req.leaderId}`
		);
	}

	const shouldContinue = checkAndUpdateTerm(node, req.term);

	if (!shouldContinue) {
		return {
			term: node.state.persistent.currentTerm,
			success: false,
		};
	}

	// kalo candidate dapet valid AppendEntries, stepdown jadi follower
	if (node.state.role === "candidate") {
		node.stepDown(req.term);
	}

	// Update current leader info
	node.currentLeader = req.leaderId;

	// prevlogIndex + term check
	if (req.prevLogIndex >= 0) {
		const prevEntry = node.state.persistent.log[req.prevLogIndex];

		if (!prevEntry) {
			return { term: node.state.persistent.currentTerm, success: false };
		}

		if (prevEntry.term !== req.prevLogTerm) {
			return { term: node.state.persistent.currentTerm, success: false };
		}
	}

	// Conflict handling (term berbeda)
	let insertIndex = req.prevLogIndex + 1;
	const incomingInternalLog = toInternalLog(req.entries, insertIndex);

	for (let i = 0; i < incomingInternalLog.length; i++) {
		const localLog = node.state.persistent.log[insertIndex + i];
		const incoming = incomingInternalLog[i];

		if (localLog && incoming) {
			if (localLog.term !== incoming.term) {
				node.state.persistent.log = node.state.persistent.log.slice(
					0,
					insertIndex + i
				);
				break;
			}
		}
	}

	// append missing entries
	for (let i = 0; i < incomingInternalLog.length; i++) {
		const entry = incomingInternalLog[i];
		if (!entry) continue;
		const idx = insertIndex + i;

		if (idx >= node.state.persistent.log.length) {
			node.state.persistent.log.push(entry);
		}
	}

	// updt commitIndex
	if (req.leaderCommit > node.state.volatile.commitIndex) {
		node.state.volatile.commitIndex = Math.min(
			req.leaderCommit,
			node.state.persistent.log.length - 1
		);
	}
	applyCommittedEntries(node);

	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
	node.resetElectionTimeout();

	return {
		term: node.state.persistent.currentTerm,
		success: true,
	};
}
