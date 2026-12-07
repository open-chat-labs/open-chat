#!/bin/bash

# Deploys everything needed to test OpenChat locally (OpenChat, OpenStorage and the NNS canisters)

IDENTITY=${1:-default}
WASM_SRC=${2:-latest} # WASM_SRC is either empty, "build", "latest", "local", "prod" the commit Id or the release version

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR/..

# Port of this checkout's replica, so several checkouts can each run one
REPLICA_PORT=${OC_REPLICA_PORT:-8080}
if ! curl -sf -o /dev/null http://127.0.0.1:$REPLICA_PORT/api/v2/status
then
  echo "No replica on port $REPLICA_PORT"
  exit 1
fi

NNS_ROOT_CANISTER_ID=r7inp-6aaaa-aaaaa-aaabq-cai
NNS_GOVERNANCE_CANISTER_ID=rrkah-fqaaa-aaaaa-aaaaq-cai
NNS_INTERNET_IDENTITY_CANISTER_ID=qhbym-qaaaa-aaaaa-aaafq-cai
NNS_LEDGER_CANISTER_ID=ryjl3-tyaaa-aaaaa-aaaba-cai
NNS_CMC_CANISTER_ID=rkp4c-7iaaa-aaaaa-aaaca-cai
NNS_SNS_WASM_CANISTER_ID=qaa6y-5yaaa-aaaaa-aaafa-cai
NNS_INDEX_CANISTER_ID=qhbym-qaaaa-aaaaa-aaafq-cai

# Create and install the NNS canisters, unless the replica already has them (eg. restored from a saved state,
# or started with --system-canisters)
if ! dfx canister info $NNS_LEDGER_CANISTER_ID >& /dev/null
then
  if [ "$REPLICA_PORT" != "8080" ]
  then
    echo "dfx nns install only installs on port 8080. On port $REPLICA_PORT, start the replica with the"
    echo "NNS canisters already in it instead:"
    echo "  dfx start --clean --background --system-canisters --host 127.0.0.1:$REPLICA_PORT"
    exit 1
  fi
  if ! dfx extension install nns --version 0.8.0 >& /dev/null
  then
    echo "Updating the DFX NNS extension to version 0.8.0"
    dfx extension uninstall nns
    dfx extension install nns --version 0.8.0 >& /dev/null
  fi

  TEST_ICP_ACCOUNT=$(dfx --identity $IDENTITY ledger account-id)
  dfx --identity $IDENTITY nns install --ledger-accounts $TEST_ICP_ACCOUNT
  # Stop the SNS aggregator so that it doesn't spam the logs
  dfx --identity anonymous canister stop sgymv-uiaaa-aaaaa-aaaia-cai &
fi

