import * as grpc from "@grpc/grpc-js";
import { PingRequest, PingResponse } from "../../../proto/raft";

export function createPingController(port: number) {
	return function PingController(
		call: grpc.ServerUnaryCall<PingRequest, PingResponse>,
		callback: grpc.sendUnaryData<PingResponse>
	) {
		const sender = call.request.sender;
		console.log(`[SERVER] 🔴 PING from: ${sender}`);

		const reply: PingResponse = {
			message: `🟢 PONG from SERVER:${port}`,
		};

		callback(null, reply);
	};
}
