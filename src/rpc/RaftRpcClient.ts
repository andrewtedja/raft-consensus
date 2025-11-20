import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import path from "path";

const PROTO_PATH = path.join(__dirname, "../../proto/raft.proto");

const pkgDef = protoLoader.loadSync(PROTO_PATH, {});
const grpcObj = grpc.loadPackageDefinition(pkgDef) as any;

const raft = grpcObj.raft;

export class RaftRpcClient {
  private client: any;

  constructor(private host: string, private port: number) {
    this.client = new raft.RaftService(
      `${host}:${port}`,
      grpc.credentials.createInsecure()
    );
  }

  ping(sender: string) {
    return new Promise((resolve, reject) => {
      this.client.Ping({ sender }, (err: any, response: any) => {
        if (err) reject(err);
        else resolve(response.message);
      });
    });
  }
}
