import { ProtoLogEntry, CommandProto } from "../../../proto/raft";
import { CommandType, InternalLogEntry, Command } from "../../../raft/LogEntry";

// internal -> proto
export function toProtoLog(log: InternalLogEntry[]): ProtoLogEntry[] {
  return log.map((e) => ({
    term: e.term,
    command: e.command.type,
    key: e.command.key ?? "",
    value: e.command.value ?? "",
    subCommands: e.command.type === "txn" && e.command.commands
      ? e.command.commands.map((c: Command): CommandProto => ({
          command: c.type,
          key: c.key ?? "",
          value: c.value ?? ""
        }))
      : [],
  }));
}

// proto -> internal
export function toInternalLog(
  entries: ProtoLogEntry[],
  startIndex: number
): InternalLogEntry[] {
  return entries.map((e, i) => ({
    index: startIndex + i,
    term: e.term,
    command: {
      type: e.command as CommandType,
      key: e.key || "",
      value: e.value || "",
      commands: e.subCommands?.map(c => ({
        type: c.command as CommandType,
        key: c.key,
        value: c.value,
      })),
    },
  }));
}
