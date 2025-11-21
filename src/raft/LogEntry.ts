export type CommandType = "ping" | "get" | "set" | "append"| "del" | "strln"

export interface Command {
    type: CommandType;
    key?: string;
    value?: string;
}

export interface LogEntry {
    index: number;
    term: number;
    command: Command;
}
