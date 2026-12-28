// The e2e suite's own local network (#10550): the one ICP CLI runs (PocketIC, with the NNS, the SNS
// canisters and a current Internet Identity already in it), started here by ICP CLI's network
// launcher on the suite's own port and state directory, so a developer's network on 8080 is never
// touched. `icp network start` itself can't be used: it starts every network empty, and the suite
// starts each run from a snapshot.
//
//   seed   OpenChat and a pool of signed-up users. Made by `npm run seed`, again whenever the
//          canisters change
//
// A snapshot is the network's state directory (network/), OpenChat's canister ids
// (canister_ids.json) and the identity that deployed it (identity/), copied after the launcher has
// stopped gracefully: state a killed PocketIC leaves may not load.
//
// OpenChat is deployed by its own scripts, from a checkout of their own at the commit of the wasms
// (the "replica checkout"). They and the suite talk to the network with ICP CLI, as an identity of
// the suite's own, kept apart from the developer's (ICP_HOME), so no keyring or password is asked
// for and nothing of theirs is used.

import { execFileSync, spawn } from "node:child_process";
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    openSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const e2eDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const repoRoot = path.resolve(e2eDir, "../..");

/** The checkout OpenChat is deployed from: by default a worktree beside this one. */
export const replicaDir =
    process.env.OC_E2E_REPLICA_DIR ?? path.resolve(repoRoot, "..", "oc-e2e-replica");
export const snapshotsDir =
    process.env.OC_E2E_SNAPSHOTS_DIR ?? path.resolve(repoRoot, "..", "oc-e2e-snapshots");
export const replicaPort = Number(process.env.OC_E2E_REPLICA_PORT ?? 8090);

/**
 * Whether the suite runs on this replica: it does unless it's pointed at a server that's already
 * running (OC_E2E_URL), or at the developer's own replica (OC_E2E_REPLICA=dev), where tests sign
 * their users up instead.
 */
export const ownReplica = !process.env.OC_E2E_URL && process.env.OC_E2E_REPLICA !== "dev";

export const seedSnapshot = path.join(snapshotsDir, "seed");
/** The seed snapshot's users, one JSON file each: { username, userId, passkey }. */
export const poolDir = path.join(seedSnapshot, "pool");
/** Where a run's tests claim pool users, emptied when the run restores the replica. */
export const leasesDir = path.join(snapshotsDir, "run", "leases");
/** The seed snapshot's canister ids, as `{ name: id }`, which the app is built with. */
export const canisterIdsPath = path.join(seedSnapshot, "canister_ids.json");

/**
 * `{ wasmCommit, launcher, poolSize, diamondCount, moderatorCount, bots, usersCreated, createdAt }`,
 * or undefined if there's no seed snapshot. `launcher` is the network launcher's version: a
 * snapshot made on dfx's replica, before the suite moved to ICP CLI's network, has none.
 */
