import { Command } from "../LogEntry";
import { RaftNodeState } from "../RaftState";

export interface IRaftNode {
	id: string;
	peers: string[]; // list of "ip:port"
	address: string; // address sendiri IP + port (cth: "127.0.0:5001")
	contactAddress: string | null;
	state: RaftNodeState;
	currentLeader: string | null; // T13
	electionTimer: NodeJS.Timeout | null;
	heartbeatTimer: NodeJS.Timeout | null;

	handleAppendEntries(req: any): Promise<any>;
	handleRequestVote(req: any): Promise<any>;
	handleApplyMembership(req: any): Promise<any>;
	handleExecute(req: any): Promise<any>;
	handleRequestLog(req: any): Promise<any>;

	startHeartbeat(): void;
	sendHeartbeat(): void;

	startElection(): void;
	stepDown(newTerm: number): void;
	becomeLeader(): void;
	resetElectionTimeout(): void;

	appendLog(command: Command): void;
	getPrevLogIndex(): number;
	getPrevLogTerm(index?: number): number;
}
