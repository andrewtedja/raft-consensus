#!/bin/bash
# Usage: ./scripts/add-node.sh <contact_host:contact_port>
# Example: ./scripts/add-node.sh node1:5001

set -e

CONTACT=$1
BASE_PORT=5000   # port dasar, node1 = 5001

# Cari nomor node berikutnya
LAST_NODE=$(docker ps --format '{{.Names}}' | grep raft-node | awk -F'raft-node' '{print $2}' | sort -n | tail -1)
if [ -z "$LAST_NODE" ]; then
  NEXT_NODE=1
else
  NEXT_NODE=$((LAST_NODE + 1))
fi

PORT=$((BASE_PORT + NEXT_NODE))
HOSTNAME="node$NEXT_NODE"
CONTAINER_NAME="raft-node$NEXT_NODE"
IMAGE="raft-mylittlecuda-node1"
NETWORK="raft-mylittlecuda_raft-network"

docker run -d \
  --name $CONTAINER_NAME \
  --hostname $HOSTNAME \
  --network $NETWORK \
  -p $PORT:$PORT \
  -v $(pwd)/data:/app/data \
  --cap-add NET_ADMIN \
  $IMAGE \
  npm run server $PORT $CONTACT $HOSTNAME

echo "Node $NEXT_NODE started on port $PORT (contact: $CONTACT)"
docker logs $CONTAINER_NAME --tail=10
