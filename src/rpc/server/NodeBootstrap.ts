import { startServer } from "./RaftRpcServer";
import { createRaftNode } from "../../raft/RaftNode";
import { createRaftClient, sendApplyMembership } from "../client/RaftRpcClient";
import { savePersistentState } from "../../raft/PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";

// Entrypoint Raft Node (npm run server <port> <contactAddress>)
async function main() {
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
		role: node.state.role,
	});

	// Start timer
	if (node.state.role === "leader") {
		console.log(`[${node.id}] Starting as LEADER, beginning heartbeats`);
		node.startHeartbeat();
	} else {
		console.log(`[${node.id}] Starting as FOLLOWER, setting election timeout`);
		node.resetElectionTimeout();

		// (auto join) Register diri ke leader
		if (contactAddressArg) {
			console.log(
				`[${node.id}] Attempting to join cluster via ${contactAddressArg}`
			);
			try {
				const leaderClient = createRaftClient(contactAddressArg);
				const response = await sendApplyMembership(leaderClient, address);

				if (response.status === "success") {
					//update local peers dr persistent
					node.peers = response.clusterAddresses.filter(
						(addr) => addr !== address
					);
					// Persist to disk
					node.state.persistent.clusterMembers = node.peers;
					savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);
					console.log(
						`[${node.id}] Successfully joined cluster. Leader: ${response.leaderAddress}`
					);
					console.log(
						`[${node.id}] Cluster members: ${response.clusterAddresses.join(
							", "
						)}`
					);
				} else if (response.status === "redirected") {
					console.log(
						`[${node.id}] Redirected to leader: ${response.leaderAddress}`
					);
					// TODO: nanti coba retry with actual leader
				} else {
					console.log(`[${node.id}] Join status: ${response.status}`);
				}
			} catch (error: any) {
				console.error(`[${node.id}] Failed to join cluster: ${error.message}`);
				console.log(`[${node.id}] Will retry via election timeout...`);
			}
		}
	}

	startServer(node, port);

	// commit testing
	// setInterval(() => {
	// if (node.state.role === "leader") {
	// 	node.appendLog({
	// 	type: "set",
	// 	key: "x",
	// 	value: String(Date.now())
	// 	});
	// }
	// }, 5000);

	// command testing
	setTimeout(() => {
		if (node.state.role === "leader") {
			node.appendLog({ type: "set", key: "x", value: "1" });
			node.appendLog({ type: "append", key: "x", value: "2" });
			node.appendLog({ type: "get", key: "x" });
		}
	}, 3000);
}

main();
