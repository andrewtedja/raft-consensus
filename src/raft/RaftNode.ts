import { LogEntry, Command } from "./LogEntry";
import { RaftNodeState } from "./RaftState";
import { loadPersistentState } from "./PersistentStore";
import { ApplyMembershipRequest, ApplyMembershipResponse } from "../proto/raft";
import { toProtoLog } from "../rpc/server/helpers/ConvertLog";

const DATA_DIRECTORY = "./data";

// ms (global config)
export const HEARTBEAT_INTERVAL = 1000;
export const ELECTION_TIMEOUT_MIN = 150;
export const ELECTION_TIMEOUT_MAX = 300;
export const RPC_TIMEOUT = 500;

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

    // TODO: Implement ini
    handleAppendEntries: async () => {
      return {};
    },

    handleRequestVote: async (req) => {
      return {};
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
