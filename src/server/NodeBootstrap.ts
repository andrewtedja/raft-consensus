import { RaftRpcServer } from "../rpc/RaftRpcServer";

function main(){
    const port = Number(process.argv[2] || 5001);
    
    const server = new RaftRpcServer(port);
    server.start();
}

main();