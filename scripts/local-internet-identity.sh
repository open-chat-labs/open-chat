#!/bin/bash
# Prints Internet Identity's canister id and the URL of its pages on the local network on port $1 (8080 if not
# given), as "<canister id> <url>".
#
# ICP CLI's network (icp.yaml) has the canister at its mainnet id, and its pages are a canister of their own,
# at id.ai.localhost. Nothing is asked of the network, as the website is also built before it is up.

PORT=${1:-8080}

echo "rdmx6-jaaaa-aaaaa-aaadq-cai http://id.ai.localhost:$PORT"
