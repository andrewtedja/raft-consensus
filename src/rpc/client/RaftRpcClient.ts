import {
	AppendEntriesResponse,
	ApplyMembershipRequest,
	ApplyMembershipResponse,
	ExecuteRequest,
	ExecuteResponse,
	RaftServiceClient,
	RequestLogRequest,
	RequestLogResponse,
	RequestVoteRequest,
	RequestVoteResponse,
} from "../../proto/raft";
import * as grpc from "@grpc/grpc-js";

// Temporary types until proto is regenerated
interface RemoveMemberRequest {
	nodeAddress: string;
}

interface RemoveMemberResponse {
	success: boolean;
	leaderAddress: string;
}
import {
	PingRequest,
	AppendEntriesRequest,
	// RequestVoteRequest
} from "../../proto/raft";

// Helper function untuk ngirim:
// Ping, AppendEntries, RequestVote
export const createRaftClient = (address: string) => {
	return new RaftServiceClient(address, grpc.credentials.createInsecure());
};

// PING
export const sendPing = (
	client: RaftServiceClient,
	req: PingRequest
): Promise<string> => {
	return new Promise((resolve, reject) => {
		client.ping(req, (err, res) => {
			if (err) {
				reject(err);
			} else {
				resolve(res?.message ?? "");
			}
		});
	});
};

// APPLY MEMBERSHIP
export const sendApplyMembership = (
	client: RaftServiceClient,
	newNodeAddress: string
): Promise<ApplyMembershipResponse> => {
	return new Promise((resolve, reject) => {
		client.applyMembership({ newNodeAddress }, (err, res) => {
			if (err) {
				reject(err);
			} else {
				resolve(res);
			}
		});
	});
};

// APPEND ENTRIES
export const sendAppendEntries = (
	client: RaftServiceClient,
	req: AppendEntriesRequest
): Promise<AppendEntriesResponse> => {
	return new Promise((resolve, reject) => {
		client.appendEntries(req, (err, res) => {
			if (err) {
				reject(err);
			} else {
				resolve(res);
			}
		});
	});
};

// REQUEST VOTE
export const sendRequestVote = (
	client: RaftServiceClient,
	req: RequestVoteRequest
): Promise<RequestVoteResponse> => {
	return new Promise((resolve, reject) => {
		client.requestVote(req, (err, res) => {
			if (err) {
				reject(err);
			} else {
				resolve(res);
			}
		});
	});
};

// EXECUTE
export const sendExecute = (
	client: RaftServiceClient,
	req: ExecuteRequest
): Promise<ExecuteResponse> => {
	return new Promise((resolve, reject) => {
		client.execute(req, (err, res) => {
			if (err) reject(err);
			else resolve(res);
		});
	});
};

// REQUEST LOG
export const sendRequestLog = (
	client: RaftServiceClient,
	req: RequestLogRequest
): Promise<RequestLogResponse> => {
	return new Promise((resolve, reject) => {
		client.requestLog(req, (err, res) => {
			if (err) reject(err);
			else resolve(res);
		});
	});
};

// REMOVE MEMBER
export const sendRemoveMember = (
	client: RaftServiceClient,
	nodeAddress: string
): Promise<RemoveMemberResponse> => {
	return new Promise((resolve, reject) => {
		(client as any).removeMember({ nodeAddress }, (err: any, res: any) => {
			if (err) reject(err);
			else resolve(res);
		});
	});
};
