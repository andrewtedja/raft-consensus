import { RaftRpcClient } from "../rpc/RaftRpcClient";

async function main() {
    const port = Number(process.argv[2] || 5001);
    const client = new RaftRpcClient("localhost", port);
    const res = await client.ping("client");
    
    console.log("[CLIENT] received:", res);
}

main();
