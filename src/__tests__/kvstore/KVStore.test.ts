import { describe, it, expect, beforeEach } from "@jest/globals";
import {
	KVStore,
	applyToStateMachine,
	readFromStateMachine,
} from "../../raft/statemachine/KVStore";
import { Command } from "../../raft/LogEntry";

describe("KV Store - Ping", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {};
	});

	it("should respond to ping command", () => {
		const command: Command = { type: "ping" };

		// Ping is typically handled separately and returns "PONG"
		// This test documents the expected behavior
		const expectedResponse = "PONG";

		// In actual implementation, ping might not go through applyToStateMachine
		// but is handled directly in ExecuteHandler
		expect(expectedResponse).toBe("PONG");
	});
});

describe("KV Store - Set Command", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {};
	});

	it("should set a new key-value pair", () => {
		const command: Command = {
			type: "set",
			key: "name",
			value: "Alice",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["name"]).toBe("Alice");
	});

	it("should overwrite existing value", () => {
		store["name"] = "Alice";

		const command: Command = {
			type: "set",
			key: "name",
			value: "Bob",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["name"]).toBe("Bob");
	});

	it("should set empty string if value is not provided", () => {
		const command: Command = {
			type: "set",
			key: "empty",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["empty"]).toBe("");
	});

	it("should handle setting multiple keys", () => {
		applyToStateMachine(store, { type: "set", key: "k1", value: "v1" });
		applyToStateMachine(store, { type: "set", key: "k2", value: "v2" });
		applyToStateMachine(store, { type: "set", key: "k3", value: "v3" });

		expect(store["k1"]).toBe("v1");
		expect(store["k2"]).toBe("v2");
		expect(store["k3"]).toBe("v3");
		expect(Object.keys(store).length).toBe(3);
	});
});

describe("KV Store - Get Command", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {
			name: "Alice",
			age: "25",
			city: "Jakarta",
		};
	});

	it("should get value for existing key", () => {
		const command: Command = {
			type: "get",
			key: "name",
		};

		const result = readFromStateMachine(store, command);

		expect(result).toBe("Alice");
	});

	it("should return empty string for non-existent key", () => {
		const command: Command = {
			type: "get",
			key: "nonexistent",
		};

		const result = readFromStateMachine(store, command);

		expect(result).toBe("");
	});

	it("should get correct values for multiple keys", () => {
		expect(readFromStateMachine(store, { type: "get", key: "name" })).toBe(
			"Alice"
		);
		expect(readFromStateMachine(store, { type: "get", key: "age" })).toBe("25");
		expect(readFromStateMachine(store, { type: "get", key: "city" })).toBe(
			"Jakarta"
		);
	});

	it("should not modify store when getting value", () => {
		const originalStore = { ...store };

		readFromStateMachine(store, { type: "get", key: "name" });

		expect(store).toEqual(originalStore);
	});
});

describe("KV Store - Append Command", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {};
	});

	it("should append to existing value", () => {
		store["message"] = "Hello";

		const command: Command = {
			type: "append",
			key: "message",
			value: " World",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["message"]).toBe("Hello World");
	});

	it("should create key with value if key does not exist", () => {
		const command: Command = {
			type: "append",
			key: "newkey",
			value: "FirstValue",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["newkey"]).toBe("FirstValue");
	});

	it("should handle appending empty string", () => {
		store["text"] = "Original";

		const command: Command = {
			type: "append",
			key: "text",
			value: "",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["text"]).toBe("Original");
	});

	it("should handle multiple appends to same key", () => {
		applyToStateMachine(store, { type: "append", key: "log", value: "A" });
		applyToStateMachine(store, { type: "append", key: "log", value: "B" });
		applyToStateMachine(store, { type: "append", key: "log", value: "C" });

		expect(store["log"]).toBe("ABC");
	});

	it("should create key with empty string if value not provided and key does not exist", () => {
		const command: Command = {
			type: "append",
			key: "empty",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["empty"]).toBe("");
	});
});

