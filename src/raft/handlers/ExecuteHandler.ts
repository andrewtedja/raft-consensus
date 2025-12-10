import { IRaftNode } from "../interface/IRaftNode";
import { ExecuteRequest, ExecuteResponse } from "../../proto/raft";
import { Command } from "../LogEntry";
import { applyToStateMachine } from "../statemachine/KVStore";
import { applyCommittedEntries } from "../statemachine/ApplyCommitted";

export async function handleExecute(
  node: IRaftNode,
  req: ExecuteRequest
): Promise<ExecuteResponse> {
  // Check if this node is the leader
  if (node.state.role !== "leader") {
    return {
      result: `ERROR: Not leader. Try: ${node.currentLeader || "unknown"}`,
    };
  }

  // Parse command from request
  const commandType = req.command.toLowerCase();
  const key = req.key;
  const value = req.value;

  // Create command object for internal use
  const command: Command = {
    type: commandType as any,
    key: key,
    value: value,
  };

  // Handle read-only commands (no replication needed)
  if (commandType === "ping") {
    return { result: "PONG" };
  }

  if (commandType === "get") {
    const result = applyToStateMachine(node.kvStore, command);
    return { result };
  }

  if (commandType === "strln") {
    const result = applyToStateMachine(node.kvStore, command);
    return { result };
  }

  // Handle write commands (need replication and commit)
  node.appendLog(command);
  const targetIndex = node.state.persistent.log.length - 1;
  const timeout = Date.now() + 5000;

  // Wait for commit with timeout
  while (
    node.state.volatile.commitIndex < targetIndex &&
    Date.now() < timeout
  ) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // Check if committed
  if (node.state.volatile.commitIndex >= targetIndex) {
    // Apply committed entries (including this one)
    applyCommittedEntries(node);
    
    // Return success - entry has been applied by applyCommittedEntries
    return { result: "OK" };
  }

  // Timeout - entry not committed in time
  return { result: "ERROR: Commit timeout" };
}
