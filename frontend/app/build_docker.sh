
# Non OC env variables
export NODE_OPTIONS="--max-old-space-size=8192"
export NODE_ENV=development

# Port of the local replica, 8080 unless set (see Dockerfile.oc)
export OC_REPLICA_PORT=${OC_REPLICA_PORT:-8080}

# OC specific env variables
export OC_ACCOUNT_LINKING_CODES_ENABLED=true
export OC_ALCHEMY_API_KEY=6pSBD1eOqwyGDI1xFfV-p
export OC_BITCOIN_MAINNET_ENABLED=false
export OC_BLOB_URL_PATTERN=http://{canisterId}.raw.localhost:$OC_REPLICA_PORT/{blobType}
export OC_BUILD_ENV=$NODE_ENV
export OC_CANISTER_URL_PATH=http://{canisterId}.localhost:$OC_REPLICA_PORT
export OC_DEV_PORT=5001
export OC_DFX_NETWORK=local
# Note: changed the port to 8081, we do expect there to be a reverse proxy
# for the local dfx setup, since from dfx v0.28.0-beta1 we get a CORS issue
# when querying the local deployment. Once that's fixed we'll revert to port
# 8080 again.
export OC_IC_URL=http://localhost:8081
# Internet Identity: where `dfx nns install` puts it, or on a port other than 8080, wherever the replica has it
# (rdmx6-jaaaa-aaaaa-aaadq-cai if it was started with --system-canisters; see the README's "Running on another port")
if [ -z "$OC_INTERNET_IDENTITY_CANISTER_ID" ] && [ "$OC_REPLICA_PORT" != "8080" ]; then
    OC_INTERNET_IDENTITY_CANISTER_ID=$("$(dirname "$0")/../../scripts/local-ii-canister-id.sh" "$OC_REPLICA_PORT")
fi
export OC_INTERNET_IDENTITY_CANISTER_ID=${OC_INTERNET_IDENTITY_CANISTER_ID:-qhbym-qaaaa-aaaaa-aaafq-cai}
# Its pages are the canister's own, unless OC_INTERNET_IDENTITY_URL says otherwise: on ICP CLI's network
# (icp.yaml) they are at http://id.ai.localhost:<port>
export OC_INTERNET_IDENTITY_URL=${OC_INTERNET_IDENTITY_URL:-http://$OC_INTERNET_IDENTITY_CANISTER_ID.localhost:$OC_REPLICA_PORT}
export OC_NFID_URL=$OC_INTERNET_IDENTITY_URL
export OC_NODE_ENV=$NODE_ENV
export OC_PREVIEW_PROXY_URL=https://dy7sqxe9if6te.cloudfront.net
export OC_TRANSLATE_PROXY_URL=https://5rabdwftr36yvlgf5xmr34swb40nxsgs.lambda-url.eu-west-2.on.aws
export OC_PRICE_SERVICE_URL=https://d2r0806cxz8193.cloudfront.net
export OC_MINI_APP_SERVICE_URL=http://localhost:8095
export OC_VAPID_PUBLIC_KEY=BD8RU5tDBbFTDFybDoWhFzlL5+mYptojI6qqqqiit68KSt17+vt33jcqLTHKhAXdSzu6pXntfT9e4LccBv+iV3A=
export OC_VIDEO_BRIDGE_URL=http://localhost:5050
export OC_WALLET_CONNECT_PROJECT_ID=b9aafebed2abfaf8341afd9428c947d5
export OC_WEBAUTHN_ORIGIN=localhost
export OC_WEBSITE_VERSION=200.20.2
export OC_ONESEC_FORWARDER_CANISTER="this-is-a-fake-canister-id"
export OC_ONESEC_MINTER_CANISTER="this-is-a-fake-canister-id"
export OC_MOBILE_LAYOUT=v1
export OC_BASE_ORIGIN=http://localhost:5001

npx rollup -c
