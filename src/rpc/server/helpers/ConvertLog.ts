import { ProtoLogEntry } from "../../../proto/raft";
import { CommandType, InternalLogEntry } from "../../../raft/LogEntry";

// internal -> proto
export function toProtoLog(log: InternalLogEntry[]): ProtoLogEntry[] {
  return log.map((e) => ({
    term: e.term,
    command: e.command.type,
    key: e.command.key ?? "",
    value: e.command.value ?? "",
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
    },
  }));
}
