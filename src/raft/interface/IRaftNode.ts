import { Command } from "../LogEntry";
import { RaftNodeState } from "../RaftState";
import { KVStore } from "../statemachine/KVStore";
import {
	AppendEntriesRequest,
	AppendEntriesResponse,
	RequestVoteRequest,
	RequestVoteResponse,
	ApplyMembershipRequest,
	ApplyMembershipResponse,
	ExecuteRequest,
	ExecuteResponse,
	RequestLogRequest,
	RequestLogResponse,
	RemoveMemberRequest,
	RemoveMemberResponse,
	RaftServiceClient,
} from "../../proto/raft";

export interface IRaftNode {
	id: string;
	peers: string[]; // list of "ip:port"
	address: string; // address sendiri IP + port (cth: "127.0.0:5001")
	contactAddress: string | null;
	state: RaftNodeState;
	currentLeader: string | null; // T13
	electionTimer: NodeJS.Timeout | null;
	heartbeatTimer: NodeJS.Timeout | null;
	rpcClients: Record<string, RaftServiceClient>; // RPC clients for each peer
	kvStore: KVStore;
	heartbeatFailures: Record<string, number>;

	handleAppendEntries(
		req: AppendEntriesRequest
	): Promise<AppendEntriesResponse>;
	handleRequestVote(req: RequestVoteRequest): Promise<RequestVoteResponse>;
	handleApplyMembership(
		req: ApplyMembershipRequest
	): Promise<ApplyMembershipResponse>;
	handleRemoveMember(req: RemoveMemberRequest): Promise<RemoveMemberResponse>;
	handleExecute(req: ExecuteRequest): Promise<ExecuteResponse>;
	handleRequestLog(req: RequestLogRequest): Promise<RequestLogResponse>;

	startHeartbeat(): void;
	sendHeartbeat(): Promise<void>;

	startElection(): void;
	stepDown(newTerm?: number): void;
	becomeLeader(): void;
	resetElectionTimeout(): void;

	appendLog(command: Command): void;
	getPrevLogIndex(): number;
	getPrevLogTerm(index?: number): number;

	getClusterMembers(): string[];
}
