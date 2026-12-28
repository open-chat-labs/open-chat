#!/bin/bash
# Prints the port of the PocketIC server behind this checkout's local network on port $1 (8080 if not given),
# which ICP CLI started (`icp network start`). A network started some other way, as the e2e suite's is, names
# it in OC_POCKET_IC_PORT.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESCRIPTOR=$SCRIPT_DIR/../.icp/cache/networks/local/descriptor.json
PORT=${1:-8080}
if [ -n "$OC_POCKET_IC_PORT" ]
then
  echo $OC_POCKET_IC_PORT
  exit 0
fi

# ICP CLI's description of the network it started. It removes it when the network stops, but one left behind
# by a network that died is passed over
if [ -f "$DESCRIPTOR" ]
then
  GATEWAY_PORT=$(sed -n 's/.*"port": *\([0-9]*\).*/\1/p' "$DESCRIPTOR" | head -n1)
  POCKET_IC_PORT=$(sed -n 's/.*"pocketic-config-port": *\([0-9]*\).*/\1/p' "$DESCRIPTOR" | head -n1)
  if [ "$GATEWAY_PORT" = "$PORT" ] && [ -n "$POCKET_IC_PORT" ] \
    && curl -sf -o /dev/null http://127.0.0.1:$POCKET_IC_PORT/instances
  then
    echo $POCKET_IC_PORT
    exit 0
  fi
fi

echo "This checkout's ICP CLI network isn't running on port $PORT (icp network start -d)" >&2
exit 1
