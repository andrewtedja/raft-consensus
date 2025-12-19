import { startServer } from "./RaftRpcServer";
import { createRaftNode } from "../../raft/RaftNode";
import { createRaftClient, sendApplyMembership } from "../client/RaftRpcClient";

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
				let targetAddress = contactAddressArg;
				let response = await sendApplyMembership(
					createRaftClient(targetAddress),
					address
				);

				// Retry with correct leader if redirected
				if (response.status === "redirected") {
					if (response.leaderAddress && response.leaderAddress !== "") {
						console.log(
							`[${node.id}] Redirected to leader: ${response.leaderAddress}`
						);
						targetAddress = response.leaderAddress;
						node.currentLeader = response.leaderAddress;

						// Retry with the actual leader
						response = await sendApplyMembership(
							createRaftClient(targetAddress),
							address
						);
					} else {
						console.log(
							`[${node.id}] Redirected but leader unknown, will retry via election timeout`
						);
					}
				}

				if (response.status === "success") {
					node.peers = response.clusterAddresses.filter(
						(addr) => addr !== address
					);
					node.currentLeader = response.leaderAddress;
					console.log(
						`[${node.id}] Successfully joined cluster. Leader: ${response.leaderAddress}`
					);
					console.log(
						`[${node.id}] Cluster members: ${response.clusterAddresses.join(
							", "
						)}`
					);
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
}

main();
