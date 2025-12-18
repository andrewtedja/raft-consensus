import {
    createRaftClient,
    sendApplyMembership,
    sendPing,
    sendExecute,
    sendRequestLog,
    sendRemoveMember,
} from "../rpc/client/RaftRpcClient";


async function main() {
    const arg = process.argv[2] || "5001";
    const address = arg.includes(":") ? arg : `localhost:${arg}`;

    const mode = process.argv[3] || "ping";
    const client = createRaftClient(address);

    // PING
    if (mode === "ping") {
        const reply = await sendPing(client, {
            sender: "client",
        });
        console.log("PONG");
        return;
    }

    // APPLY MEMBERSHIP
    if (mode === "apply") {
        const target = process.argv[4];
        if (!target) {
            console.error("Usage: npm run client <port> apply <newNodeAddress>");
            return;
        }
        const res = await sendApplyMembership(client, target);
        console.log("[CLIENT] ApplyMembership Response:", res);
        return;
    }

    // GET
    if (mode === "get") {
        const key = process.argv[4];
        if (!key) {
            console.error('Usage: npm run client <port> get <key>');
            return;
        }
        const res = await sendExecute(client, {
            command: "get",
            key: key,
            value: "",
            commands: []
        });
        console.log(res.result);
        return;
    }

    // SET
    if (mode === "set") {
        const key = process.argv[4];
        const value = process.argv[5];
        if (!key || !value) {
            console.error('Usage: npm run client <port> set <key> <value>');
            return;
        }
        const res = await sendExecute(client, {
            command: "set",
            key: key,
            value: value,
            commands: []
        });
        console.log(res.result);
        return;
    }

    // STRLN
    if (mode === "strln") {
        const key = process.argv[4];
        if (!key) {
            console.error('Usage: npm run client <port> strln <key>');
            return;
        }
        const res = await sendExecute(client, {
            command: "strln",
            key: key,
            value: "",
            commands: []
        });
        console.log(res.result);
        return;
    }

    // DEL
    if (mode === "del") {
        const key = process.argv[4];
        if (!key) {
            console.error('Usage: npm run client <port> del <key>');
            return;
        }
        const res = await sendExecute(client, {
            command: "del",
            key: key,
            value: "",
            commands: []
        });
        console.log(res.result);
        return;
    }

    // APPEND
    if (mode === "append") {
        const key = process.argv[4];
        const value = process.argv[5];
        if (!key || !value) {
            console.error('Usage: npm run client <port> append <key> <value>');
            return;
        }
        const res = await sendExecute(client, {
            command: "append",
            key: key,
            value: value,
            commands: []
        });
        console.log(res.result);
        return;
    }

    // LOG
    if (mode === "log") {
        const res = await sendRequestLog(client, {});
        if (res.entries && res.entries.length > 0) {
            console.log(`[CLIENT] Retrieved ${res.entries.length} log entries`);
            res.entries.forEach((entry, idx) => {
                console.log(`  [${idx}] Term: ${entry.term}, Command: ${entry.command}, Key: ${entry.key}, Value: ${entry.value}`);
            });
        } else {
            console.log("[CLIENT] No log entries");
        }
        return;
    }

    // REMOVE
    if (mode === "remove") {
        const target = process.argv[4];
        if (!target) {
            console.error("Usage: npm run client <port> remove <nodeAddress>");
            return;
        }
        const res = await sendRemoveMember(client, target);
        console.log("[CLIENT] RemoveMember Response:", res);
        return;
    }

    // TRANSAKSI
    if (mode === "txn") {
        // Format: npm run client <port> txn set:key=value append:key=value ...
        const rawCommands = process.argv.slice(4);
        if (rawCommands.length === 0) {
            console.error("Usage: npm run client <port> txn <command1> <command2> ...");
            return;
        }

        const commands = rawCommands.map(str => {
            const [typePart, rest] = str.split(":");
            if (!typePart || !rest) {
                throw new Error(`Invalid command format: ${str}. Expected type:key=value`);
            }
            const [key, value] = rest.split("=");
            if (!key || value === undefined) {
                throw new Error(`Invalid key=value in command: ${str}`);
            }
            return {
                command: typePart.toLowerCase(),
                key,
                value,
            };
        });

        const res = await sendExecute(client, {
            command: "txn",
            key: "",      // top-level key tidak dipakai
            value: "",    // top-level value tidak dipakai
            commands,     // harus array CommandProto
        });

        console.log(res.result);
        return;
    }

    if (mode === "request_log") {
        const res = await sendExecute(client, {
            command: "request_log",
            key: "",
            value: "",
            commands: []
        });

        console.log("[CLIENT] Request Log:");
        console.log(res.result);
        return;
    }

    console.log("Unknown command. Use: ping | apply | get | set | strln | del | append | log | remove");
}

main().catch(err => {
    console.error("[CLIENT ERROR]", err.message);
    process.exit(1);
});
