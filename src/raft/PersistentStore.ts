import * as fs from "fs";
import * as path from "path";
import { PersistentState } from "./RaftState";

// Fungsi buat store persistent state (currentTerm, votedFor, log[])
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
    };
    fs.writeFileSync(file, JSON.stringify(initial, null, 2));
    return initial;
  }

  const raw = fs.readFileSync(file, "utf8");
  return JSON.parse(raw) as PersistentState;
}

// Save persistent state
//! NOTE: JANGAN PAKE DI ASYNC FUNCTIONS
export function savePersistentState(
  dataDir: string,
  nodeId: string,
  state: PersistentState
): void {
  const file = path.join(dataDir, `${nodeId}.persistent.json`);
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}
