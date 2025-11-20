import { createRaftClient, sendPing } from "../rpc/client/RaftRpcClient";

async function main() {
    const portArg = process.argv[2];
    const port = portArg ? parseInt(portArg) : 5001;

    const client = createRaftClient(port);

    const reply = await sendPing(client, {
        sender: "client-hebat",
    });
    console.log("[CLIENT] Received: ", reply)
}


main();
