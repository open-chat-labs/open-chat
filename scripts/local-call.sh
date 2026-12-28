#!/bin/bash
# Calls a canister on the local network as one of ICP CLI's identities.
#
# Usage: ./scripts/local-call.sh <identity> <canister> <method> '<candid args>' [--query]
#
# <canister> is the name of one of OpenChat's canisters (eg. user_index) or any canister's id. The network
# is the one on OC_REPLICA_PORT, 8080 if not set, so this also reaches one ICP CLI didn't start, which
# `icp canister call user_index …` can't.

IDENTITY=$1
CANISTER=$2
shift 2

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Canister ids have hyphens, and names don't
if [[ "$CANISTER" != *-* ]]
then
  CANISTER=$("$SCRIPT_DIR/canister-id.sh" local $CANISTER) || exit 1
fi

# ICP CLI warns, each time, that it takes the local network's key on trust, and that OpenChat's canisters
# don't publish their interfaces
icp canister call $CANISTER "$@" \
  --identity $IDENTITY \
  --network http://127.0.0.1:${OC_REPLICA_PORT:-8080} \
  --root-key fetch \
  2> >(grep -v -e "fetching the root key" -e "no Candid interface is available" >&2)
