// The e2e suite's own replica (#10550). It runs in a checkout of its own (dfx keeps a project's
// replica in that project's .dfx, and `dfx start` can't pick another network), on its own port, so
// a developer's replica on 8080 is never touched. Each run restores it from a snapshot:
//
//   base   the NNS canisters only. Made once by `npm run seed:base`, which needs port 8080
//   seed   base plus OpenChat and a pool of signed-up users. Made by `npm run seed`, again
//          whenever the canisters change
//
// A snapshot is the replica's state directory (network/) and its canister ids (local/), copied
// after a graceful `dfx stop`: a hard kill leaves PocketIC's topology.json behind its subnets'
// checkpoints, and it then refuses to load them.

import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const e2eDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const repoRoot = path.resolve(e2eDir, "../..");

/** The checkout the replica runs in: by default a worktree beside this one. */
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

export const baseSnapshot = path.join(snapshotsDir, "base");
export const seedSnapshot = path.join(snapshotsDir, "seed");
/** The seed snapshot's users, one JSON file each: { username, userId, passkey }. */
export const poolDir = path.join(seedSnapshot, "pool");
/** Where a run's tests claim pool users, emptied when the run restores the replica. */
export const leasesDir = path.join(snapshotsDir, "run", "leases");
export const canisterIdsPath = path.join(seedSnapshot, "local", "canister_ids.json");

/**
 * `{ wasmCommit, poolSize, diamondCount, moderatorCount, internetIdentity, bots, usersCreated,
 * createdAt }`, or undefined if there's no seed snapshot.
 */
