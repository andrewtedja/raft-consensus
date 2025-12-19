#!/bin/bash
# Disable network chaos (tc netem) di semua Raft node

set -e

for c in $(docker ps --format '{{.Names}}' | grep raft-node); do
  echo "Clearing tc rules on $c"
  docker exec $c tc qdisc del dev lo root || true
done

echo "Network chaos cleared from all Raft nodes"