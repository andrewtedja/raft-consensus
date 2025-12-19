import { ProtoLogEntry, CommandProto } from "../../../proto/raft";
import { CommandType, InternalLogEntry, Command } from "../../../raft/LogEntry";

// internal -> proto
export function toProtoLog(log: InternalLogEntry[]): ProtoLogEntry[] {
  return log.map((e) => ({
    term: e.term,
    command: e.command.type,
    key: e.command.key ?? "",
    value: e.command.value ?? "",
    address: e.command.address ?? "",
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
  return entries.map((e, i) => {
    const command: Command = {
      type: e.command as CommandType,
    };
    if (e.key) command.key = e.key;
    if (e.value) command.value = e.value;
    if (e.address) command.address = e.address;
    if (e.subCommands?.length) {
      command.commands = e.subCommands.map(c => {
        const subCmd: Command = { type: c.command as CommandType };
        if (c.key) subCmd.key = c.key;
        if (c.value) subCmd.value = c.value;
        return subCmd;
      });
    }
    return {
      index: startIndex + i,
      term: e.term,
      command,
    };
  });
}
