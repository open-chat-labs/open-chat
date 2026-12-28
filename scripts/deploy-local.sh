#!/bin/bash

# Deploys everything needed to test OpenChat locally (OpenChat and OpenStorage) onto the local network, which
# comes with the NNS canisters and Internet Identity (icp.yaml)

IDENTITY=${1:-default} # One of ICP CLI's identities (`icp identity list`)
WASM_SRC=${2:-latest} # WASM_SRC is either empty, "build", "latest", "local", "prod" the commit Id or the release version

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR/..

for TOOL in icp jq
do
  if ! command -v $TOOL > /dev/null
  then
    echo "deploy-local.sh needs $TOOL installed"
    exit 1
  fi
done

# Port of this checkout's local network: the one ICP CLI runs as icp.yaml describes (`icp network start -d`),
# on 8080. The e2e tests start one of their own on another port.
REPLICA_PORT=${OC_REPLICA_PORT:-8080}
if ! curl -sf -o /dev/null http://127.0.0.1:$REPLICA_PORT/api/v2/status
then
  echo "No local network on port $REPLICA_PORT. Start it with: icp network start -d"
  exit 1
fi
export OC_REPLICA_PORT=$REPLICA_PORT

if ! PRINCIPAL=$(icp identity principal --identity $IDENTITY)
then
  echo "ICP CLI couldn't use an identity called $IDENTITY. If it has none (icp identity list), create it with:"
  echo "  icp identity new $IDENTITY --storage plaintext"
  exit 1
fi

NNS_ROOT_CANISTER_ID=r7inp-6aaaa-aaaaa-aaabq-cai
NNS_GOVERNANCE_CANISTER_ID=rrkah-fqaaa-aaaaa-aaaaq-cai
NNS_INTERNET_IDENTITY_CANISTER_ID=rdmx6-jaaaa-aaaaa-aaadq-cai
NNS_LEDGER_CANISTER_ID=ryjl3-tyaaa-aaaaa-aaaba-cai
NNS_CMC_CANISTER_ID=rkp4c-7iaaa-aaaaa-aaaca-cai
NNS_SNS_WASM_CANISTER_ID=qaa6y-5yaaa-aaaaa-aaafa-cai
NNS_INDEX_CANISTER_ID=qhbym-qaaaa-aaaaa-aaafq-cai
# The CHAT ledger's id on mainnet, which the test CHAT ledger has to have for the registry to list it
TEST_CHAT_LEDGER_CANISTER_ID=2ouva-viaaa-aaaaq-aaamq-cai

if ! ./scripts/local-call.sh anonymous $NNS_LEDGER_CANISTER_ID icrc1_symbol '()' --query >& /dev/null
then
  echo "The network on port $REPLICA_PORT has no NNS canisters. Start it as icp.yaml describes: icp network start -d"
  exit 1
fi

# The network's test ICP is the anonymous identity's. Top the identity up to 1,000,000 ICP when it has less
# than 1,000
ICP_NETWORK=(--network http://127.0.0.1:$REPLICA_PORT --root-key fetch)
ICP_BALANCE=$(icp token balance --quiet --identity $IDENTITY "${ICP_NETWORK[@]}" 2> /dev/null | cut -d' ' -f1 | cut -d. -f1)
if [ -z "$ICP_BALANCE" ] || [ "$ICP_BALANCE" -lt 1000 ]
then
  if ! icp token transfer 1000000 $PRINCIPAL --identity anonymous "${ICP_NETWORK[@]}" 2> >(grep -v "fetching the root key" >&2)
  then
    echo "Couldn't give $IDENTITY test ICP from the anonymous identity"
    exit 1
  fi
fi

echo "Building local_canister_creator"
cargo build --package local_canister_creator
echo "Building completed"

# The ids go where ICP CLI keeps this checkout's local canister ids, so `icp canister call user_index …`
# finds the canisters icp.yaml declares, and canister-id.sh all of them
echo "Creating canisters"
POCKET_IC_PORT=$(./scripts/local-pocket-ic-port.sh $REPLICA_PORT) || exit 1
cargo run --package local_canister_creator -- \
  --ic-url http://127.0.0.1:$REPLICA_PORT/ \
  --pocket-ic-url http://127.0.0.1:$POCKET_IC_PORT \
  --controller $IDENTITY \
  --cycles 1000000000000000 \
  --canister-ids-file .icp/cache/mappings/local.ids.json \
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
  --canister website \
  --canister test_chat_ledger=$TEST_CHAT_LEDGER_CANISTER_ID || exit 1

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
    true || exit 1

./scripts/local-call.sh $IDENTITY storage_index add_bucket_canister '(record { })' || exit 1

./scripts/deploy-test-chat-ledger.sh $IDENTITY || exit 1

# The first user's id isn't known until they sign up
echo "Once you've signed up, give your user test ICP and CHAT:"
echo "  ./scripts/get-test-tokens.sh <username> $IDENTITY"
