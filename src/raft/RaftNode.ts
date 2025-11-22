import { Command } from "./LogEntry";
import { RaftNodeState } from "./RaftState";
import { loadPersistentState, savePersistentState } from "./PersistentStore";
import {
  AppendEntriesRequest,
  AppendEntriesResponse,
  ApplyMembershipRequest,
  ApplyMembershipResponse,
} from "../proto/raft";
import { toInternalLog, toProtoLog } from "../rpc/server/helpers/ConvertLog";
import { DATA_DIRECTORY } from "../utils/constants/constants";

export interface IRaftNode {
  id: string;
  peers: string[]; // list of "ip:port"
  address: string; // address sendiri IP + port (cth: "127.0.0:5001")
  contactAddress: string | null;
  state: RaftNodeState;
  currentLeader: string | null; // T13

  handleAppendEntries(req: any): Promise<any>;
  handleRequestVote(req: any): Promise<any>;
  handleApplyMembership(req: any): Promise<any>;
  handleExecute(req: any): Promise<any>;
  handleRequestLog(req: any): Promise<any>;

  startElection(): void;
  stepDown(newTerm: number): void;
  becomeLeader(): void;
  appendLog(command: Command): void;
  resetElectionTimeout(): void;

  getPrevLogIndex(): number;
  getPrevLogTerm(): number;
}

// Function buat create/ctr node
export function createRaftNode(config: {
  id: string;
  peers: string[];
  address: string;
  contactAddress: string | null;
  currentLeader: string | null;
}): IRaftNode {
  const persistent = loadPersistentState(DATA_DIRECTORY, config.id);
  // Nanti bikin persistent store yang nyimpen ke data_directory

  const state: RaftNodeState = {
    role: config.contactAddress ? "follower" : "leader",
    persistent,
    volatile: {
      commitIndex: -1,
      lastApplied: -1,
    },
    leaderState: config.contactAddress
      ? null
      : {
          nextIndex: Object.fromEntries(
            config.peers.map((p) => [p, persistent.log.length])
          ),
          matchIndex: Object.fromEntries(config.peers.map((p) => [p, 0])),
        },
  };

  return {
    id: config.id,
    peers: config.peers,
    address: config.address,
    contactAddress: config.contactAddress,
    currentLeader: config.currentLeader,
    state,

    // T8 (Follower-side AppendEntries)
    handleAppendEntries: async function (
      req: AppendEntriesRequest
    ): Promise<AppendEntriesResponse> {
      let currentTerm = this.state.persistent.currentTerm;
      const leaderTerm = req.term;

      // Outdated term -> reject
      if (leaderTerm < currentTerm) {
        return {
          term: currentTerm,
          success: false,
        };
      }

      // Update term ikutin leader
      if (leaderTerm > currentTerm) {
        this.state.persistent.currentTerm = leaderTerm;
        currentTerm = leaderTerm;
        this.state.role = "follower";
        this.state.persistent.votedFor = null;

        savePersistentState(DATA_DIRECTORY, this.id, this.state.persistent);
      }

      // prevlogIndex + term check
      if (req.prevLogIndex >= 0) {
        const prevEntry = this.state.persistent.log[req.prevLogIndex];

        if (!prevEntry) {
          return { term: this.state.persistent.currentTerm, success: false };
        }

        if (prevEntry.term !== req.prevLogTerm) {
          return { term: this.state.persistent.currentTerm, success: false };
        }
      }

      // Conflict handling (term berbeda)
      // misal leaderkirim index sama, term beda, follower apus entry until end of followers entry
      // intinya entry nya follwoer itu irrelevant kalo tidak fit sama term dan index leader
      let insertIndex = req.prevLogIndex + 1;
      const incomingInternalLog = toInternalLog(req.entries, insertIndex);

      for (let i = 0; i < incomingInternalLog.length; i++) {
        const localLog = this.state.persistent.log[insertIndex + i];
        const incoming = incomingInternalLog[i];

        if (localLog && incoming) {
          if (localLog.term !== incoming.term) {
            this.state.persistent.log = this.state.persistent.log.slice(
              0,
              insertIndex + i
            );

            break;
          }
        }
      }

      // append missing entries
      for (let i = 0; i < incomingInternalLog.length; i++) {
        const entry = incomingInternalLog[i];
        if (!entry) continue;
        const idx = insertIndex + i;

        if (idx >= this.state.persistent.log.length) {
          this.state.persistent.log.push(entry);
        }
      }

      // updt commitIndex
      if (req.leaderCommit > this.state.volatile.commitIndex) {
        this.state.volatile.commitIndex = Math.min(
          req.leaderCommit,
          this.state.persistent.log.length - 1
        );
      }

      savePersistentState(DATA_DIRECTORY, this.id, this.state.persistent);
      return {
        term: this.state.persistent.currentTerm,
        success: true,
      };
    },

    // T7 (RequestVote)
    handleRequestVote: async (req) => {
      return {};
    },

    handleExecute: async function (req) {
      return { status: "not-implemented" };
    },

    handleRequestLog: async function (req) {
      return { log: [] };
    },

    startElection: () => {},
    stepDown: () => {},
    becomeLeader() {},
    appendLog: () => {}, // T8-T9

    handleApplyMembership: async function (
      req: ApplyMembershipRequest
    ): Promise<ApplyMembershipResponse> {
      const newNodeAddress = req.newNodeAddress;

      if (this.state.role !== "leader") {
        return {
          status: "redirected",
          leaderAddress: this.currentLeader || this.contactAddress || "",
          log: [],
          clusterAddresses: [],
        };
      }

      if (!this.peers.includes(newNodeAddress)) {
        this.peers.push(newNodeAddress);
      } else {
        return {
          status: "already-member",
          leaderAddress: this.address,
          log: toProtoLog(this.state.persistent.log),
          clusterAddresses: [this.address, ...this.peers],
        };
      }

      return {
        status: "success",
        leaderAddress: this.address,
        log: toProtoLog(this.state.persistent.log),
        clusterAddresses: [this.address, ...this.peers],
      };
    },

    // Dipake di T9 (AppendEntries Leader Side)
    getPrevLogIndex() {
      return (
        this.state.persistent.log[this.state.persistent.log.length - 1]
          ?.index ?? -1
      );
    },

    getPrevLogTerm() {
      return (
        this.state.persistent.log[this.state.persistent.log.length - 1]?.term ??
        0
      );
    },
    resetElectionTimeout: () => {}, // T5-T6
  };
}
