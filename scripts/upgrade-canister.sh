#!/bin/bash

# Pass in network name, IC url, identity name, canister name, and version
# eg './upgrade-canister.sh local http://127.0.0.1:8080/ openchat user_index 1.0.0'
# (locally, upgrade-canister-local.sh passes the replica on OC_REPLICA_PORT, 8080 if not set)

NETWORK=$1
IC_URL=$2
IDENTITY=$3
CANISTER_NAME=$4
VERSION=$5
WASM_SRC=$6 # WASM_SRC is either empty, "build", "latest", "local", "prod" the commit Id or the release version

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR/..

if [[ -z "$WASM_SRC" || $WASM_SRC = "build" ]]
then
    ./scripts/generate-wasm.sh $CANISTER_NAME || exit 1
elif [ $WASM_SRC != "local" ]
then
    ./scripts/download-canister-wasm.sh $CANISTER_NAME $WASM_SRC || exit 1
fi

# Locally the identity is one of ICP CLI's, as the network is ICP CLI's. The release scripts still pass dfx's
IDENTITY_STORE=dfx
if [ "$NETWORK" = "local" ]
then
  IDENTITY_STORE=icp-cli
fi

OPENCHAT_INSTALLER_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK openchat_installer)
USER_INDEX_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK user_index)
GROUP_INDEX_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK group_index)
NOTIFICATIONS_INDEX_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK notifications_index)
IDENTITY_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK identity)
ONLINE_USERS_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK online_users)
PROPOSALS_BOT_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK proposals_bot)
STORAGE_INDEX_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK storage_index)
CYCLES_DISPENSER_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK cycles_dispenser)
# Not yet created on every network, and only needed when upgrading daily_puzzle itself
DAILY_PUZZLE_ARG=()
DAILY_PUZZLE_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK daily_puzzle 2>/dev/null)
[ -n "$DAILY_PUZZLE_CANISTER_ID" ] && DAILY_PUZZLE_ARG=(--daily-puzzle "$DAILY_PUZZLE_CANISTER_ID")
REGISTRY_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK registry)
NEURON_CONTROLLER_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK neuron_controller)
ESCROW_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK escrow)
TRANSLATIONS_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK translations)
EVENT_RELAY_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK event_relay)
EVENT_STORE_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK event_store)
SIGN_IN_WITH_EMAIL_CANISTER_ID=$(./scripts/canister-id.sh $NETWORK sign_in_with_email)

cargo run \
  --manifest-path backend/tools/canister_upgrader/Cargo.toml -- \
  --url $IC_URL \
  --controller $IDENTITY \
  --identity-store $IDENTITY_STORE \
  --openchat-installer $OPENCHAT_INSTALLER_CANISTER_ID \
  --user-index $USER_INDEX_CANISTER_ID \
  --group-index $GROUP_INDEX_CANISTER_ID \
  --notifications-index $NOTIFICATIONS_INDEX_CANISTER_ID \
  --identity $IDENTITY_CANISTER_ID \
  --online-users $ONLINE_USERS_CANISTER_ID \
  --proposals-bot $PROPOSALS_BOT_CANISTER_ID \
  --storage-index $STORAGE_INDEX_CANISTER_ID \
  --cycles-dispenser $CYCLES_DISPENSER_CANISTER_ID \
  "${DAILY_PUZZLE_ARG[@]}" \
  --registry $REGISTRY_CANISTER_ID \
  --neuron-controller $NEURON_CONTROLLER_CANISTER_ID \
  --escrow $ESCROW_CANISTER_ID \
  --translations $TRANSLATIONS_CANISTER_ID \
  --event-relay $EVENT_RELAY_CANISTER_ID \
  --event-store $EVENT_STORE_CANISTER_ID \
  --sign-in-with-email $SIGN_IN_WITH_EMAIL_CANISTER_ID \
  --canister-to-upgrade $CANISTER_NAME \
  --version $VERSION \
