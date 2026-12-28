IDENTITY=${1:-default} # One of ICP CLI's identities

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

export NOTIFICATIONS_INDEX_CANISTER_ID=$("$SCRIPT_DIR/canister-id.sh" local notifications_index) || exit 1
export NOTIFICATIONS_CANISTER_ID=$("$SCRIPT_DIR/canister-id.sh" local local_user_index) || exit 1
export IC_URL="http://127.0.0.1:${OC_REPLICA_PORT:-8080}"
export IC_IDENTITY_PEM=$(icp identity export $IDENTITY) || exit 1
export VAPID_PRIVATE_PEM="-----BEGIN EC PRIVATE KEY-----
MHcCAQEEIJdV6F+ZBM6sf74RwIrx8SmT7EjRhRfdYPpLN/6Az99EoAoGCCqGSM49
AwEHoUQDQgAE7M8gHSA3XRsUiMyzXSOvHNY2VmtWdmaukrZIsQN3e4BCLRgdD+fz
PH/bMYMukTdUe8iN6WzgEUiqIVaa+8AbPg==
-----END EC PRIVATE KEY-----"
export IS_PRODUCTION="false"

# Only set if .env doesn't exist (fallback for missing .env)
if [ ! -f ".env" ]; then
    export GCLOUD_SA_JSON_PATH=""
fi

cargo run -p notification_pusher_cli
