import { RequestVoteRequest, RequestVoteResponse } from "../../proto/raft";
import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";
import { checkAndUpdateTerm } from "../utils/TermUtils";

// node: followers
// req: candidate
export async function handleRequestVote(
	node: IRaftNode,
	req: RequestVoteRequest
): Promise<RequestVoteResponse> {
	// console.log(
	// 	`[${node.id}][${node.state.role.toUpperCase()}] RECV RequestVote from ${req.candidateId} for term ${req.term} (my term: ${node.state.persistent.currentTerm}, votedFor: ${node.state.persistent.votedFor})`
	// );

	const shouldContinue = checkAndUpdateTerm(node, req.term);

	if (!shouldContinue) {
		console.log(
			`[${node.id}][${node.state.role.toUpperCase()}] Vote rejected: ${
				req.candidateId
			} has outdated term ${req.term}`
		);
		return {
			term: node.state.persistent.currentTerm,
			voteGranted: false,
		};
	}

	const currentTerm = node.state.persistent.currentTerm;
	const votedFor = node.state.persistent.votedFor;
	const myLastLogIndex = node.state.persistent.log.length - 1;
	const myLastLogTerm = node.state.persistent.log[myLastLogIndex]?.term ?? 0;

	// Check kalo bisa grant vote
	/**
	 * Kondisi:
	 * 1. Belum pernah vote anyone else di term yang sama (votedFor == null || votedFor == candidateId)
	 * 2. Candidate's log harus up-to-date sama node
	 */

	const canVote = votedFor === null || votedFor === req.candidateId;

	if (!canVote) {
		console.log(
			`[${
				node.id
			}][${node.state.role.toUpperCase()}] Vote rejected: already voted for ${votedFor} in term ${currentTerm}`
		);
		return {
			term: currentTerm,
			voteGranted: false,
		};
	}

	// Check kalo LOG-nya up to date
	/**
	 * Kondisi:
	 * IF candidate.lastLogTerm > follower.lastLogTerm -> kandidate uptodate
	 *
	 * IF candidate.lastLogTerm == follower.lastLogTerm baru check:
	 * IF candidate.lastLogIndex >= follower.lastLogIndex -> kandidat uptodate
	 */

	const candidateLastLogIndex = req.lastLogIndex;
	const candidateLastLogTerm = req.lastLogTerm;

	let isLogUpToDate = false;
	if (candidateLastLogTerm > myLastLogTerm) {
		isLogUpToDate = true;
	} else if (candidateLastLogTerm == myLastLogTerm) {
		if (candidateLastLogIndex >= myLastLogIndex) {
			isLogUpToDate = true;
		} else {
			isLogUpToDate = false;
		}
	}

	if (!isLogUpToDate) {
		console.log(
			`[${node.id}][${node.state.role.toUpperCase()}] Vote rejected: ${
				req.candidateId
			} log not up-to-date (theirs: t=${candidateLastLogTerm} i=${candidateLastLogIndex}, mine: t=${myLastLogTerm} i=${myLastLogIndex})`
		);
		return {
			term: currentTerm,
			voteGranted: false,
		};
	}

	console.log(
		`[${node.id}][${node.state.role.toUpperCase()}] Vote granted to ${
			req.candidateId
		} for term ${currentTerm}`
	);

	node.state.persistent.votedFor = req.candidateId;
	savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

	// Reset election timeout (we just heard from a candidate)
	node.resetElectionTimeout();

	return {
		term: currentTerm,
		voteGranted: true,
	};
}
