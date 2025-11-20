import { LogEntry, Command } from "./LogEntry";
import { RaftNodeState } from "./RaftState";
import { loadPersistentState } from "./PersistentStore";

const DATA_DIRECTORY = "./data"

// ms (global config)
export const HEARTBEAT_INTERVAL = 1000;
export const ELECTION_TIMEOUT_MIN = 150;
export const ELECTION_TIMEOUT_MAX = 300;
export const RPC_TIMEOUT = 500;


export interface IRaftNode {
    id: string;
    peers: string[]; // list of "ip:port"
    address: string; // address sendiri -> termasuk IP + port (cth: "127.0.0:5001")
    contactAddress: string | null;
    state: RaftNodeState;

    // RPC
    handleAppendEntries(req: any): Promise<any>;
    handleRequestVote(req: any): Promise<any>;

    startElection(): void;
    stepDown(newTerm: number): void;
    becomeLeader(): void;
    appendLog(command: Command): void;

    resetElectionTimeout(): void;
}

// Function buat create/ctr node
export function createRaftNode(config: {
    id: string;
    peers: string[];
    address: string;
    contactAddress: string | null;
}): IRaftNode {

    const persistent = loadPersistentState(DATA_DIRECTORY, config.id);
    // Nanti bikin persistent store yang nyimpen ke data_directory

    const state: RaftNodeState = {
        role: config.contactAddress ? "follower" : "leader",

        persistent,
        volatile: {
        commitIndex: 0,
        lastApplied: 0,
        },
        leaderState: config.contactAddress ? null :
        {
            nextIndex: Object.fromEntries(config.peers.map(p => [p, persistent.log.length + 1])),
            matchIndex: Object.fromEntries(config.peers.map(p => [p, 0])),
        },
    };

    return {
        id: config.id,
        peers: config.peers,
        address: config.address,
        contactAddress: config.contactAddress,
        state,

        // TODO: Implement ini
        handleAppendEntries: async () => { return {}; },
        handleRequestVote: async () => { return {}; },
        startElection: () => {},
        stepDown: () => {},
        becomeLeader() {},
        appendLog: () => {},
        resetElectionTimeout: () => {},
    };
}
