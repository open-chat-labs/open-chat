// `npm run seed`: the seed snapshot the suite restores before each run. It starts a fresh network,
// deploys OpenChat's latest wasms on it, signs up a pool of users through the app and saves their
// passkeys with the network's state. Run it again when the canisters change; the suite warns when
// backend/ has moved on since the snapshot's wasms.
//
//   OC_E2E_POOL_SIZE      users to sign up (300)
//   OC_E2E_DIAMOND_COUNT  of them, how many to make lifetime Diamond members (110): each test
//                         pair's owner (a basic member may create only 5 groups), public groups and
//                         communities
//   OC_E2E_MODERATOR_COUNT  of the rest, how many to make platform moderators (10): reports,
//                         suspensions and freezes need one
//   OC_E2E_WASMS       the commit whose wasms to deploy (the latest master build's)
//   OC_E2E_SCRIPTS     the commit whose deploy scripts to run, if not the wasms': for trying a
//                      change to them before master has built wasms at it

import { execFileSync, spawn } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    openSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installBots, publishBot, registeredBotIds } from "./bots.mjs";
import {
    IDENTITY,
    addPlatformModerator,
    checkOutReplica,
    icpEnv,
    internetIdentityEnv,
    networkLauncher,
    newIdentity,
    pocketIcPort,
    recordCanisterIds,
    replicaDir,
    replicaPort,
    reset,
    save,
    seedSnapshot,
    snapshotsDir,
    start,
    stop,
    stopDfxReplica,
    usersCreated,
    writeMeta,
} from "./replica.mjs";

const e2eDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const poolSize = Number(process.env.OC_E2E_POOL_SIZE ?? 300);
const diamondCount = Number(process.env.OC_E2E_DIAMOND_COUNT ?? 110);
// platform moderators, made from the pool users after the Diamond members
const moderatorCount = Number(process.env.OC_E2E_MODERATOR_COUNT ?? 10);
// the app the pool signs up through, beside the suite's own (5090)
const appPort = 5091;

// before anything is downloaded or stopped: throws, saying how to get one, if there's no launcher
networkLauncher();

const wasmCommit =
    process.env.OC_E2E_WASMS ??
    (await (await fetch("https://openchat-canister-wasms.s3.amazonaws.com/latest")).text()).trim();
console.log(`Seeding the e2e replica with the wasms of ${wasmCommit}`);

const scriptsCommit = process.env.OC_E2E_SCRIPTS ?? wasmCommit;
// while the checkout still has the dfx.json its replica was started with
stopDfxReplica();
checkOutReplica(scriptsCommit);
if (!existsSync(path.join(replicaDir, "scripts", "local-call.sh"))) {
    console.error(
        `The deploy scripts of ${scriptsCommit} can't deploy to the suite's network: they're ` +
            "from before they moved to ICP CLI. Seed with the wasms of a later commit (OC_E2E_WASMS).",
    );
    process.exit(1);
}
reset();
newIdentity();
// the NNS, the SNS canisters and Internet Identity come with it
const launcher = await start();

let app;
try {
    execFileSync("./scripts/deploy-local.sh", [IDENTITY, wasmCommit], {
        cwd: replicaDir,
        env: {
            ...icpEnv,
            OC_REPLICA_PORT: String(replicaPort),
            OC_POCKET_IC_PORT: String(pocketIcPort()),
        },
        stdio: "inherit",
    });
    const canisterIds = recordCanisterIds();

    const bots = await installBots();

    const log = path.join(snapshotsDir, "seed-app.log");
    console.log(`Building the app to sign the pool up through (log: ${log})`);
    app = spawn("npm", ["run", "dev:native"], {
        cwd: path.resolve(e2eDir, ".."),
        env: {
            ...process.env,
            OC_DEV_PORT: String(appPort),
            OC_E2E: "true",
            OC_E2E_BUNDLE: "true",
            OC_REPLICA_PORT: String(replicaPort),
            OC_CANISTER_IDS_PATH: canisterIds,
            OC_VITE_CACHE_DIR: "node_modules/.vite-e2e",
            ...internetIdentityEnv,
        },
        // its own process group, so it can be stopped with everything it starts
        detached: true,
        stdio: ["ignore", openSync(log, "w"), openSync(log, "a")],
    });
    const appUrl = `http://localhost:${appPort}`;
    await waitFor(appUrl, 600_000);

    const next = `${seedSnapshot}-next`;
    rmSync(next, { recursive: true, force: true });
    const poolDir = path.join(next, "pool");
    mkdirSync(poolDir, { recursive: true });
    console.log(`Signing up ${poolSize} users, ${diamondCount} of them Diamond members`);
    execFileSync("npx", ["playwright", "test", "-c", "replica/seed.config.ts"], {
        cwd: e2eDir,
        env: {
            ...process.env,
            OC_E2E_URL: appUrl,
            OC_E2E_POOL_DIR: poolDir,
            OC_E2E_POOL_SIZE: String(poolSize),
            OC_E2E_DIAMOND_COUNT: String(diamondCount),
            OC_E2E_BOTS: JSON.stringify(bots),
        },
        stdio: "inherit",
    });
    const signedUp = readdirSync(poolDir).length;
    if (signedUp !== poolSize) throw new Error(`Signed up ${signedUp} of ${poolSize} users`);
    const diamonds = readdirSync(poolDir).filter(
        (f) => JSON.parse(readFileSync(path.join(poolDir, f), "utf8")).diamond,
    ).length;
    if (diamonds !== diamondCount) {
        throw new Error(`Made ${diamonds} of ${diamondCount} Diamond members`);
    }
    for (let i = diamondCount; i < diamondCount + moderatorCount; i++) {
        const file = path.join(poolDir, `${i}.json`);
        const user = JSON.parse(readFileSync(file, "utf8"));
        console.log(`Making ${user.username} a platform moderator`);
        addPlatformModerator(user.userId);
        writeFileSync(file, JSON.stringify({ ...user, moderator: true }));
    }
    // published by the user id each was registered as (pool.seed.ts), which isn't its canister's
    const botIds = registeredBotIds(Object.keys(bots));
    if (Object.keys(botIds).length !== Object.keys(bots).length) {
        throw new Error(`Registered ${JSON.stringify(botIds)} of ${JSON.stringify(bots)}`);
    }
    for (const [name, id] of Object.entries(botIds)) {
        console.log(`Publishing ${name} (${id})`);
        publishBot(id);
    }
    // more than the pool if a sign-up was retried; each run checks its restore against this
    const created = await usersCreated();

    save(next);
    writeMeta(next, {
        wasmCommit,
        launcher,
        poolSize,
        diamondCount,
        moderatorCount,
        bots: botIds,
        usersCreated: created,
        createdAt: new Date().toISOString(),
    });
    rmSync(seedSnapshot, { recursive: true, force: true });
    renameSync(next, seedSnapshot);
    console.log(`Saved the seed snapshot to ${seedSnapshot}`);
} finally {
    try {
        if (app) process.kill(-app.pid);
    } catch {
        // the app had already gone: a build that failed
    }
    stop();
}

async function waitFor(url, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            if ((await fetch(url)).ok) return;
        } catch {
            // not up yet
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error(`${url} didn't come up in ${timeoutMs / 1000}s`);
}
