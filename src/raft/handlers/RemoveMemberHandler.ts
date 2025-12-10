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
    if (node.state.role !== "leader") {
        return { success: false, leaderAddress: node.currentLeader || "" };
    }

    const targetAddress = req.nodeAddress;

    node.peers = node.peers.filter((p) => p !== targetAddress);

    if (node.state.leaderState) {
        delete node.state.leaderState.nextIndex[targetAddress];
        delete node.state.leaderState.matchIndex[targetAddress];
    }

    delete node.rpcClients[targetAddress];

    node.state.persistent.clusterMembers = node.peers;
    savePersistentState(DATA_DIRECTORY, node.id, node.state.persistent);

    console.log(`[${node.id}] Removed ${targetAddress}. Cluster size: ${node.peers.length + 1}`);
    return { success: true, leaderAddress: node.address };
}
