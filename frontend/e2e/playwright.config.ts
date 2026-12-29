import { defineConfig, devices } from "@playwright/test";
import { localUrl } from "./config/local.mjs";
import { canisterIdsPath, ownReplica, replicaPort } from "./replica/replica.mjs";

// The new UI against a local replica (PRD #10550). By default the suite builds the app (the native
// build, which has both new trees) and serves it on its own port and caches, so a developer's running
// server is left alone. OC_E2E_DEV=true serves it from the Vite dev server instead, which picks up
// edits without a rebuild, for writing a spec. OC_E2E_URL points it at a server that's already
// running; it must have been started with OC_E2E=true.
//
// The app talks to the suite's own replica, restored from a snapshot before each run
// (replica/replica.mjs). OC_E2E_REPLICA=dev uses the developer's replica instead.
// OC_E2E_STORE=true builds the app as an app store build (OC_APP_STORE=true, utils/features.ts) on
// its own port, and runs only the store rules (v3-store). The rest of the time v3-store's tests
// are listed (for parity:ledger) but skip themselves
const storeBuild = process.env.OC_E2E_STORE === "true";
const port = Number(process.env.OC_E2E_PORT ?? (storeBuild ? 5096 : 5090));
const baseURL = localUrl(process.env.OC_E2E_URL ?? `http://localhost:${port}`);
const devServer = process.env.OC_E2E_DEV === "true";
const restoresReplica = ownReplica ? ["replica"] : [];

export default defineConfig({
    testDir: "./specs",
    // a test that falls back to sign-ups (OC_E2E_REPLICA=dev) creates a user canister for each person
    timeout: 180_000,
    expect: { timeout: 30_000 },
    fullyParallel: true,
    // Every sign-up installs a user canister, which slows the local replica's other requests. Past a
    // few at once on a busy machine, they stall long enough to fail sign-up. OC_E2E_WORKERS overrides.
    workers: Number(process.env.OC_E2E_WORKERS ?? 3),
    retries: 0,
    reporter: [["list"], ["html", { open: "never", outputFolder: "report" }]],
    outputDir: "results",
    use: {
        baseURL,
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        // a microphone that plays a tone, for recording a voice message
        launchOptions: {
            args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
        },
    },
    projects: [
        ...(ownReplica
            ? [{ name: "replica", testDir: "./replica", testMatch: /restore\.setup\.ts/ }]
            : []),
        ...(storeBuild
            ? []
            : [
                  // src/web: a desktop viewport. A test for one tree only is tagged @desktop-only or
                  // @mobile-only, so that `playwright test --list` (parity:ledger) shows where each
                  // test runs
                  {
                      name: "v3-desktop",
                      use: {
                          browserName: "chromium" as const,
                          viewport: { width: 1400, height: 900 },
                      },
                      grepInvert: /@mobile-only/,
                      testIgnore: /store\.spec\.ts/,
                      dependencies: restoresReplica,
                  },
                  // src/native in a phone's browser: touch, no hover, a phone's width
                  {
                      name: "v3-mobile",
                      use: { ...devices["Pixel 7"] },
                      grepInvert: /@desktop-only/,
                      testIgnore: /store\.spec\.ts/,
                      dependencies: restoresReplica,
                  },
              ]),
        // src/native as an app store build runs it: the store rules (specs/store.spec.ts)
        {
            name: "v3-store",
            use: { ...devices["Pixel 7"] },
            testMatch: /store\.spec\.ts/,
            dependencies: restoresReplica,
        },
    ],
    webServer: process.env.OC_E2E_URL
        ? undefined
        : {
              command: "npm run dev:native",
              cwd: "..",
              url: baseURL,
              // a build takes a few minutes
              timeout: 600_000,
              // a build from before an edit would test the old code; the dev server picks edits up
              reuseExistingServer: devServer,
              env: {
                  OC_DEV_PORT: String(port),
                  OC_E2E: "true",
                  // offers GIFs where frontend/.env has no key. One there wins over this (build_dev.sh
                  // sources it afterwards), so a test that opens the GIF tab must answer for KLIPY
                  // itself, or it searches the real one
                  OC_APP_KLIPY_APIKEY: "e2e",
                  OC_E2E_BUNDLE: String(!devServer),
                  OC_APP_STORE: String(storeBuild),
                  // offers the GIF picker: the specs stand in for KLIPY, so any key will do
                  OC_APP_KLIPY_APIKEY: "e2e",
                  OC_VITE_CACHE_DIR: storeBuild
                      ? "node_modules/.vite-e2e-store"
                      : "node_modules/.vite-e2e",
                  ...(ownReplica
                      ? {
                            OC_REPLICA_PORT: String(replicaPort),
                            OC_CANISTER_IDS_PATH: canisterIdsPath,
                        }
                      : {}),
              },
          },
});
