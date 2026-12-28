#!/bin/bash
# Prints the id of one of OpenChat's canisters on a network.
#
# Usage: ./scripts/canister-id.sh <network> <canister name>
#
# Locally the ids are the ones ICP CLI keeps for this checkout's `local` environment, where deploy-local.sh
# records them. They are good until the network stops, as the canisters go with it. The other networks' are in
# canister_ids.json, which dfx reads.

NETWORK=$1
NAME=$2
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ "$NETWORK" != "local" ]
then
  cd "$SCRIPT_DIR/.."
  exec dfx canister --network $NETWORK id $NAME
fi

IDS=$SCRIPT_DIR/../.icp/cache/mappings/local.ids.json
if [ ! -f "$IDS" ]
then
  echo "No local canisters: run ./scripts/deploy-local.sh" >&2
  exit 1
fi
ID=$(jq -r --arg name "$NAME" '.[$name] // empty' "$IDS")
if [ -z "$ID" ]
then
  echo "No local canister called $NAME" >&2
  exit 1
fi
echo $ID
