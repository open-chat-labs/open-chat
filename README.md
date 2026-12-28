# OpenChat

https://oc.app

OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain.

## Prerequisites

#### ICP CLI

To install, run `npm install -g @icp-sdk/icp-cli` or `brew install icp-cli`. It runs the local network and the local scripts use it. It needs an identity for them to deploy as, called `default` unless you name another: `icp identity new default --storage plaintext` if `icp identity list` has none. The scripts also use `jq`.

#### DFX 0.31.0-beta.1

Only the scripts that release to mainnet and the test networks still use `dfx`. To install, run `DFX_VERSION=0.31.0-beta.1 sh -ci "$(curl -fsSL https://sdk.dfinity.org/install.sh)"`

#### Rust

To install, run `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`

#### NPM

Download from https://nodejs.org/en/download

## Testing locally

The local network is run by [ICP CLI](https://cli.internetcomputer.org), as `icp.yaml` describes it: on port 8080, with the NNS, the SNS canisters and a current Internet Identity already installed, and OpenChat's canisters on an application subnet as on mainnet.

Start it using `icp network start -d` (and stop it using `icp network stop`). It doesn't keep its canisters once stopped: after starting it again, install OpenChat's canisters again.

To install OpenChat's canisters run `./scripts/deploy-local.sh`. It deploys as the ICP CLI identity `default`, or the one you name (`./scripts/deploy-local.sh <identity>`), which becomes OpenChat's governance principal locally.

To run the website run `npm --prefix frontend run dev`. This process doesn't exit but watches changes to the website and rebuilds it using `vite` for fast development iteration.

Open the website at `http://localhost:5001/`.

To upgrade a canister run `./scripts/upgrade-canister-local.sh <IDENTITY_NAME> <CANISTER_NAME> <VERSION>` (eg. `./scripts/upgrade-canister-local.sh default group 1.0.0`)

Sign in with Internet Identity opens `http://id.ai.localhost:8080`. It has no real passkeys there: it asks for a "seed index" in a browser prompt, and each number is one identity.

Once you've signed up, run `./scripts/get-test-tokens.sh <username>` to give your user test ICP and CHAT.

To call a canister, name it: `icp canister call user_index public_key '(record { })' --query`. `icp.yaml` declares the canisters `deploy-local.sh` creates, and the script records their ids where ICP CLI keeps them (`./scripts/canister-id.sh local <name>` prints one).

To start again with a fresh install, run `icp network stop`, then start from the top of these instructions again.

To run more than one checkout at once, give each its own ports: run each network on its own port as in "Running on another port" below, and set `OC_DEV_PORT` (default 5001) for each website.

### Running on another port

ICP CLI's network runs on the port in `icp.yaml`, 8080. To use another, eg. when something else holds 8080 or for a second checkout, change `gateway.port` there (without committing it) and export the port in each shell you use:

```bash
export OC_REPLICA_PORT=8090
icp network start -d
./scripts/deploy-local.sh
npm --prefix frontend run dev
```

- `icp canister call user_index …` follows `icp.yaml`. The scripts follow `OC_REPLICA_PORT`: `./scripts/local-call.sh <identity> <canister> <method> '<args>'` calls a canister on that port.
- Internet Identity is at `http://id.ai.localhost:<port>`, which the website's builds work out from the port (`scripts/local-internet-identity.sh`). To point the website at another one, set `OC_INTERNET_IDENTITY_CANISTER_ID`, and `OC_INTERNET_IDENTITY_URL` too unless that canister serves its own pages.
- `deploy-local.sh` can't fund your user, as the first user's id isn't known until they sign up. Once you have, run `./scripts/get-test-tokens.sh <username>`: it looks up your user id, the account the website's wallet reads, in the `user_index`, and sends it test ICP and CHAT.
- `deploy-local.sh`, `upgrade-canister-local.sh`, the website's dev, mobile and Docker builds, the MiniApp service and the Android dev build (as an env var or gradle property) all read `OC_REPLICA_PORT`. The Docker images take it as a build arg.
- The mobile dev build (`npm run dev:mobile`) reaches the network through your nginx proxy on 8081, which isn't in this repo. Point that proxy's upstream at the new port too.
- The e2e suite's own network (`frontend/e2e`), which it starts itself from ICP CLI's network launcher, runs on 8090 by default; set `OC_E2E_REPLICA_PORT` to move it if yours is there.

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
