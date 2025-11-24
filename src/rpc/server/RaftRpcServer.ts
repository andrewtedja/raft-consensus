import * as grpc from "@grpc/grpc-js";
import { RaftServiceService } from "../../proto/raft";
import { createPingHandler } from "./handlers/PingHandler";
import { createApplyMembershipHandler } from "./handlers/AppendMembershipHandler";
import { IRaftNode } from "../../raft/interface/IRaftNode";
import { createAppendEntriesHandler } from "./handlers/AppendEntriesHandler";
import { createRequestVoteHandler } from "./handlers/RequestVoteHandler";
import { createExecuteHandler } from "./handlers/ExecuteHandler";
import { createRequestLogHandler } from "./handlers/RequestLogHandler";

// RaftRPCServer -> start grpc server, addService, bind
// https://grpc.io/docs/languages/node/basics/

// Ini dipanggil NodeBootstrap
export function startServer(node: IRaftNode, port: number) {
  const server = new grpc.Server();

  const handlers = {
    ping: createPingHandler(port),
    applyMembership: createApplyMembershipHandler(node),
    appendEntries: createAppendEntriesHandler(node),
    requestVote: createRequestVoteHandler(node),
    execute: createExecuteHandler(node),
    requestLog: createRequestLogHandler(node),
  };

  // Add service, nyambungin service ke handlers
  server.addService(RaftServiceService, handlers);

  const addr = `0.0.0.0:${port}`;

  server.bindAsync(
    addr,
    grpc.ServerCredentials.createInsecure(),
    (err, actualPort) => {
      if (err) {
        console.error("Bind failed:", err);
        return;
      }

      console.log(`Raft gRPC server started at ${addr}`);
    }
  );
}
