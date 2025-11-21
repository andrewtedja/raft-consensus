export type CommandType = "ping" | "get" | "set" | "append" | "del" | "strln";

export interface Command {
  type: CommandType;
  key?: string;
  value?: string;
}

export interface InternalLogEntry {
  index: number;
  term: number;
  command: Command;
}
