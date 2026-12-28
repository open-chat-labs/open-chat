#!/bin/bash

# Pass in the name of one of ICP CLI's identities
# eg './upgrade-canister-local.sh openchat user_index 1.0.0'

IDENTITY=$1
CANISTER_NAME=$2
VERSION=$3
WASM_SRC=$4 # WASM_SRC is either empty, "build", "latest", "local", "prod" the commit Id or the release version

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR

./upgrade-canister.sh local http://127.0.0.1:${OC_REPLICA_PORT:-8080}/ $IDENTITY $CANISTER_NAME $VERSION $WASM_SRC
