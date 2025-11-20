import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import path from "path";

const PROTO_PATH = path.join(__dirname, "../../proto/raft.proto");

const pkgDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObj = grpc.loadPackageDefinition(pkgDef) as any;

const raft = grpcObj.raft;

export class RaftRpcServer {
  private server: grpc.Server;

  constructor(private port: number) {
    this.server = new grpc.Server();
  }

  start() {
    this.server.addService(raft.RaftService.service, {
      Ping: this.ping.bind(this)
    });

    this.server.bindAsync(
      `0.0.0.0:${this.port}`,
      grpc.ServerCredentials.createInsecure(),
      () => {
        console.log(`[SERVER ${this.port}] gRPC server started`);
        this.server.start();
      }
    );
  }

  ping(call: any, callback: any) {
    console.log(`[SERVER ${this.port}] Got ping from ${call.request.sender}`);
    callback(null, { message: `pong from ${this.port}` });
  }
}
