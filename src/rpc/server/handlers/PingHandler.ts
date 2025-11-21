import * as grpc from "@grpc/grpc-js";
import { PingRequest, PingResponse } from "../../../proto/raft";

export function createPingHandler(port: number) {
  return function PingHandler(
    call: grpc.ServerUnaryCall<PingRequest, PingResponse>,
    callback: grpc.sendUnaryData<PingResponse>
  ) {
    const sender = call.request.sender;
    console.log(`[SERVER] Ping from: ${sender}`);

    const reply: PingResponse = {
      message: `PONG from SERVER:${port}`,
    };

    callback(null, reply);
  };
}
