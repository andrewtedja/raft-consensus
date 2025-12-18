import { IRaftNode } from "../interface/IRaftNode";
import { ExecuteRequest, ExecuteResponse } from "../../proto/raft";
import { Command, CommandType } from "../LogEntry";
import {
	applyToStateMachine,
	readFromStateMachine,
} from "../statemachine/KVStore";
import { applyCommittedEntries } from "../statemachine/ApplyCommitted";

export async function handleExecute(
	node: IRaftNode,
	req: ExecuteRequest
): Promise<ExecuteResponse> {
	// Parse command from request
	const commandType = req.command.toLowerCase();
	const key = req.key;
	const value = req.value;

	console.log(
		`[${node.id}][LEADER] Client request: ${commandType} ${key}=${value}`
	);

	// Create command object for internal use
	let command: Command;
	if (commandType === "txn") {
		if (!req.commands || req.commands.length === 0) {
			return { result: "ERROR: Empty transaction" };
		}
		command = {
			type: "txn",
			commands: req.commands.map(c => ({
				type: c.command.toLowerCase() as CommandType,
				key: c.key,
				value: c.value,
			})),
		};
	} else {
		command = {
			type: commandType as any,
			key,
			value,
		};
	}

	// Command yang ga di apply ke state machine (ping/strln/get)
	if (commandType === "ping") {
		return { result: "PONG" };
	}

	if (commandType === "get" || commandType == "strln") {
		const result = readFromStateMachine(node.kvStore, command);
		return { result: result ?? "" };
	}

	if (commandType === "request_log") {
		const logs = node.state.persistent.log.map((e, i) =>
			`[${i}] term=${e.term} ${JSON.stringify(e.command)}`
		).join("\n");

		return { result: logs };
	}

	// Check if this node is the leader
	if (node.state.role !== "leader") {
		const leader = node.currentLeader || "unknown";
		console.log(
			`[${node.id}][FOLLOWER] Redirect client to leader ${leader}`
		);
		return {
			result: `ERROR: Not leader. Try: ${leader}`,
		};
	}

	// Handle write commands (need replication and commit)
	node.appendLog(command);
	const targetIndex = node.state.persistent.log.length - 1;

	if (commandType === "txn") {
		console.log(`[${node.id}][LEADER] Appended TXN entry #${targetIndex} (${command.commands!.length} ops)`);
	} else {
		console.log(`[${node.id}][LEADER] Appended entry #${targetIndex}: ${commandType} ${key}=${value}`);
	}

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
