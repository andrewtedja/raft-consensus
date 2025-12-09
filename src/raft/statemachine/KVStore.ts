import { Command } from "../LogEntry";

export interface KVStore {
  [key: string]: string;
}

export function applyToStateMachine(store: KVStore, command: Command): string {
  if (!command.key && command.type !== "ping") {
    return "ERROR: Missing key";
  }

  switch (command.type) {
    case "set":
      store[command.key!] = command.value ?? "";
      return "OK";

    case "get":
      return store[command.key!] ?? "null";

    case "del":
      delete store[command.key!];
      return "OK";

    case "append":
      store[command.key!] =
        (store[command.key!] ?? "") + (command.value ?? "");
      return "OK";

    case "strln":
      return String((store[command.key!] ?? "").length);

    case "ping":
      return "PONG";

    default:
      return "ERROR: Unknown command";
  }
}
