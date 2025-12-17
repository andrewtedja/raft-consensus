import { IRaftNode } from "../interface/IRaftNode";

/**
 * Ngecek incoming RPC term and update node kalo dibutuhkan
 * Plannya dipanggil at the start of every rpc handler (AppendEntries, RequestVote, etc.)
 *
 * Returns:
 * - true: Continue processing the RPC
 * - false: Reject the RPC (caller's term is outdated)
 */

export function checkAndUpdateTerm(
	node: IRaftNode,
	incomingTerm: number
): boolean {
	const currentTerm = node.state.persistent.currentTerm;

	// Case 1: incoming term OUTDATED → reject
	if (incomingTerm < currentTerm) {
		return false;
	}

	// Case 2: incoming term LEBI BARU → update and stepdown
	if (incomingTerm > currentTerm || (incomingTerm === currentTerm && node.state.role === "candidate")) {
		console.log(
			`[${node.id}] Discovered higher term ${incomingTerm} > ${currentTerm}, stepping down`
		);

		node.stepDown(incomingTerm);
	}

	// Case 3: same term → continue
	return true;
}
