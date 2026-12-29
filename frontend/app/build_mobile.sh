# Non OC env variables
export NODE_OPTIONS="--max-old-space-size=8192"
export NODE_ENV=development

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"

set -a
source "$ENV_FILE"
set +a

# I suppose we might have > web | desktop | android | ios < where desktop could be
# further divider mac/windows/linux etc.
# Defaults to android; the iOS dev flow runs this with OC_APP_TYPE=ios
# (see the dev:mobile:ios npm script).
export OC_APP_TYPE=${OC_APP_TYPE:-android}
export OC_MOBILE_LAYOUT=v2
export OC_ALCHEMY_API_KEY=6pSBD1eOqwyGDI1xFfV-p
export OC_BITCOIN_MAINNET_ENABLED=false
export OC_ACCOUNT_LINKING_CODES_ENABLED=false
# Port of the local replica, 8080 unless set
export OC_REPLICA_PORT=${OC_REPLICA_PORT:-8080}
export OC_ACHIEVEMENT_URL_PATH=http://{canisterId}.localhost:$OC_REPLICA_PORT
# Blobs go through the nginx media proxy on 8081: from a device, localhost is the device,
# and the proxy rewrites the Host header the PocketIC gateway insists on.
export OC_BLOB_URL_PATTERN=http://$(ipconfig getifaddr en0):8081/media-proxy/{canisterId}/{blobType}
export OC_BUILD_ENV=$NODE_ENV
export OC_WEBAUTHN_ORIGIN=localhost
# Overridable so the iOS dev flow can run alongside an Android/web dev server
# (see the dev:mobile:ios npm script, which uses 5002).
export OC_DEV_PORT=${OC_DEV_PORT:-5001}
# Note: changed the port to 8081, we do expect there to be a reverse proxy
# for the local dfx setup, since from dfx v0.28.0-beta1 we get a CORS issue
# when querying the local deployment. Once that's fixed we'll revert to port
# 8080 again.
export OC_IC_URL=http://$(ipconfig getifaddr en0):8081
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
export OC_PREVIEW_PROXY_URL=https://dy7sqxe9if6te.cloudfront.net
export OC_TRANSLATE_PROXY_URL=https://5rabdwftr36yvlgf5xmr34swb40nxsgs.lambda-url.eu-west-2.on.aws
export OC_PRICE_SERVICE_URL=https://d2r0806cxz8193.cloudfront.net
export OC_MINI_APP_SERVICE_URL=http://$(ipconfig getifaddr en0):8095
export OC_VAPID_PUBLIC_KEY=BD8RU5tDBbFTDFybDoWhFzlL5+mYptojI6qqqqiit68KSt17+vt33jcqLTHKhAXdSzu6pXntfT9e4LccBv+iV3A=
export OC_VIDEO_BRIDGE_URL=http://$(ipconfig getifaddr en0):5050
export OC_NCA_REPORTER_URL=${OC_NCA_REPORTER_URL:-http://localhost:8180}
export OC_WALLET_CONNECT_PROJECT_ID=b9aafebed2abfaf8341afd9428c947d5
export OC_WEBSITE_VERSION=
export OC_BASE_ORIGIN=http://localhost:$OC_DEV_PORT

# override klipy api key from local environment (app only)
export OC_KLIPY_APIKEY="$OC_APP_KLIPY_APIKEY"

# Run dev app
npx vite --strictPort --port $OC_DEV_PORT
