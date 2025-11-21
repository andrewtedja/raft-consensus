import {
  AppendEntriesResponse,
  ApplyMembershipRequest,
  ApplyMembershipResponse,
  RaftServiceClient,
} from "../../proto/raft";
import * as grpc from "@grpc/grpc-js";
import {
  PingRequest,
  AppendEntriesRequest,
  // RequestVoteRequest
} from "../../proto/raft";

// Helper function untuk ngirim:
// Ping, AppendEntries, RequestVote
export const createRaftClient = (port = 5001) => {
  const addr = `localhost:${port}`;
  return new RaftServiceClient(addr, grpc.credentials.createInsecure());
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

// REQUEST VOTE (nanti)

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
