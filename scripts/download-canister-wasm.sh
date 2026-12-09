#!/bin/bash

SCRIPT=$(readlink -f "$0")
SCRIPT_DIR=$(dirname "$SCRIPT")
cd $SCRIPT_DIR/..

CANISTER_NAME=$1
WASM_SRC=$2 # WASM_SRC is either empty, "latest", "prod" the commit Id or the release version
OUTPUT_NAME=${3:-$CANISTER_NAME} # Optionally save the wasm under a different name (eg. "multi_user_prod")

if [[ -z $WASM_SRC ]] || [[ $WASM_SRC == "latest" ]]
then
  COMMIT_ID=$(curl -s https://openchat-canister-wasms.s3.amazonaws.com/latest)
elif [[ $WASM_SRC == "prod" ]] || [[ $WASM_SRC =~ ^v[0-9]+\.[0-9]+\.[0-9]+ ]]
then
  if [[ $WASM_SRC == "prod" ]]
  then
    CANISTER_TAG_ID=$(git tag -l --sort=-version:refname "*-$CANISTER_NAME" | head -n 1)
  else
    CANISTER_TAG_ID=$(./scripts/get-canister-version.sh $CANISTER_NAME $WASM_SRC)
  fi

  if [[ -z $CANISTER_TAG_ID ]]
  then
    # If the canister has not been released yet then download the latest version
    COMMIT_ID=$(curl -s https://openchat-canister-wasms.s3.amazonaws.com/latest)
  else
    COMMIT_ID=$(git rev-list $CANISTER_TAG_ID -1)
  fi
else
  COMMIT_ID=$WASM_SRC
fi

echo "Downloading $CANISTER_NAME wasm at commit $COMMIT_ID"

mkdir -p wasms
cd wasms

if ! ../scripts/cached-download.sh https://openchat-canister-wasms.s3.amazonaws.com/$COMMIT_ID/$CANISTER_NAME.wasm.gz $OUTPUT_NAME.wasm.gz
then
    # The wasms of old commits are removed from the bucket in time, so a canister which hasn't been
    # released for a long while has no wasm left at its release tag. Use the latest version instead.
    if [[ -n $CANISTER_TAG_ID ]]
    then
        echo "No $CANISTER_NAME wasm at $CANISTER_TAG_ID, downloading the latest version instead"
        COMMIT_ID=$(curl -s https://openchat-canister-wasms.s3.amazonaws.com/latest)
        ../scripts/cached-download.sh https://openchat-canister-wasms.s3.amazonaws.com/$COMMIT_ID/$CANISTER_NAME.wasm.gz $OUTPUT_NAME.wasm.gz && echo "Downloaded $CANISTER_NAME wasm at commit $COMMIT_ID" && exit 0
    fi

    echo "Failed to download wasm: ${CANISTER_NAME}"
    exit 1
fi

echo "Downloaded $CANISTER_NAME wasm"
