import * as grpc from "@grpc/grpc-js";
import { RaftServiceService } from "../../proto/raft";
import { createPingController } from "./controllers/PingController";
import { createApplyMembershipController } from "./controllers/AppendMembershipController";
import { createRemoveMemberController } from "./controllers/RemoveMemberController";
import { IRaftNode } from "../../raft/interface/IRaftNode";
import { createAppendEntriesController } from "./controllers/AppendEntriesController";
import { createRequestVoteController } from "./controllers/RequestVoteController";
import { createExecuteController } from "./controllers/ExecuteController";
import { createRequestLogController } from "./controllers/RequestLogController";

// RaftRPCServer -> start grpc server, addService, bind
// https://grpc.io/docs/languages/node/basics/

// Ini dipanggil NodeBootstrap
export function startServer(node: IRaftNode, port: number) {
	const server = new grpc.Server();

	const handlers = {
		ping: createPingController(port),
		applyMembership: createApplyMembershipController(node),
		removeMember: createRemoveMemberController(node),
		appendEntries: createAppendEntriesController(node),
		requestVote: createRequestVoteController(node),
		execute: createExecuteController(node),
		requestLog: createRequestLogController(node),
	};

	// Add service, nyambungin service ke handlers
	server.addService(RaftServiceService, handlers);

	const addr = `localhost:${port}`;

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