# A replica started with --system-canisters (see the README's "Running on another port") has Internet Identity
# at its mainnet id, the ICP index canister where `dfx nns install` puts Internet Identity, and all its test ICP
# with the anonymous identity
NNS_INTERNET_IDENTITY_CANISTER_ID=$(./scripts/local-ii-canister-id.sh $REPLICA_PORT)
SYSTEM_CANISTERS=false
if [ "$NNS_INTERNET_IDENTITY_CANISTER_ID" != "qhbym-qaaaa-aaaaa-aaafq-cai" ]
then
  SYSTEM_CANISTERS=true
  TEST_ICP_ACCOUNT=$(dfx --identity $IDENTITY ledger account-id)
  # Top the identity up to 1,000,000 ICP when it has less than 1,000
  ICP_BALANCE=$(dfx --identity $IDENTITY ledger balance | cut -d' ' -f1 | cut -d. -f1)
  if [ -z "$ICP_BALANCE" ] || [ "$ICP_BALANCE" -lt 1000 ]
  then
    dfx --identity anonymous ledger transfer --amount 1000000 --memo 0 $TEST_ICP_ACCOUNT || exit 1
  fi

  # Its CMC creates canisters on no subnet until governance names one: the system subnet, which dfx.json
  # puts OpenChat's canisters on
  if ! command -v jq > /dev/null
  then
    echo "deploy-local.sh needs jq on a replica started with --system-canisters (eg. brew install jq)"
    exit 1
  fi
  # dfx's PocketIC server runs one instance, 0, which local_canister_creator reads too
  POCKET_IC_URL=http://127.0.0.1:$(dfx info pocketic-config-port)
  if [ "$(curl -sf $POCKET_IC_URL/instances | jq -r '.[0]')" != "Available" ]
  then
    echo "PocketIC's instance 0 isn't running at $POCKET_IC_URL"
    exit 1
  fi
  SYSTEM_SUBNET=$(curl -sf $POCKET_IC_URL/instances/0/read/topology \
    | jq -r '.subnet_configs | to_entries[] | select(.value.subnet_kind == "System") | .key' | head -n1)
  if [ -z "$SYSTEM_SUBNET" ]
  then
    echo "Couldn't find the replica's system subnet in PocketIC's topology at $POCKET_IC_URL"
    exit 1
  fi
  dfx canister call $NNS_CMC_CANISTER_ID set_authorized_subnetwork_list \
    "(record { who = null; subnets = vec { principal \"$SYSTEM_SUBNET\" } })" \
    --impersonate $NNS_GOVERNANCE_CANISTER_ID > /dev/null || exit 1
  # It has no SNS aggregator, which the NNS install's path stops above
  echo "Internet Identity is $NNS_INTERNET_IDENTITY_CANISTER_ID"
fi

echo "Building local_canister_creator"
cargo build --package local_canister_creator
echo "Building completed"

echo "Creating canisters"
cargo run --package local_canister_creator -- \
  --ic-url http://127.0.0.1:$REPLICA_PORT/ \
  --pocket-ic-url http://127.0.0.1:$(dfx info pocketic-config-port) \
  --controller $IDENTITY \
  --cycles 1000000000000000 \
  --canister-ids-json-dir .dfx/local \
  --canister openchat_installer \
  --canister user_index \
  --canister group_index \
  --canister notifications_index \
  --canister local_user_index \
  --canister identity \
  --canister online_users \
  --canister proposals_bot \
  --canister storage_index \
  --canister cycles_dispenser \
  --canister daily_puzzle \
  --canister registry \
  --canister neuron_controller \
  --canister escrow \
  --canister translations \
  --canister event_relay \
  --canister event_store \
  --canister sign_in_with_email \
  --canister sign_in_with_ethereum \
  --canister sign_in_with_solana \
  --canister website || exit 1

echo "Canisters created"

# Install the OpenChat canisters
./scripts/deploy.sh local \
    http://127.0.0.1:$REPLICA_PORT/ \
    $IDENTITY \
    $WASM_SRC \
    $NNS_ROOT_CANISTER_ID \
    $NNS_GOVERNANCE_CANISTER_ID \
    $NNS_INTERNET_IDENTITY_CANISTER_ID \
    $NNS_LEDGER_CANISTER_ID \
    $NNS_CMC_CANISTER_ID \
    $NNS_SNS_WASM_CANISTER_ID \
    $NNS_INDEX_CANISTER_ID \
    true \

dfx --identity $IDENTITY canister call storage_index add_bucket_canister '(record { })'

./scripts/deploy-test-chat-ledger.sh $IDENTITY
if [ "$SYSTEM_CANISTERS" = true ]
then
  # Here x3gbg-… below is the storage bucket: the CMC creates it on the system subnet, after the 21 canisters
  # created above. A new user's wallet belongs to the principal they sign in with, which isn't known yet
  echo "Once you've signed up, give your user test ICP and CHAT with the principal you signed in with:"
  echo "  ./scripts/get-test-icp.sh <principal> $IDENTITY && ./scripts/get-test-chat-tokens.sh <principal> $IDENTITY"
else
  # The first user canister gets the next id on the app subnet after the 21 canisters created above
  ./scripts/get-test-icp.sh "x3gbg-37777-77774-qaakq-cai" $IDENTITY
  ./scripts/get-test-chat-tokens.sh "x3gbg-37777-77774-qaakq-cai" $IDENTITY
fi
