import {
	createRaftClient,
	sendApplyMembership,
	sendPing,
} from "../rpc/client/RaftRpcClient";

// entrypoint client (npm run client <port> <mode> <target>)
async function main() {
	const arg = process.argv[2] || "5001";
	const address = arg.includes(":") ? arg : `localhost:${arg}`;

	const mode = process.argv[3] || "ping";

	const target = process.argv[4]; // buat apply membership

	const client = createRaftClient(address);

	if (mode === "ping") {
		const reply = await sendPing(client, {
			sender: "client-hebat",
		});
		console.log("[CLIENT] Ping Reply:", reply);
		return;
	}

	if (mode === "apply") {
		if (!target) {
			console.error("Usage: npm run client <port> apply <newNodeAddress>");
			return;
		}

		const res = await sendApplyMembership(client, target);
		console.log("[CLIENT] ApplyMembership Response:", res);
		return;
	}

	console.log("Unknown command. Use: ping | apply");
}

main();
