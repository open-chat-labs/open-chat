# Same heap as the other release builds: rollup runs out of the default
# heap on the 7 GB macOS runner.
export NODE_OPTIONS="--max-old-space-size=8192"
export NODE_ENV=production

# pull in the .env file first
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"

set -a
source "$ENV_FILE"
set +a

export OC_APP_TYPE=ios
export OC_MOBILE_LAYOUT=v2
export OC_BLOB_URL_PATTERN=https://{canisterId}.raw.icp0.io/{blobType}
export OC_NODE_ENV=$NODE_ENV
export OC_BUILD_ENV=$NODE_ENV
export OC_WEBAUTHN_ORIGIN=oc.app

export OC_BITCOIN_MAINNET_ENABLED=true
export OC_IC_URL=https://icp-api.io
export OC_DFX_NETWORK=ic
export OC_ACCOUNT_LINKING_CODES_ENABLED=false
export OC_ALCHEMY_API_KEY=6pSBD1eOqwyGDI1xFfV-p

export OC_INTERNET_IDENTITY_CANISTER_ID=rdmx6-jaaaa-aaaaa-aaadq-cai
export OC_INTERNET_IDENTITY_URL=https://identity.internetcomputer.org
export OC_NFID_URL=https://nfid.one/authenticate/?applicationName=OpenChat
export OC_PREVIEW_PROXY_URL=https://dy7sqxe9if6te.cloudfront.net
export OC_VAPID_PUBLIC_KEY=BD8RU5tDBbFTDFybDoWhFzlL5+mYptojI6qqqqiit68KSt17+vt33jcqLTHKhAXdSzu6pXntfT9e4LccBv+iV3A=
export OC_VIDEO_BRIDGE_URL=https://d7ufu5rwdb6eb.cloudfront.net
export OC_DISCORD_BRIDGE_LINK_URL=https://d2l0wgzap76484.cloudfront.net/link?code={code}
export OC_TELEGRAM_BRIDGE_LINK_URL=https://t.me/OpenChat_Bot?start={code}
export OC_TWITCH_BRIDGE_LINK_URL=https://d3k84enwyokagr.cloudfront.net/link?code={code}
export OC_BRIDGE_AVATARS_URL=https://d31v79nf0k3ss4.cloudfront.net
export OC_PRICE_SERVICE_URL=https://d2r0806cxz8193.cloudfront.net
# Not deployed yet, so games in messages show only the cards stored in their chats
export OC_MINI_APP_SERVICE_URL=
export OC_WALLET_CONNECT_PROJECT_ID=adf8b4a7c5514a8229981aabdee2e246

# override klipy api key from local environment (app only)
export OC_KLIPY_APIKEY="$OC_APP_KLIPY_APIKEY"

export OC_II_DERIVATION_ORIGIN=https://6hsbt-vqaaa-aaaaf-aaafq-cai.ic0.app
# export OC_CUSTOM_DOMAINS=oc.app,webtest.oc.app
export OC_CANISTER_URL_PATH=https://{canisterId}.raw.icp0.io
export OC_WEBSITE_VERSION="${OC_WEBSITE_VERSION:-2.0.0-mobile-rc32}"

# Use environment variables if provided (e.g. from CI secrets or .env), otherwise fall back to dummy values
export OC_ROLLBAR_ACCESS_TOKEN="${OC_ROLLBAR_ACCESS_TOKEN:-this-is-a-fake-token}"
export OC_USERGEEK_APIKEY="${OC_USERGEEK_APIKEY:-this-is-a-fake-apikey}"
export OC_METERED_APIKEY="${OC_METERED_APIKEY:-this-is-a-fake-apikey}"
export OC_ONESEC_FORWARDER_CANISTER="${OC_ONESEC_FORWARDER_CANISTER:-this-is-a-fake-canister-id}"
export OC_ONESEC_MINTER_CANISTER="${OC_ONESEC_MINTER_CANISTER:-this-is-a-fake-canister-id}"
export OC_BASE_ORIGIN=https://oc.app

# iOS has only the store channel: patch releases over the air, minor and major
# through App Store review (tauri-plugin-oc/OTA_UPDATES.md). Set here rather than
# in the release workflow so every release build of the shell gets them.
export OC_APP_STORE=true
export OC_OTA_UPDATES=patch

# A v3 mobile build (OC_NATIVE_LAYOUT=v4, a layout=v3-mobile dispatch of
# ios_release.yaml) takes no web code over the air. The OTA zips are cut from
# the website build (build_prod.sh), which has no v3 mobile in it, and they set
# OC_MOBILE_LAYOUT=v2 (rollup-plugin-android-bundle.mjs), so the app would
# restart into the old mobile UI. Remove this at the cutover (#10383), once the
# website build ships v3 mobile.
if [ "${OC_NATIVE_LAYOUT:-}" = "v4" ]; then
    export OC_OTA_UPDATES=none
fi

echo "DEBUG: OC_APP_STORE is set to: '$OC_APP_STORE'"

npx rollup -c

cp -r ./public/* ./build
