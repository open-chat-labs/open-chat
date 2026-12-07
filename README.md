# OpenChat

https://oc.app

OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain.

## Prerequisites

#### DFX 0.31.0-beta.1

To install, run `DFX_VERSION=0.31.0-beta.1 sh -ci "$(curl -fsSL https://sdk.dfinity.org/install.sh)"`

#### Rust

To install, run `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`

#### NPM

Download from https://nodejs.org/en/download

## Testing locally

Start DFX using `dfx start --clean`

To install all the necessary canisters (OpenChat and NNS) run `./scripts/deploy-local.sh`

To run the website run `npm --prefix frontend run dev`. This process doesn't exit but watches changes to the website and rebuilds it using `vite` for fast development iteration.

Open the website at `http://localhost:5001/`.

To upgrade a canister run `./scripts/upgrade-canister-local.sh <DFX_IDENTITY_NAME> <CANISTER_NAME> <VERSION>` (eg. `./scripts/upgrade-canister-local.sh default group 1.0.0`)

To start again with a fresh install, stop DFX, then run `rm -rf .dfx`, then start from the top of these instructions again.

To run more than one checkout at once, give each its own ports: run each replica on its own port as in "Running on another port" below, and set `OC_DEV_PORT` (default 5001) for each website.

### Running on another port

The local replica runs on 8080 unless you set `OC_REPLICA_PORT`. To use another port, eg. when something else holds 8080, leave `dfx.json` as it is and export the port in each shell you use:

```bash
export OC_REPLICA_PORT=8090
dfx start --clean --background --system-canisters --host 127.0.0.1:$OC_REPLICA_PORT
./scripts/deploy-local.sh
npm --prefix frontend run dev
```

- `dfx` itself follows the running replica: `dfx deploy`, `dfx canister call` and `dfx info webserver-port` use the port it was started on, not the `bind` in `dfx.json`.
- `dfx nns install` only installs on 8080, so on another port `--system-canisters` starts the replica with the NNS canisters already in it. `deploy-local.sh` sees that: it gives the identity test ICP from the anonymous identity, which holds it there, and lets the CMC create canisters on the system subnet.
- That replica has Internet Identity at `rdmx6-jaaaa-aaaaa-aaadq-cai`. `deploy-local.sh` and the website's builds ask the replica for it (`scripts/local-ii-canister-id.sh`); set `OC_INTERNET_IDENTITY_CANISTER_ID` to override it.
- `deploy-local.sh` can't fund your user there, as the first user's id isn't known until they sign up. Once you have, run `./scripts/get-test-tokens.sh <username>`: it looks up your user id, the account the website's wallet reads, in the `user_index`, and sends it test ICP and CHAT.
- `deploy-local.sh`, `upgrade-canister-local.sh`, the website's dev, mobile and Docker builds, the MiniApp service and the Android dev build (as an env var or gradle property) all read `OC_REPLICA_PORT`. The Docker images take it as a build arg.
- The mobile dev build (`npm run dev:mobile`) reaches the replica through your nginx proxy on 8081, which isn't in this repo. Point that proxy's upstream at the new port too.
- The e2e suite's own replica (`frontend/e2e`) runs on 8090 by default; set `OC_E2E_REPLICA_PORT` to move it if yours is there.

## Deterministic builds

We need builds to be deterministic so that code running inside a canister can be verified by comparing the
wasm hash locally with the wasm hash exposed by the IC.

You can build the OpenChat canister wasms by running `./scripts/docker-build-all-wasms.sh`

## Bots 🤖

**OpenChat** provides an ext3ensive platform to build *bots*! Bots can interact with the OpenChat DMs, groups and communities/channels, and can be a powerfull tool to supercharge your conversations, improve moderation, and provide fun ways of interaction.

If you would like to learn more, please have a look at our [Bots SDK](https://github.com/open-chat-labs/open-chat-bots)!

## License

Copyright 2024 OpenChat Labs LTD

Licensed under the AGPLv3: https://www.gnu.org/licenses/agpl-3.0.html

---

*Our tests run fast and cheap via [RunsOn](https://runs-on.com)*
