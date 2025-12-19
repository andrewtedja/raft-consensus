import { Command } from "../LogEntry";

export interface KVStore {
	[key: string]: string;
}

export function applyToStateMachine(store: KVStore, command: Command): string {
	if (command.type === "txn" && command.commands) {
        for (const cmd of command.commands) {
            applyToStateMachine(store, cmd); // recursive apply
        }
        return "OK";
    }

	if (!command.key && command.type !== "ping") {
		return "ERROR: Missing key";
	}

	switch (command.type) {
		case "set":
			store[command.key!] = command.value ?? "";
			return "OK";

		case "del":
			delete store[command.key!];
			return "OK";

		case "append":
			store[command.key!] = (store[command.key!] ?? "") + (command.value ?? "");
			return "OK";

		default:
			return "ERROR: Unknown command";
	}
}

export function readFromStateMachine(store: KVStore, command: Command) {
	if (command.type === "get") {
		return store[command.key!] ?? "";
	}
	if (command.type === "strln") {
		return String((store[command.key!] ?? "").length);
	}
	return "ERROR: Invalid read command";
}

export function applyTransaction(store: KVStore, commands: Command[]): string {
	for (const cmd of commands) {
		const result = applyToStateMachine(store, cmd);
		if (result.startsWith("ERROR")) {
			return result; // optional: abort on first error
		}
	}
	return "OK";
}