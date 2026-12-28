#!/bin/bash
# Runs the local network as `icp network start` does, but on a directory of its own whose state it keeps: the
# NNS, the SNS canisters and Internet Identity, on OC_REPLICA_PORT (8080 if not set). ICP CLI's own network
# starts empty every time, which doesn't suit an image built with OpenChat already deployed (Dockerfile.oc).
#
# Usage: ./scripts/local-network-with-state.sh <directory> [address to bind, 127.0.0.1 if not given]
#
# It stays in the foreground. Interrupt it (Ctrl-C, or SIGINT) and it writes its state and stops; started on
# the same directory again, it carries on from there. Once <directory>/status/status.json is there the
# network is up, and to deploy to it deploy-local.sh needs:
#   OC_POCKET_IC_PORT=$(jq -r .config_port <directory>/status/status.json)
#
# It runs ICP CLI's network launcher, which `icp network start` downloads the first time it's run: the one
# ICP_CLI_NETWORK_LAUNCHER_PATH names, or else the newest ICP CLI has.

DIR=$1
BIND=${2:-127.0.0.1}
PORT=${OC_REPLICA_PORT:-8080}

if [ -z "$DIR" ]
then
  echo "Usage: ./scripts/local-network-with-state.sh <directory> [address to bind]"
  exit 1
fi

LAUNCHER=$ICP_CLI_NETWORK_LAUNCHER_PATH
if [ -z "$LAUNCHER" ]
then
  if [ -n "$ICP_HOME" ]
  then
    ICP_DATA=$ICP_HOME
  elif [ "$(uname)" = "Darwin" ]
  then
    ICP_DATA="$HOME/Library/Application Support/org.dfinity.icp-cli"
  else
    ICP_DATA="${XDG_DATA_HOME:-$HOME/.local/share}/icp-cli"
  fi
  LAUNCHER=$(ls -d "$ICP_DATA"/pkg/network-launcher/*/icp-cli-network-launcher 2> /dev/null | sort -V | tail -n1)
fi
if [ ! -x "$LAUNCHER" ]
then
  echo "ICP CLI's network launcher isn't installed: \`icp network start -d\` downloads it (then \`icp network stop\`)"
  exit 1
fi

mkdir -p "$DIR/state"
rm -rf "$DIR/status"
mkdir -p "$DIR/status"
# Internet Identity's pages are a canister of their own, served at this address
echo "id.ai.localhost:uqzsh-gqaaa-aaaaq-qaada-cai" > "$DIR/status/custom-domains.txt"

exec "$LAUNCHER" \
  --gateway-port $PORT \
  --bind $BIND \
  --state-dir "$DIR/state" \
  --status-dir "$DIR/status" \
  --nns \
  --ii
