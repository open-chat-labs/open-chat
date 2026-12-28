#!/bin/bash
# Prints Internet Identity's canister id and the URL of its pages on the local network on port $1 (8080 if not
# given), as "<canister id> <url>".
#
# On ICP CLI's network (icp.yaml) the canister has its mainnet id and its pages are a canister of their own,
# at id.ai.localhost. On a dfx replica, which is too old to run that Internet Identity, the canister serves
# its own pages, wherever local-ii-canister-id.sh finds it. With no network to ask, it prints ICP CLI's.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT=${1:-8080}

if ! curl -sf -o /dev/null http://127.0.0.1:$PORT/api/v2/status \
  || curl -sf -o /dev/null --resolve id.ai.localhost:$PORT:127.0.0.1 http://id.ai.localhost:$PORT/
then
  echo "rdmx6-jaaaa-aaaaa-aaadq-cai http://id.ai.localhost:$PORT"
else
  CANISTER_ID=$("$SCRIPT_DIR/local-ii-canister-id.sh" $PORT)
  echo "$CANISTER_ID http://$CANISTER_ID.localhost:$PORT"
fi
