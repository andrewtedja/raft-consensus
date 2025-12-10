import { IRaftNode } from "../interface/IRaftNode";
import { savePersistentState } from "../PersistentStore";
import { DATA_DIRECTORY } from "../../constants/constants";

interface RemoveMemberRequest {
  nodeAddress: string;
}

interface RemoveMemberResponse {
  success: boolean;
  leaderAddress: string;
}

export async function handleRemoveMember(
  node: IRaftNode,
  req: RemoveMemberRequest
): Promise<RemoveMemberResponse> {
    // Only leader can remove members
    if (node.state.role !== "leader") {
        console.log(`[${node.id}] RemoveMember rejected: not leader. Current leader: ${node.currentLeader}`);
        return { success: false, leaderAddress: node.currentLeader || "" };
    }

    const targetAddress = req.nodeAddress;

    // Check if target is in the cluster
    if (!node.peers.includes(targetAddress)) {
        console.log(`[${node.id}] RemoveMember rejected: ${targetAddress} is not in cluster`);
        return { success: false, leaderAddress: node.address };
    }

    const oldClusterSize = node.peers.length + 1; // +1 for leader itself

    // Remove from peers list
    node.peers = node.peers.filter((p) => p !== targetAddress);

    // Clean up leader state tracking for this node
    if (node.state.leaderState) {
        delete node.state.leaderState.nextIndex[targetAddress];
        delete node.state.leaderState.matchIndex[targetAddress];
    }

    // Clean up RPC client
    if (node.rpcClients[targetAddress]) {
        // Gracefully close the gRPC client connection
        node.rpcClients[targetAddress].close();
        delete node.rpcClients[targetAddress];
    }

    // Update persistent state
    node.state.persistent.clusterMembers = node.peers;
    savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

    const newClusterSize = node.peers.length + 1;
    const newMajority = Math.floor(newClusterSize / 2) + 1;

    console.log(`[${node.id}] ✓ Successfully removed ${targetAddress} from cluster`);
    console.log(`[${node.id}]   Old cluster size: ${oldClusterSize}`);
    console.log(`[${node.id}]   New cluster size: ${newClusterSize}`);
    console.log(`[${node.id}]   New majority needed: ${newMajority}`);
    console.log(`[${node.id}]   Remaining peers: ${node.peers.length > 0 ? node.peers.join(', ') : '(none - single node)'}`);
    console.log(`[${node.id}] Note: Please manually stop the removed node (${targetAddress}) with Ctrl+C`);

    return { success: true, leaderAddress: node.address };
}