export function seedMeta() {
    const file = path.join(seedSnapshot, "meta.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

export function writeMeta(snapshot, meta) {
    writeFileSync(path.join(snapshot, "meta.json"), JSON.stringify(meta, null, 2));
}

// ICP CLI's own files for the suite: its identities
const icpHome = path.join(snapshotsDir, "run", "icp");
/**
 * The identity the seed deploys OpenChat as, which makes it OpenChat's governance principal and
 * gives it test ICP and CHAT.
 */
export const IDENTITY = "e2e";
/** The environment ICP CLI runs in for the suite, by itself or under OpenChat's scripts. */
export const icpEnv = { ...process.env, ICP_HOME: icpHome, DO_NOT_TRACK: "1" };

/**
 * Runs an ICP CLI command against the suite's network as `identity`, and returns what it prints.
 * It warns on each call that it takes a local network's key on trust, which is left unshown.
 */
export function icp(args, identity = IDENTITY) {
    return execFileSync(
        "icp",
        [
            ...args,
            "--identity",
            identity,
            "--network",
            `http://127.0.0.1:${replicaPort}`,
            "--root-key",
            "fetch",
        ],
        { cwd: snapshotsDir, env: icpEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
}

/** Replaces the suite's identity with a new one, for a network that is being seeded afresh. */
export function newIdentity() {
    rmSync(icpHome, { recursive: true, force: true });
    mkdirSync(icpHome, { recursive: true });
    // it prints the new identity's seed phrase, which nothing needs
    execFileSync("icp", ["identity", "new", IDENTITY, "--storage", "plaintext"], {
        env: icpEnv,
        stdio: "ignore",
    });
}

// The running network's canister ids, as `{ name: id }`
const runningCanisterIds = path.join(snapshotsDir, "run", "canister_ids.json");

/** Takes the canister ids deploy-local.sh recorded in the replica checkout, as ICP CLI keeps them. */
export function recordCanisterIds() {
    copyFileSync(
        path.join(replicaDir, ".icp", "cache", "mappings", "local.ids.json"),
        runningCanisterIds,
    );
    return runningCanisterIds;
}

/** The id of one of OpenChat's canisters on the running network. */
export function canisterId(name) {
    const id = JSON.parse(readFileSync(runningCanisterIds, "utf8"))[name];
    if (id === undefined) throw new Error(`The e2e network has no canister called ${name}`);
    return id;
}

/** A copy that shares blocks with the original where the filesystem can: snapshots are ~1GB. */
function cloneDir(from, to) {
    const flags = process.platform === "darwin" ? ["-cR"] : ["-R", "--reflink=auto"];
    execFileSync("cp", [...flags, from, to]);
}

// Internet Identity comes with the network: a dev build, with no CAPTCHA, which asks for a "seed
// index" in a prompt in place of a passkey, each number being one identity. Its pages are a
// canister of their own, at its mainnet id, served at the address ICP CLI's own networks use.
const INTERNET_IDENTITY_PAGES = "uqzsh-gqaaa-aaaaq-qaada-cai";
const INTERNET_IDENTITY_HOST = "id.ai.localhost";

/** Where the app's build finds Internet Identity on the suite's network. */
export const internetIdentityEnv = {
    OC_INTERNET_IDENTITY_CANISTER_ID: "rdmx6-jaaaa-aaaaa-aaadq-cai",
    OC_INTERNET_IDENTITY_URL: `http://${INTERNET_IDENTITY_HOST}:${replicaPort}`,
};

// The running network's files, beside the snapshots so that a snapshot is a cheap clone
const networkDir = path.join(snapshotsDir, "run", "network");
const stateDir = path.join(networkDir, "state");
const statusDir = path.join(networkDir, "status");
const pidFile = path.join(networkDir, "launcher.pid");
const serverPidFile = path.join(networkDir, "pocket-ic.pid");
/** What the launcher and its PocketIC server print, for when the network won't start. */
export const networkLog = path.join(networkDir, "launcher.log");

const LAUNCHER = "icp-cli-network-launcher";

/** Where ICP CLI keeps the network launchers it has downloaded, newest last. */
function launcherVersions() {
    const home = os.homedir();
    const dataDirs = [
        process.env.ICP_HOME,
        path.join(home, "Library", "Application Support", "org.dfinity.icp-cli"),
        path.join(process.env.XDG_DATA_HOME ?? path.join(home, ".local", "share"), "icp-cli"),
    ].filter((dir) => dir !== undefined);
    for (const dataDir of dataDirs) {
        const dir = path.join(dataDir, "pkg", "network-launcher");
        if (!existsSync(dir)) continue;
        // v16.10.0 is after v16.2.0, and both after v9.0.0
        const versions = readdirSync(dir)
            .filter((version) => existsSync(path.join(dir, version, LAUNCHER)))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        if (versions.length > 0) return { dir, versions };
    }
    return undefined;
}

/**
 * The network launcher to run, and its version (as in "16.1.0-2026-11-13-03-18"):
 * ICP_CLI_NETWORK_LAUNCHER_PATH (which ICP CLI reads too) if it's set, or the newest one ICP CLI
 * has downloaded.
 */
export function networkLauncher() {
    const given = process.env.ICP_CLI_NETWORK_LAUNCHER_PATH;
    if (given) {
        // "icp-cli-network-launcher 16.1.0-2026-11-13-03-18"
        const version = execFileSync(given, ["--version"], { encoding: "utf8" }).trim();
        return { file: given, version: version.split(" ").pop() };
    }
    const found = launcherVersions();
    if (found === undefined) {
        throw new Error(
            "ICP CLI's network launcher isn't installed. `icp network start -d` in this checkout " +
                "downloads it (then `icp network stop`), or point ICP_CLI_NETWORK_LAUNCHER_PATH at one.",
        );
    }
    // a directory per version, named as in "v16.1.0-2026-11-13-03-18"
    const newest = found.versions[found.versions.length - 1];
    return { file: path.join(found.dir, newest, LAUNCHER), version: newest.replace(/^v/, "") };
}

function commandOf(pid) {
    try {
        return execFileSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" });
    } catch {
        // no such process
        return "";
    }
}

/** The pid in `file`, if that process is still the one that was recorded there. */
function recordedPid(file, isIt) {
    if (!existsSync(file)) return undefined;
    const pid = Number(readFileSync(file, "utf8").trim());
    if (!Number.isInteger(pid) || pid <= 0) return undefined;
    return isIt(commandOf(pid)) ? pid : undefined;
}

// not the launcher, whose arguments name pocket-ic's log files
const isPocketIc = (command) => /\/pocket-ic(\s|$)/.test(command);

/** The pid of the suite's network launcher, if it's running: the one started on this state. */
function launcherPid() {
    return recordedPid(
        pidFile,
        (command) => command.includes(LAUNCHER) && command.includes(stateDir),
    );
}

/** The launcher's PocketIC server, which is its child. */
function pocketIcServerOf(launcher) {
    try {
        return execFileSync("pgrep", ["-P", String(launcher)], { encoding: "utf8" })
            .split("\n")
            .map(Number)
            .find((pid) => pid > 0 && isPocketIc(commandOf(pid)));
    } catch {
        // pgrep found none
        return undefined;
    }
}

/**
 * The PocketIC server recorded when the network started. It outlives a launcher that was killed,
 * for the 30 days the launcher gives it, holding the network's port.
 */
function recordedServer() {
    return recordedPid(serverPidFile, isPocketIc);
}

/**
 * Whether the process is still running. One that has ended but whose parent hasn't collected it
 * yet (a zombie) still takes signals, and the launcher is this process's child when the seed
 * stops the network it started, so that is told apart by its state.
 */
function alive(pid) {
    try {
        const state = execFileSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" });
        return !state.trim().startsWith("Z");
    } catch {
        // no such process
        return false;
    }
}

function sleep(ms) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Waits up to `seconds` for the processes to end, and says whether they all have. */
function ended(pids, seconds) {
    for (let i = 0; i < seconds * 5 && pids.some(alive); i++) sleep(200);
    return !pids.some(alive);
}

/**
 * Stops the network, if it's running, and says how that went:
 *
 *   "stopped"      the launcher was interrupted, as Ctrl-C would, and had its PocketIC server
 *                  write its state and end
 *   "killed"       something had to be killed: either was still running a minute later, or the
 *                  launcher had gone and left its server. The state may not load
 *   "not_running"
 */
export function stop() {
    const launcher = launcherPid();
    const server =
        (launcher === undefined ? undefined : pocketIcServerOf(launcher)) ?? recordedServer();
    const processes = [launcher, server].filter((pid) => pid !== undefined);
    let outcome = "not_running";
    if (processes.length > 0) {
        outcome = launcher === undefined ? "killed" : "stopped";
        process.kill(launcher ?? server, launcher === undefined ? "SIGTERM" : "SIGINT");
        if (!ended(processes, 60)) {
            for (const pid of processes.filter(alive)) process.kill(pid, "SIGKILL");
            ended(processes, 5);
            outcome = "killed";
        }
    }
    rmSync(pidFile, { force: true });
    rmSync(serverPidFile, { force: true });
    return outcome;
}

/** What the launcher says of the network it has started, or undefined until it has. */
function networkStatus() {
    const file = path.join(statusDir, "status.json");
    if (!existsSync(file)) return undefined;
    try {
        return JSON.parse(readFileSync(file, "utf8"));
    } catch {
        // still being written
        return undefined;
    }
}

/** The port of the PocketIC server behind the running network, which deploy-local.sh asks for. */
export function pocketIcPort() {
    const status = networkStatus();
    if (status === undefined) throw new Error("The e2e network isn't running");
    return status.config_port;
}

/**
 * Starts the network on the state it was last stopped with, or `restore` put there, or afresh (the
 * NNS, the SNS canisters and Internet Identity only) if there is none. Returns the launcher's
 * version.
 */
export async function start() {
    if (launcherPid() !== undefined) throw new Error("The e2e network is already running");
    if (await portInUse(replicaPort)) {
        throw new Error(
            `Port ${replicaPort} is in use, and not by the e2e network. Free it, or set ` +
                "OC_E2E_REPLICA_PORT.",
        );
    }
    const launcher = networkLauncher();
    mkdirSync(stateDir, { recursive: true });
    rmSync(statusDir, { recursive: true, force: true });
    mkdirSync(statusDir);
    // Internet Identity's pages are a canister of their own, served at this address
    writeFileSync(
        path.join(statusDir, "custom-domains.txt"),
        `${INTERNET_IDENTITY_HOST}:${INTERNET_IDENTITY_PAGES}\n`,
    );
    const log = openSync(networkLog, "w");
    const child = spawn(
        launcher.file,
        [
            "--gateway-port",
            String(replicaPort),
            "--state-dir",
            stateDir,
            "--status-dir",
            statusDir,
            // the NNS, the SNS canisters and Internet Identity
            "--nns",
            "--ii",
            "--stdout-file",
            path.join(networkDir, "pocket-ic.log"),
            "--stderr-file",
            path.join(networkDir, "pocket-ic.err.log"),
        ],
        // it outlives this process: a run leaves the network up for a look at what it did
        { detached: true, stdio: ["ignore", log, log] },
    );
    child.unref();
    writeFileSync(pidFile, String(child.pid));

    // A fresh network takes about 15s to install its canisters, a restored one about 7s. The
    // limit is well inside the time the run's setup has (playwright.config.ts), so that a network
    // that hangs is reported as one
    const deadline = Date.now() + 90_000;
    let server;
    const recordServer = () => {
        if (server !== undefined) return;
        server = pocketIcServerOf(child.pid);
        // so that it can be stopped even if the launcher dies
        if (server !== undefined) writeFileSync(serverPidFile, String(server));
    };
    while (networkStatus() === undefined) {
        recordServer();
        if (!alive(child.pid) || Date.now() > deadline) {
            stop();
            throw new Error(`The e2e network didn't start: see ${networkLog}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    recordServer();
    return launcher.version;
}

/**
 * Stops the dfx replica an earlier version of the suite ran in the replica checkout, and left
 * running between runs, while the files dfx finds it by are still there. That takes the checkout's
 * own dfx.json, from when it had a local network, so the seed does this before it checks out a
 * later commit.
 */
export function stopDfxReplica() {
    const dir = path.join(replicaDir, ".dfx", "network", "local");
    if (!existsSync(path.join(dir, "pid"))) return;
    const server = recordedPid(path.join(dir, "pocket-ic-pid"), isPocketIc);
    try {
        execFileSync("dfx", ["stop"], { cwd: replicaDir, stdio: "ignore" });
    } catch {
        // nothing dfx could stop
    }
    // dfx leaves its PocketIC server running if dfx itself was killed
    if (server !== undefined && alive(server)) process.kill(server, "SIGTERM");
}

/** Stops the network and removes its state and canister ids, so the next start is a fresh one. */
export function reset() {
    stop();
    stopDfxReplica();
    rmSync(stateDir, { recursive: true, force: true });
    rmSync(runningCanisterIds, { force: true });
    // what a dfx replica left in the replica checkout, and the last deploy's canister ids
    rmSync(path.join(replicaDir, ".dfx"), { recursive: true, force: true });
    rmSync(path.join(replicaDir, ".icp", "cache", "mappings"), { recursive: true, force: true });
    mkdirSync(networkDir, { recursive: true });
}

/** Stops the network and replaces its state, canister ids and identity with `snapshot`'s. */
export function restore(snapshot) {
    reset();
    cloneDir(path.join(snapshot, "network"), stateDir);
    copyFileSync(path.join(snapshot, "canister_ids.json"), runningCanisterIds);
    rmSync(icpHome, { recursive: true, force: true });
    mkdirSync(icpHome, { recursive: true });
    cloneDir(path.join(snapshot, "identity"), path.join(icpHome, "identity"));
}

/**
 * Stops the network and copies its state, canister ids and identity to `snapshot`, which mustn't
 * exist.
 */
export function save(snapshot) {
    if (stop() !== "stopped") {
        throw new Error(
            "The e2e network didn't stop cleanly, so its state may not load: no snapshot saved",
        );
    }
    mkdirSync(snapshot, { recursive: true });
    cloneDir(stateDir, path.join(snapshot, "network"));
    copyFileSync(runningCanisterIds, path.join(snapshot, "canister_ids.json"));
    cloneDir(path.join(icpHome, "identity"), path.join(snapshot, "identity"));
}

/** Makes the replica's checkout, at `commit`, or moves it there. */
export function checkOutReplica(commit) {
    const git = (cwd, ...args) => execFileSync("git", args, { cwd, stdio: "inherit" });
    // a checkout, not just a directory: git would act on a repository that encloses it
    if (existsSync(path.join(replicaDir, ".git"))) {
        git(replicaDir, "fetch", "-q", "origin", "master");
        git(replicaDir, "checkout", "-q", "--detach", commit);
    } else {
        git(repoRoot, "fetch", "-q", "origin", "master");
        git(repoRoot, "worktree", "add", "--detach", replicaDir, commit);
    }
}

/** How many commits since the snapshot's wasms changed backend/ here, or undefined if unknown. */
export function backendCommitsSince(commit) {
    try {
        const count = execFileSync(
            "git",
            ["rev-list", "--count", `${commit}..HEAD`, "--", "backend"],
            { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
        );
        return Number(count.trim());
    } catch {
        return undefined;
    }
}

/** The number of users user_index has created, from its metrics. */
export async function usersCreated() {
    const url = `http://${canisterId("user_index")}.raw.localhost:${replicaPort}/metrics`;
    const metrics = await (await fetch(url)).json();
    return metrics.users_created;
}

/** The CHAT ledger, at its mainnet id (deploy-local.sh's test_chat_ledger). */
export const CHAT_LEDGER = "2ouva-viaaa-aaaaq-aaamq-cai";

/**
 * Sends `icp` (a decimal string or number) of the local ledger's test ICP to the account id
 * `account`, from the suite's identity, which deploy-local.sh gave test ICP.
 */
export function sendIcp(account, amount) {
    icp(["token", "transfer", Number(amount).toFixed(8), account]);
}

/**
 * Sends `e8s` of the suite's test CHAT to the wallet of `principal`, from the suite's identity,
 * which deploy-test-chat-ledger.sh gave the ledger's CHAT. Throws unless the ledger took it.
 */
export function sendChat(principal, e8s) {
    const answer = icp([
        "canister",
        "call",
        CHAT_LEDGER,
        "icrc1_transfer",
        `(record { to = record { owner = principal "${principal}" }; amount = ${e8s} : nat })`,
    ]);
    if (!/variant \{ (Ok|17_724) /.test(answer)) {
        throw new Error(`Sending CHAT to ${principal}: ${answer}`);
    }
}

/**
 * Makes the user a platform moderator, as OpenChat's governance principal (the suite's identity,
 * locally). Throws unless user_index says it did.
 */
export function addPlatformModerator(userId) {
    const answer = icp([
        "canister",
        "call",
        canisterId("user_index"),
        "add_platform_moderator",
        `(record { user_id = principal "${userId}" })`,
    ]);
    // Success's Candid hash: the variant can't be named without the interface
    if (!/variant \{ (Success|2_241_809_827) \}/.test(answer)) {
        throw new Error(`Making ${userId} a platform moderator: ${answer}`);
    }
}

export function portInUse(port) {
    return new Promise((resolve) => {
        const socket = net.connect(port, "127.0.0.1");
        socket.once("connect", () => {
            socket.destroy();
            resolve(true);
        });
        socket.once("error", () => resolve(false));
    });
}
