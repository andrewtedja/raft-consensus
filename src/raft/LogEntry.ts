export type CommandType = "ping" | "get" | "set" | "append" | "del" | "strln" | "txn";

export interface Command {
  type: CommandType;
  key?: string;
  value?: string;
  commands?: Command[];
}

export interface InternalLogEntry {
  index: number;
  term: number;
  command: Command;
}
