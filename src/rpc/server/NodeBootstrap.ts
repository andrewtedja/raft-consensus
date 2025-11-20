import { startServer } from "./RaftRpcServer";

// Entrypoint Raft Node
function main() {
    const port = Number(process.argv[2] || 5001);
    startServer(port);
}

main();
