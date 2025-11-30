import { IRaftNode } from "../interface/IRaftNode";

export function getPrevLogIndex(node: IRaftNode): number {
	return (
		node.state.persistent.log[node.state.persistent.log.length - 1]?.index ?? -1
	);
}

export function getPrevLogTerm(node: IRaftNode, index?: number): number {
	if (index === undefined) {
		return (
			node.state.persistent.log[node.state.persistent.log.length - 1]?.term ?? 0
		);
	}
	return node.state.persistent.log[index]?.term ?? 0;
}
