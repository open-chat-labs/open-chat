#!/bin/bash
# Prints the id of Internet Identity on the local replica on port $1 (8080 if not given).
#
# `dfx nns install` puts Internet Identity at qhbym-qaaaa-aaaaa-aaafq-cai. A replica started with
# --system-canisters (the only way to have the NNS on a port other than 8080) has it at its mainnet id,
# rdmx6-jaaaa-aaaaa-aaadq-cai, and the ICP index canister at qhbym-…. If the replica can't be asked,
# it prints qhbym-…, as before.

PORT=${1:-8080}
QHBYM=qhbym-qaaaa-aaaaa-aaafq-cai

if dfx canister --network http://127.0.0.1:$PORT metadata $QHBYM candid:service 2> /dev/null | grep -q "ledger_id"
then
  echo rdmx6-jaaaa-aaaaa-aaadq-cai
else
  echo $QHBYM
fi
