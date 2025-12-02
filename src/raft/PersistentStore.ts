import * as fs from "fs";
import * as path from "path";
import { PersistentState } from "./RaftState";

// NOTE PENTING:
// Raft persistent state: currentTerm, votedFor, log[]
// HARUS PAKE tiap kali itu berubah (hrs simpen ke data/disk)

export function loadPersistentState(
  dataDir: string,
  nodeId: string
): PersistentState {
  const file = path.join(dataDir, `${nodeId}.persistent.json`);

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(file)) {
    const initial: PersistentState = {
      currentTerm: 0,
      votedFor: null,
      log: [],
      clusterMembers: [],
    };
    fs.writeFileSync(file, JSON.stringify(initial, null, 2));
    return initial;
  }

  const raw = fs.readFileSync(file, "utf8");
  return JSON.parse(raw) as PersistentState;
}

export function savePersistentState(
  dataDir: string,
  nodeId: string,
  state: PersistentState
): void {
  const file = path.join(dataDir, `${nodeId}.persistent.json`);
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}
