import { startServer } from "./RaftRpcServer";
import { createRaftNode } from "../../raft/RaftNode";

// Entrypoint Raft Node (npm run server <port> <contactAddress>)
function main() {
	const port = Number(process.argv[2] || 5001);

	const contactAddressArg =
		process.argv[3] !== undefined ? String(process.argv[3]) : null;

	const host = process.argv[4] || "localhost";

	const address = `${host}:${port}`;

	// if leader => currentLeader = own address
	// if follower => currentLeader = contactAddress
	const currentLeader = contactAddressArg || address;

	const node = createRaftNode({
		id: `node-${port}`,
		peers: [],
		address: address,
		contactAddress: contactAddressArg,
		currentLeader: currentLeader,
	});

	console.log("Starting Raft node with config:", {
		address,
		contactAddress: contactAddressArg,
	});
	startServer(node, port);
}

main();
