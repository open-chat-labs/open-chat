
# Non OC env variables
export NODE_OPTIONS="--max-old-space-size=8192"
export NODE_ENV=development

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"

set -a
source "$ENV_FILE"
set +a

# Ports of this checkout's replica and dev server, so several checkouts can each run their own
export OC_REPLICA_PORT=${OC_REPLICA_PORT:-8080}
export OC_DEV_PORT=${OC_DEV_PORT:-5001}

# OC specific env variables
export OC_CANISTER_URL_PATH=http://{canisterId}.localhost:$OC_REPLICA_PORT
export OC_BITCOIN_MAINNET_ENABLED=false
export OC_ACCOUNT_LINKING_CODES_ENABLED=true
export OC_BLOB_URL_PATTERN=http://{canisterId}.raw.localhost:$OC_REPLICA_PORT/{blobType}
export OC_BUILD_ENV=$NODE_ENV
export OC_WEBAUTHN_ORIGIN=localhost
export OC_DFX_NETWORK=local
# Internet Identity, as the local network has it: ICP CLI's (icp.yaml), or else a dfx replica's. The local
# "NFID" is Internet Identity too. Set OC_INTERNET_IDENTITY_CANISTER_ID to use another canister, which is taken
# to serve its own pages unless OC_INTERNET_IDENTITY_URL says where they are.
read -r LOCAL_II_CANISTER_ID LOCAL_II_URL <<< "$("$SCRIPT_DIR/../../scripts/local-internet-identity.sh" "$OC_REPLICA_PORT")"
if [ -n "$OC_INTERNET_IDENTITY_CANISTER_ID" ] && [ "$OC_INTERNET_IDENTITY_CANISTER_ID" != "$LOCAL_II_CANISTER_ID" ]
then
    LOCAL_II_URL=http://$OC_INTERNET_IDENTITY_CANISTER_ID.localhost:$OC_REPLICA_PORT
fi
export OC_INTERNET_IDENTITY_CANISTER_ID=${OC_INTERNET_IDENTITY_CANISTER_ID:-$LOCAL_II_CANISTER_ID}
export OC_INTERNET_IDENTITY_URL=${OC_INTERNET_IDENTITY_URL:-$LOCAL_II_URL}
export OC_NFID_URL=$OC_INTERNET_IDENTITY_URL
export OC_NODE_ENV=$NODE_ENV
export OC_PREVIEW_PROXY_URL=${OC_PREVIEW_PROXY_URL:-https://dy7sqxe9if6te.cloudfront.net}
export OC_TRANSLATE_PROXY_URL=${OC_TRANSLATE_PROXY_URL:-https://5rabdwftr36yvlgf5xmr34swb40nxsgs.lambda-url.eu-west-2.on.aws}
# The pricing service; set it empty to take prices from ICPSwap, with no price charts or coins
export OC_PRICE_SERVICE_URL=${OC_PRICE_SERVICE_URL-https://d2r0806cxz8193.cloudfront.net}
# The MiniApp service, which games in messages are played through (backend/mini_app_service/run-local.sh);
# set it empty to show only the cards stored in their chats
export OC_MINI_APP_SERVICE_URL=${OC_MINI_APP_SERVICE_URL-http://localhost:8095}
# For local development preview proxy, set OC_PREVIEW_PROXY_URL=http://localhost:5070
export OC_VAPID_PUBLIC_KEY=BOzPIB0gN10bFIjMs10jrxzWNlZrVnZmrpK2SLEDd3uAQi0YHQ_n8zx_2zGDLpE3VHvIjels4BFIqiFWmvvAGz4
export OC_VIDEO_BRIDGE_URL=http://localhost:5050
# Local nca_reporter service (automated NCA filing); empty hides the automated path
export OC_NCA_REPORTER_URL=${OC_NCA_REPORTER_URL:-http://localhost:8180}
export OC_WALLET_CONNECT_PROJECT_ID=b9aafebed2abfaf8341afd9428c947d5
export OC_WEBSITE_VERSION=
export OC_BASE_ORIGIN=http://localhost:$OC_DEV_PORT

# override klipy api key from local environment (app only)
export OC_KLIPY_APIKEY="$OC_APP_KLIPY_APIKEY"

# Run dev app
# Daily's call machine, served from our own origin, pinned (#10124)
node "$SCRIPT_DIR/fetch-daily-call-machine.mjs" || exit 1

# The e2e suite's full runs (frontend/e2e) serve a build of the app instead. A page then makes about
# 125 requests rather than 780, so many browsers at once leave the replica more of the CPU
if [ "$OC_E2E_BUNDLE" = "true" ]; then
    NODE_ENV=production npx vite build || exit 1
    exec npx vite preview --strictPort --port $OC_DEV_PORT
fi

npx vite --strictPort --port $OC_DEV_PORT
