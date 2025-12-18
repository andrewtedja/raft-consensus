import { IRaftNode } from "../interface/IRaftNode";
import { applyToStateMachine, applyTransaction } from "./KVStore";

export function applyCommittedEntries(node: IRaftNode): void {
	while (node.state.volatile.lastApplied < node.state.volatile.commitIndex) {
		node.state.volatile.lastApplied++;

		const entry = node.state.persistent.log[node.state.volatile.lastApplied];
		if (!entry) continue;

		let result: string;
		if (entry.command.type === "txn" && entry.command.commands) {
			for (const cmd of entry.command.commands) {
				result = applyToStateMachine(node.kvStore, cmd);
				console.log(
					`[${node.id}][${node.state.role.toUpperCase()}] APPLY entry #${node.state.volatile.lastApplied} (txn): ${cmd.type} ${cmd.key}="${cmd.value}" -> KV: ${JSON.stringify(node.kvStore)}`
				);
			}
		} else {
			result = applyToStateMachine(node.kvStore, entry.command);
			console.log(
				`[${node.id}][${node.state.role.toUpperCase()}] APPLY entry #${node.state.volatile.lastApplied}: ${entry.command.type} ${entry.command.key}="${entry.command.value}" -> KV: ${JSON.stringify(node.kvStore)}`
			);
		}
	}
}
