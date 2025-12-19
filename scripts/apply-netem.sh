#!/bin/bash
# Apply network chaos (tc netem) to all Raft nodes

set -e

for c in $(docker ps --format '{{.Names}}' | grep raft-node); do
  echo "Applying tc to $c"
  docker exec $c tc qdisc add dev lo root netem delay 100ms 50ms reorder 8% corrupt 5% duplicate 2% 5% loss 5%
done

echo "Network chaos applied to all Raft nodes"
