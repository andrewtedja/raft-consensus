import * as grpc from "@grpc/grpc-js";
import { RaftServiceService, PingRequest, PingResponse } from "../../proto/raft"

// RaftRPCServer -> start grpc server, addService, bind
// https://grpc.io/docs/languages/node/basics/



// Ini dipanggil NodeBootstrap
export function startServer(port = 50051) {
    const server = new grpc.Server();

    const handlers = {
        ping(
            call: grpc.ServerUnaryCall<PingRequest, PingResponse>,
            callback: grpc.sendUnaryData<PingResponse>
        ) {
            const sender = call.request.sender;
            console.log(`[SERVER] Ping from: ${sender}`);

            const reply: PingResponse = {
                message: `pong from ${port}`,
            };

            callback(null, reply);
        },
    };

    // Add service, nyambungin service ke handlers
    server.addService(RaftServiceService, handlers);

    const addr = `0.0.0.0:${port}`;

    server.bindAsync(addr, grpc.ServerCredentials.createInsecure(), (err, actualPort) => {
        if (err) {
            console.error("Bind failed:", err);
            return;
        }

        console.log(`Raft gRPC server started at ${addr}`);
    });
}