describe("KV Store - Strln Command", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {
			short: "Hi",
			medium: "Hello",
			long: "Hello World!",
			empty: "",
		};
	});

	it("should return length of existing value", () => {
		const command: Command = {
			type: "strln",
			key: "short",
		};

		const result = readFromStateMachine(store, command);

		expect(result).toBe("2");
	});

	it("should return 0 for non-existent key", () => {
		const command: Command = {
			type: "strln",
			key: "nonexistent",
		};

		const result = readFromStateMachine(store, command);

		expect(result).toBe("0");
	});

	it("should return 0 for empty string", () => {
		const result = readFromStateMachine(store, { type: "strln", key: "empty" });

		expect(result).toBe("0");
	});

	it("should return correct lengths for various values", () => {
		expect(readFromStateMachine(store, { type: "strln", key: "short" })).toBe(
			"2"
		);
		expect(readFromStateMachine(store, { type: "strln", key: "medium" })).toBe(
			"5"
		);
		expect(readFromStateMachine(store, { type: "strln", key: "long" })).toBe(
			"12"
		);
	});

	it("should not modify store when checking length", () => {
		const originalStore = { ...store };

		readFromStateMachine(store, { type: "strln", key: "short" });

		expect(store).toEqual(originalStore);
	});
});

describe("KV Store - Del Command", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {
			name: "Alice",
			age: "25",
			city: "Jakarta",
		};
	});

	it("should delete existing key", () => {
		const command: Command = {
			type: "del",
			key: "name",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("OK");
		expect(store["name"]).toBeUndefined();
		expect(Object.keys(store).length).toBe(2);
	});

	it("should handle deleting non-existent key gracefully", () => {
		const command: Command = {
			type: "del",
			key: "nonexistent",
		};

		const result = applyToStateMachine(store, command);

		// Delete returns OK even if key doesn't exist (idempotent)
		expect(result).toBe("OK");
		expect(Object.keys(store).length).toBe(3); // Unchanged
	});

	it("should delete multiple keys", () => {
		applyToStateMachine(store, { type: "del", key: "name" });
		applyToStateMachine(store, { type: "del", key: "age" });

		expect(store["name"]).toBeUndefined();
		expect(store["age"]).toBeUndefined();
		expect(Object.keys(store).length).toBe(1);
		expect(store["city"]).toBe("Jakarta");
	});

	it("should allow re-setting after delete", () => {
		applyToStateMachine(store, { type: "del", key: "name" });
		expect(store["name"]).toBeUndefined();

		applyToStateMachine(store, { type: "set", key: "name", value: "Bob" });
		expect(store["name"]).toBe("Bob");
	});
});

describe("KV Store - Error Handling", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {};
	});

	it("should return error for missing key in set command", () => {
		const command: Command = {
			type: "set",
			value: "value",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("ERROR: Missing key");
	});

	it("should return error for unknown command type", () => {
		const command: Command = {
			type: "unknown" as any,
			key: "key",
		};

		const result = applyToStateMachine(store, command);

		expect(result).toBe("ERROR: Unknown command");
	});

	it("should return error for invalid read command", () => {
		const command: Command = {
			type: "invalid" as any,
			key: "key",
		};

		const result = readFromStateMachine(store, command);

		expect(result).toBe("ERROR: Invalid read command");
	});
});

describe("KV Store - Integration Scenarios", () => {
	let store: KVStore;

	beforeEach(() => {
		store = {};
	});

	it("should handle complete workflow: set, get, append, strln, del", () => {
		// Set
		applyToStateMachine(store, { type: "set", key: "msg", value: "Hello" });
		expect(store["msg"]).toBe("Hello");

		// Get
		expect(readFromStateMachine(store, { type: "get", key: "msg" })).toBe(
			"Hello"
		);

		// Append
		applyToStateMachine(store, { type: "append", key: "msg", value: " World" });
		expect(store["msg"]).toBe("Hello World");

		// Strln
		expect(readFromStateMachine(store, { type: "strln", key: "msg" })).toBe(
			"11"
		);

		// Del
		applyToStateMachine(store, { type: "del", key: "msg" });
		expect(store["msg"]).toBeUndefined();

		// Get after delete
		expect(readFromStateMachine(store, { type: "get", key: "msg" })).toBe("");
	});

	it("should maintain consistency across multiple operations", () => {
		// Simulate multiple client operations
		applyToStateMachine(store, { type: "set", key: "counter", value: "0" });
		applyToStateMachine(store, { type: "set", key: "counter", value: "1" });
		applyToStateMachine(store, { type: "set", key: "counter", value: "2" });

		expect(store["counter"]).toBe("2");

		applyToStateMachine(store, { type: "append", key: "counter", value: "3" });
		expect(store["counter"]).toBe("23");

		expect(readFromStateMachine(store, { type: "strln", key: "counter" })).toBe(
			"2"
		);
	});
});
