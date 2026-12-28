# End-to-end tests

The new UI tested end to end against a local network of its own (PRD #10550). Each test signs its users in with real passkeys, using Chrome's virtual WebAuthn authenticator, and drives them through the app the way a person would. It runs on both forms of the new UI, v3: desktop (`src/web`) and mobile (`src/native`, phones and the native apps):

| Project      | Tree         | Device                     |
| ------------ | ------------ | -------------------------- |
| `v3-desktop` | `src/web`    | a 1400×900 desktop browser |
| `v3-mobile`  | `src/native` | a Pixel 7: touch, no hover |

The same spec runs on both. Where the trees differ (a route, Enter versus the send button), the helper in `fixtures/` takes the tree into account so the spec doesn't have to.

## Running it

The suite has a local network of its own on port 8090, so yours on 8080 and its data are left alone. It is the network [ICP CLI](https://cli.internetcomputer.org) runs, which comes with the NNS, the SNS canisters and a current Internet Identity. The suite starts it itself, with ICP CLI's network launcher, on its own port and state directory. `icp network start` downloads that launcher the first time it is run, so run it once in this checkout (then `icp network stop`) if you never have. OpenChat is deployed onto the network from a checkout of its own, `../oc-e2e-replica` beside this one, at the commit of the wasms, as an ICP CLI identity of the suite's own, kept apart from yours in the snapshots directory. Before each run the suite restores the network from a snapshot in `../oc-e2e-snapshots`: OpenChat deployed, with a pool of 300 users already signed up, the first 110 of them lifetime Diamond members (one run of both trees leases about 65 of them and about 125 of the others; a test that asks for a Diamond member when none is left fails). A test signs in as pool users nobody else in the run has (`users.signedIn`), which takes about 3s against about 10s for a sign-up, and creates no user canister. The restore takes about 10s, plus about 20s for the first sign-in while the canisters load.

The snapshot is made from `frontend/e2e`:

```sh
npm install
npx playwright install chromium
npm run seed        # OpenChat and the user pool, about 20 minutes. Again when the canisters change
```

`seed` starts a fresh network and deploys the latest master wasms on it. Set `OC_E2E_WASMS=<commit>` for others, `OC_E2E_POOL_SIZE` for a different pool, and `OC_E2E_DIAMOND_COUNT` for a different number of Diamond members. A Diamond member is funded with test ICP from the suite's identity, which `deploy-local.sh` gives test ICP, and pays for lifetime Diamond in the app. When `backend/` has changed since the snapshot's wasms, the suite warns you to run `seed` again.

The deploy scripts run are those of the wasms' commit, so that they fit the wasms. To try a change to the scripts themselves before master has built wasms at it, name its commit in `OC_E2E_SCRIPTS`. Wasms from before the deploy scripts moved to ICP CLI can't be seeded, as their scripts can't deploy to the suite's network, and neither can a snapshot from then be restored: run `seed` again. The `base` snapshot and `ii-release-2026-02-28` in the snapshots directory are no longer used.

`seed` also makes `OC_E2E_MODERATOR_COUNT` (10) pool users platform moderators, and installs the sample bots from `../open-chat-bots` when that checkout is there. That repo is a dfx project, so they build with `dfx`, at the version its `rs/dfx.json` pins (`dfxvm install <version>`). Nothing else in the suite uses `dfx`.

The network's Internet Identity is a dev build. In place of a passkey it asks for a "seed index" in a browser prompt, each number being one identity, which the sign-in test answers (`fixtures/internetIdentity.ts`).

The suite takes the newest network launcher ICP CLI has downloaded, or the one `ICP_CLI_NETWORK_LAUNCHER_PATH` names. A snapshot is the state of the launcher's PocketIC, which a different version may not load: the suite warns when the launcher isn't the one the snapshot was made with. If the network doesn't start, its output is in `run/network/launcher.log` in the snapshots directory.

Then:

```sh
npm test                                  # both projects
npx playwright test dm --project v3-mobile # one spec, one tree
npm run report                            # the last run's report, with traces of failures
```

`npm test` builds the app (`npm run dev:native` with `OC_E2E=true` and `OC_E2E_BUNDLE=true`, which runs `vite build`, then `vite preview`) and serves it on port 5090, pointed at the suite's network. The build takes about a minute. It keeps its own Vite cache, so a dev server you already have running on 5001 is left alone. To point the suite at another server, set `OC_E2E_URL`. That server must have been started with `OC_E2E=true`, and it must be on this machine: the suite refuses any other host (`config/local.mjs`). Its tests sign their users up, since the pool belongs to the suite's network. So do they with `OC_E2E_REPLICA=dev`, which runs the suite against your own local network.

App store builds turn features off (`app/src/utils/features.ts`, epic #10363), and only a build made with `OC_APP_STORE=true` does. `OC_E2E_STORE=true npm test` builds one, on port 5096 with its own Vite cache, and runs only `specs/store.spec.ts`, in the `v3-store` project (v3 mobile, which is what the apps run). An ordinary run lists those tests, so `parity:ledger` can find them, but skips them.

While writing a spec, `OC_E2E_DEV=true npm test` serves the app from the Vite dev server instead, which picks up your edits without a rebuild. It costs more CPU per page: about 780 requests against about 125 from the build. A dev server already running on 5090 is reused. It read the canister ids when it started, and `npm run seed` deploys them afresh with different ids, so restart it after a seed.

The suite runs 3 workers, and `OC_E2E_WORKERS` sets the number. With more on a busy machine, the network's requests stall for long enough to fail a test. Only one run at a time can use the suite's network.

### On Windows

ICP CLI's network and the suite's scripts need Linux, so run them in WSL2, in a clone made inside it: a Windows checkout's CRLF line endings break the shell scripts. Give WSL about 12GB of memory (`memory=12GB` under `[wsl2]` in `%UserProfile%\.wslconfig`).

If tests time out now and then while a page loads, check WSL's network. The pages load fonts and prices from the internet, and WSL's default NAT can drop new connections, each of which then hangs for about two minutes. `networkingMode=mirrored` in the same file avoids it.

## Writing a spec

- **Act** through roles, names and placeholders (`getByRole("button", { name: "Join" })`), the way a screen reader sees the page. Don't use CSS classes or ids.
- **Check** what the other person sees: B's screen shows what A sent. For setup that isn't what the spec is about, and to read state back, use the user's own client through the `OC_E2E` hook (`window.__ocTest.client`, typed in `fixtures/window.d.ts`). `createPrivateGroup` is an example.
- **Make your own users and data.** Every test signs in the people it needs (`users.signedIn`), or uses the worker's `pair` (`fixtures/pair.ts`): two people a worker's tests share, for tests that can't disturb each other through them, each working on messages with its own unique text. Nothing depends on another test or on a fixed account. A test that is about signing up uses `users.add` with `signUp`. Public groups and communities need a Diamond member, and so does the pair's `a`, who owns the groups most specs make: a basic member may create only 5. `users.signedIn(label, { diamond: true })` signs in one of the pool's, which a plain `signedIn` never hands out. They're only on the suite's network. The local backend allows each user 10 communities, so a spec that creates them uses its own users.
- Put anything that differs between the trees in a helper in `fixtures/`, never in the spec. `fixtures/messages.ts` has the message menu, reactions, the composer and attachments.
- A test for one tree only is tagged `@desktop-only` or `@mobile-only` (`test("…", { tag: "@desktop-only" }, …)`), and the other project leaves it out.
- Wait with `expect(...)` and `expect.poll(...)`, never with `waitForTimeout`.

## Parity with the old UI

`frontend/e2e/parity` holds the switchover checks (#10550). They're run from `frontend/`:

- `npm run parity:reach` lists the client methods the old trees call that the new ones don't (#10554).
- `npm run parity:ledger` checks the capability ledger (`parity/ledger/<area>.mjs`): for each thing the old UI does, each new tree names a test that runs on it, a difference someone decided, or says it's `missing` (not built) or `untested`. It lists every row that isn't covered yet. A test that's renamed without its ledger rows fails it.

## The hook

With `OC_E2E=true`, `app/src/utils/openchatClient.ts` sets `window.__ocTest = { client }`. Only the dev server reads that flag. `rollup.config.mjs` sets it to `"false"` for every build, so the branch is removed, and CI fails a build that contains `__ocTest` (`frontend.yaml`).
