import { LogEntry as ProtoLogEntry } from "../../../proto/raft";
import { LogEntry as InternalLogEntry } from "../../../raft/LogEntry";

export function toProtoLog(log: InternalLogEntry[]): ProtoLogEntry[] {
  return log.map((e) => ({
    term: e.term,
    command: e.command.type,
    key: e.command.key ?? "",
    value: e.command.value ?? "",
  }));
}
