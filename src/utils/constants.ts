export const DATA_DIRECTORY = "./data";

// FAST mode (for development/testing - quick elections)
export const HEARTBEAT_INTERVAL = 50; // 50ms
export const ELECTION_TIMEOUT_MIN = 150; // 150ms
export const ELECTION_TIMEOUT_MAX = 300; // 300ms
export const RPC_TIMEOUT = 100; // 100ms

// SLOW mode (for realistic network)
// export const HEARTBEAT_INTERVAL = 1000;     // 1 second
// export const ELECTION_TIMEOUT_MIN = 3000;   // 3 seconds
// export const ELECTION_TIMEOUT_MAX = 6000;   // 6 seconds
// export const RPC_TIMEOUT = 2000;            // 2 seconds
