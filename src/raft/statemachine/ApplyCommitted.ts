import { IRaftNode } from "../interface/IRaftNode";
import { applyToStateMachine } from "./KVStore";

export function applyCommittedEntries(node: IRaftNode): void {
  while (node.state.volatile.lastApplied < node.state.volatile.commitIndex) {
    node.state.volatile.lastApplied++;

    const entry =
      node.state.persistent.log[node.state.volatile.lastApplied];
    if (!entry) continue;

    const result = applyToStateMachine(node.kvStore, entry.command);

    console.log(
      `[${node.id}] Applied log ${node.state.volatile.lastApplied} (${entry.command.type}) → ${result}`
    );
  }
}
