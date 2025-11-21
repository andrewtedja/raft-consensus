import { InternalLogEntry } from "./LogEntry";

export type NodeRole = "follower" | "candidate" | "leader";

// votedFor: candidateId yang sudah menerima vote
// log: list of log entry + term kalo entry dah ditrima leader
export interface PersistentState {
  currentTerm: number;
  votedFor: string | null;
  log: InternalLogEntry[];
}

// commitIndex: index of highest log entry known to be committed
// lastApllied: index of highest log entry applied to state machine
export interface VolatileState {
  // Ini yang nanti dipake buat apply ke KV store
  commitIndex: number;
  lastApplied: number;
}

// nextIndex: nextIndex for each follower: index of the next log entry to send to that follower, using peer address/id as key (cth: "127.0.0.1:5001")
// matchIndex: matchIndex for each follower: index of highest log entry known replicated on follower
export interface LeaderState {
  nextIndex: Record<string, number>;
  matchIndex: Record<string, number>;
}

// Global node state, representasi "raft state"
// Note: address/peers sama timer (RPC, Heartbeat, Election) ga di state, cuman tinggal di IRaftNode
export interface RaftNodeState {
  role: NodeRole;

  persistent: PersistentState;
  volatile: VolatileState;
  leaderState: LeaderState | null;
}
