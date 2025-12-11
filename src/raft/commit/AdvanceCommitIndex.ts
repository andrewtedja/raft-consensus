import { IRaftNode } from "../interface/IRaftNode";

export function advanceCommitIndex(node: IRaftNode): void {
	if (node.state.role !== "leader") return;

	const log = node.state.persistent.log;
	const leaderState = node.state.leaderState;
	if (!leaderState) return;

	// ambil semua matchIndex follower
	const matchIndexes = Object.values(leaderState.matchIndex);

	// tambahkan index log leader sendiri
	const leaderLastIndex = log.length - 1;
	const allIndexes = [...matchIndexes, leaderLastIndex];

	if (allIndexes.length === 0) return;

	// sort ascending
	allIndexes.sort((a, b) => a - b);

	// ambil nilai majority (median)
	const majorityPos = Math.floor(allIndexes.length / 2);
	const candidateIndex = allIndexes[majorityPos];

	if (candidateIndex === undefined) return;

	// ga boleh mundur
	if (candidateIndex <= node.state.volatile.commitIndex) return;

	const entry = log[candidateIndex];
	if (!entry) return;

	// aturan Raft: hanya commit entry dari current term
	if (entry.term !== node.state.persistent.currentTerm) return;

	node.state.volatile.commitIndex = candidateIndex;

	console.log(
		`[${node.id}][LEADER] Entry #${candidateIndex} committed (majority reached)`
	);
}