export function seedMeta() {
    const file = path.join(seedSnapshot, "meta.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

export function writeMeta(snapshot, meta) {
    writeFileSync(path.join(snapshot, "meta.json"), JSON.stringify(meta, null, 2));
}

function dfx(args, options = {}) {
    return execFileSync("dfx", args, { cwd: replicaDir, encoding: "utf8", ...options });
}

/** A copy that shares blocks with the original where the filesystem can: snapshots are ~1GB. */
function cloneDir(from, to) {
    const flags = process.platform === "darwin" ? ["-cR"] : ["-R", "--reflink=auto"];
    execFileSync("cp", [...flags, from, to]);
}

/** The pid of the replica's PocketIC server, if that process is still one. */
function pocketIcServer() {
    const file = path.join(replicaDir, ".dfx", "network", "local", "pocket-ic-pid");
    if (!existsSync(file)) return undefined;
    const pid = Number(readFileSync(file, "utf8").trim());
    if (!Number.isInteger(pid) || pid <= 0) return undefined;
    try {
        const command = execFileSync("ps", ["-o", "command=", "-p", String(pid)], {
            encoding: "utf8",
        });
        return command.includes("pocket-ic") ? pid : undefined;
    } catch {
        // no such process
        return undefined;
    }
}

function alive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

/**
 * Stops the replica gracefully, if it's running. If dfx itself was killed (a run that timed out, a
 * closed terminal), `dfx stop` finds nothing to stop and leaves its PocketIC server running for the
 * 30 days dfx gives it: that server is ended here.
 */
export function stop() {
    if (!existsSync(path.join(replicaDir, ".dfx"))) return;
    const server = pocketIcServer();
    dfx(["stop"], { stdio: "ignore" });
    if (server === undefined || !alive(server)) return;
    process.kill(server, "SIGTERM");
    for (let i = 0; i < 50 && alive(server); i++) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
    if (alive(server)) process.kill(server, "SIGKILL");
}

export function start(host = `127.0.0.1:${replicaPort}`) {
    // stderr goes to the terminal, so a failure says why. Not piped: the replica it leaves running
    // holds the pipe open, and this would wait for it forever
    dfx(["start", "--background", "--host", host], { stdio: ["ignore", "ignore", "inherit"] });
}

/** Stops the replica and replaces its state and canister ids with `snapshot`'s. */
export function restore(snapshot) {
    stop();
    const dotDfx = path.join(replicaDir, ".dfx");
    for (const dir of ["network/local", "local"])
        rmSync(path.join(dotDfx, dir), { recursive: true, force: true });
    mkdirSync(path.join(dotDfx, "network"), { recursive: true });
    const network = path.join(dotDfx, "network", "local");
    cloneDir(path.join(snapshot, "network"), network);
    if (existsSync(path.join(snapshot, "local")))
        cloneDir(path.join(snapshot, "local"), path.join(dotDfx, "local"));

    // The config holds the state's absolute paths, and dfx won't start on state saved from another
    // directory ("The network state can't be reused with this configuration")
    const config = path.join(network, "replica-effective-config.json");
    const here = `"${network}/`;
    writeFileSync(
        config,
        readFileSync(config, "utf8").replace(/"\/[^"]*\/\.dfx\/network\/local\//g, here),
    );
}

/** Stops the replica and copies its state and canister ids to `snapshot`, which mustn't exist. */
export function save(snapshot) {
    stop();
    mkdirSync(snapshot, { recursive: true });
    const dotDfx = path.join(replicaDir, ".dfx");
    cloneDir(path.join(dotDfx, "network", "local"), path.join(snapshot, "network"));
    // which process and ports this run had
    for (const file of ["pid", "pocket-ic-pid", "pocket-ic-port", "webserver-port"]) {
        rmSync(path.join(snapshot, "network", file), { force: true });
    }
    if (existsSync(path.join(dotDfx, "local")))
        cloneDir(path.join(dotDfx, "local"), path.join(snapshot, "local"));
}

/** Makes the replica's checkout, at `commit`, or moves it there. */
export function checkOutReplica(commit) {
    const git = (cwd, ...args) => execFileSync("git", args, { cwd, stdio: "inherit" });
    if (existsSync(replicaDir)) {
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
    const ids = JSON.parse(
        readFileSync(path.join(replicaDir, ".dfx", "local", "canister_ids.json"), "utf8"),
    );
    const url = `http://${ids.user_index.local}.raw.localhost:${replicaPort}/metrics`;
    const metrics = await (await fetch(url)).json();
    return metrics.users_created;
}

/** The CHAT ledger, at its mainnet id (dfx.json's test_chat_ledger). */
export const CHAT_LEDGER = "2ouva-viaaa-aaaaq-aaamq-cai";

/**
 * Sends `icp` (a decimal string or number) of the local ledger's test ICP to the account id
 * `account`, from the replica's own dfx identity, which the NNS install gave the ledger's ICP.
 */
export function sendIcp(account, icp) {
    dfx(
        [
            "ledger",
            "--network",
            `http://127.0.0.1:${replicaPort}`,
            "transfer",
            account,
            "--amount",
            Number(icp).toFixed(8),
            "--memo",
            "0",
        ],
        { stdio: ["ignore", "ignore", "inherit"] },
    );
}

/**
 * Sends `e8s` of the suite's test CHAT to the wallet of `principal`, from the replica's dfx identity,
 * which deploy-test-chat-ledger.sh gave the ledger's CHAT. Throws unless the ledger took it.
 */
export function sendChat(principal, e8s) {
    const answer = dfx([
        "canister",
        "--network",
        `http://127.0.0.1:${replicaPort}`,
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
 * Has OpenChat's governance principal (the replica's dfx identity, locally) call `method` of one of
 * its canisters. Throws unless the canister says it succeeded.
 */
function govern(canister, method, args) {
    const ids = JSON.parse(
        readFileSync(path.join(replicaDir, ".dfx", "local", "canister_ids.json"), "utf8"),
    );
    const answer = dfx([
        "canister",
        "--network",
        `http://127.0.0.1:${replicaPort}`,
        "call",
        ids[canister].local,
        method,
        args,
    ]);
    // Success's Candid hash: dfx can't name the variant without the interface
    if (!/variant \{\s*(Success|2_241_809_827)\b/.test(answer)) {
        throw new Error(`${method} ${args}: ${answer}`);
    }
}

/** Makes the user a platform moderator, as OpenChat's governance principal. */
export const addPlatformModerator = (userId) =>
    govern("user_index", "add_platform_moderator", `(record { user_id = principal "${userId}" })`);

/** Makes the user a platform operator, as OpenChat's governance principal. */
export const addPlatformOperator = (userId) =>
    govern("user_index", "add_platform_operator", `(record { user_id = principal "${userId}" })`);

/** Verifies a public group or community, which keeps its `name`, as OpenChat's governance principal. */
export const setVerified = (level, id, name) =>
    govern(
        "group_index",
        `set_${level}_verification`,
        `(record { ${level}_id = principal "${id}"; name = "${name}" })`,
    );

/**
 * Gives the user `chit` CHIT, at least 5,000: a partner achievement called `name`, which user_index
 * lets its governance principal add for nothing, and award, in test mode.
 */
export function awardChit(userId, chit, name) {
    const id = randomInt(2 ** 31);
    const user = `principal "${userId}"`;
    govern(
        "user_index",
        "register_external_achievement",
        `(record { id = ${id} : nat32; submitted_by = ${user}; name = "${name}"; logo = ""; ` +
            `url = "https://partner.example"; canister_id = ${user}; ` +
            `chit_reward = ${chit} : nat32; expires = ${Date.now() + 86_400_000} : nat64; ` +
            `max_awards = 200 : nat32 })`,
    );
    govern(
        "user_index",
        "award_external_achievement",
        `(record { achievement_id = ${id} : nat32; user_id = ${user} })`,
    );
}

/** Internet Identity's canister, at the id the NNS install gives it. */
export const INTERNET_IDENTITY = "qhbym-qaaaa-aaaaa-aaafq-cai";

/**
 * The Internet Identity build the seed installs, CAPTCHA off: the "test" flavour II's own e2e suite
 * runs, with real passkeys and the local replica's root key. dfx's bundled build asks for a CAPTCHA
 * it can't be told not to, and signs every identity with one fixed key (II_DUMMY_AUTH), so two
 * identities can't be told apart. Later releases don't fit: from March 2026 the pages are a
 * separate frontend canister, and from July they call a system API (`msg_caller_info_signer_size`)
 * the e2e replica's PocketIC doesn't have. Download internet_identity_test.wasm.gz, checking it
 * against the hash in the release notes, from
 * https://github.com/dfinity/internet-identity/releases/tag/release-2026-02-28
 */
export const internetIdentityWasm =
    process.env.OC_E2E_II_WASM ??
    path.join(snapshotsDir, "ii-release-2026-02-28", "internet_identity_test.wasm.gz");

/**
 * Reinstalls Internet Identity from `internetIdentityWasm`, with no CAPTCHA, so a spec can create an
 * identity. Its controller is the anonymous principal, as the NNS install leaves it. Returns false,
 * changing nothing, when the wasm isn't there.
 */
export function installInternetIdentity() {
    if (!existsSync(internetIdentityWasm)) {
        console.warn(`Internet Identity keeps its CAPTCHA: no ${internetIdentityWasm}`);
        return false;
    }
    dfx([
        "canister",
        "--network",
        `http://127.0.0.1:${replicaPort}`,
        "--identity",
        "anonymous",
        "install",
        INTERNET_IDENTITY,
        "--mode",
        "reinstall",
        "--yes",
        "--wasm",
        internetIdentityWasm,
        "--argument",
        "(opt record { captcha_config = opt record { max_unsolved_captchas = 50 : nat64; " +
            "captcha_trigger = variant { Static = variant { CaptchaDisabled } } } })",
    ]);
    return true;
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
