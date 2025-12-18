export type CommandType =
	| "ping"
	| "get"
	| "set"
	| "append"
	| "del"
	| "strln"
	| "txn"
	| "add-member"
	| "remove-member"
	| "request_log";

export interface Command {
	type: CommandType;
	key?: string;
	value?: string;
	commands?: Command[];
	address?: string;
}

export interface InternalLogEntry {
	index: number;
	term: number;
	command: Command;
}
