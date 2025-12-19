import { IRaftNode } from "../interface/IRaftNode";
import { applyToStateMachine, applyTransaction } from "./KVStore";

export function applyCommittedEntries(node: IRaftNode): void {
	while (node.state.volatile.lastApplied < node.state.volatile.commitIndex) {
		node.state.volatile.lastApplied++;

		const entry = node.state.persistent.log[node.state.volatile.lastApplied];
		if (!entry) continue;

		let result: string;

		// ngapus dari daftar peers
		if (entry.command.type === "remove-member" && entry.command.address) {
			const targetAddr = entry.command.address;

			node.peers = node.peers.filter((p) => p !== targetAddr);

			// clean RPC Client (biar ga kmakan memory aja)
			if (node.rpcClients[targetAddr]) {
				delete node.rpcClients[targetAddr];
			}

			// delete failure counter
			if (node.heartbeatFailures[targetAddr]) {
				delete node.heartbeatFailures[targetAddr];
			}

			console.log(`[${node.id}] APPLY membership: REMOVED ${targetAddr}`);
			continue;
		}

		if (entry.command.type === "add-member" && entry.command.address) {
			const newMember = entry.command.address;
			if (!node.peers.includes(newMember)) {
				console.log(`[${node.id}] APPLY membership: adding ${newMember}`);
				node.peers.push(newMember);

				if (node.state.role === "leader" && node.state.leaderState) {
					node.state.leaderState.nextIndex[newMember] =
						node.state.persistent.log.length;
					node.state.leaderState.matchIndex[newMember] = -1;

					const {
						createRaftClient,
					} = require("../../rpc/client/RaftRpcClient");
					node.rpcClients[newMember] = createRaftClient(newMember);
				}
			}
			continue;
		}

		// txn bonus
		if (entry.command.type === "txn" && entry.command.commands) {
			for (const cmd of entry.command.commands) {
				result = applyToStateMachine(node.kvStore, cmd);
				console.log(
					`[${node.id}][${node.state.role.toUpperCase()}] APPLY entry #${
						node.state.volatile.lastApplied
					} (txn): ${cmd.type} ${cmd.key}="${
						cmd.value
					}" -> KV: ${JSON.stringify(node.kvStore)}`
				);
			}
		} else {
			result = applyToStateMachine(node.kvStore, entry.command);
			console.log(
				`[${node.id}][${node.state.role.toUpperCase()}] APPLY entry #${
					node.state.volatile.lastApplied
				}: ${entry.command.type} ${entry.command.key}="${
					entry.command.value
				}" -> KV: ${JSON.stringify(node.kvStore)}`
			);
		}
	}
}
