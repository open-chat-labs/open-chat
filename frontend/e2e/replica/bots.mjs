// The seed's bots: sample canister bots from the bot SDK's repo (open-chat-bots, beside this
// checkout), installed on the e2e replica so they're in the snapshot. Each is registered by a pool
// user (pool.seed.ts) and then published by the dfx identity `default`, which the local install
// made OpenChat's governance principal, so every user is offered it, as a published bot is.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { repoRoot, replicaDir, replicaPort, snapshotsDir } from "./replica.mjs";

/** The bot SDK's Rust workspace, where its sample canister bots are built. */
export const botsDir =
    process.env.OC_E2E_BOTS_DIR ?? path.resolve(repoRoot, "..", "open-chat-bots", "rs");

/** The sample bots the seed installs: the dfx canister name, and the name it's registered as. */
export const SAMPLE_BOTS = [{ canister: "echo_bot", name: "EchoBot" }];

const network = () => `http://127.0.0.1:${replicaPort}`;

// dfx, as the identity the seed deploys OpenChat as (`default`), its governance principal
function dfx(args, options = {}) {
    return execFileSync("dfx", ["--identity", "default", ...args], {
        cwd: replicaDir,
        encoding: "utf8",
        ...options,
    });
}

function canisterIds() {
    return JSON.parse(
        readFileSync(path.join(replicaDir, ".dfx", "local", "canister_ids.json"), "utf8"),
    );
}

/** OpenChat's public key, which a bot checks the JWTs OpenChat sends it against. */
async function ocPublicKey() {
    const userIndex = canisterIds().user_index.local;
    const url = `http://${userIndex}.raw.localhost:${replicaPort}/metrics`;
    const metrics = await (await fetch(url)).json();
    if (!metrics.oc_public_key) throw new Error(`No oc_public_key in ${url}`);
    return metrics.oc_public_key;
}

/**
 * Builds and installs the sample bots on the running e2e replica, returning `{ name: canisterId }`.
 * Without the bot SDK's repo there are no bots, and the specs that need one say so.
 */
export async function installBots() {
    if (!existsSync(botsDir)) {
        console.warn(`No bots: the bot SDK's repo isn't at ${botsDir} (OC_E2E_BOTS_DIR)`);
        return {};
    }
    const key = await ocPublicKey();
    const installed = {};
    for (const { canister, name } of SAMPLE_BOTS) {
        console.log(`Building ${canister} in ${botsDir}`);
        execFileSync("dfx", ["build", canister, "--check"], { cwd: botsDir, stdio: "inherit" });
        const wasm = path.join(
            botsDir,
            ".dfx",
            "local",
            "canisters",
            canister,
            `${canister}.wasm.gz`,
        );

        // A dfx project of the seed's own, whose network is the e2e replica: `dfx canister create`
        // finds the subnet to make the canister on, which a plain management canister call doesn't
        // on a replica with several subnets. It's made afresh each seed
        const project = path.join(snapshotsDir, "bots-project");
        rmSync(project, { recursive: true, force: true });
        mkdirSync(project, { recursive: true });
        writeFileSync(
            path.join(project, "dfx.json"),
            JSON.stringify({
                canisters: { [canister]: { type: "custom", wasm, candid: candidOf(canister) } },
                networks: { e2e: { providers: [network()], type: "ephemeral" } },
            }),
        );
        const inProject = { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] };
        execFileSync(
            "dfx",
            [
                "--identity",
                "default",
                "canister",
                "create",
                canister,
                "--network",
                "e2e",
                "--no-wallet",
            ],
            inProject,
        );
        const id = execFileSync(
            "dfx",
            ["canister", "id", canister, "--network", "e2e"],
            inProject,
        ).trim();
        execFileSync(
            "dfx",
            [
                "--identity",
                "default",
                "canister",
                "install",
                canister,
                "--network",
                "e2e",
                "--wasm",
                wasm,
                "--argument",
                `(record { oc_public_key = ${JSON.stringify(key)} })`,
                "--yes",
            ],
            inProject,
        );
        installed[name] = id;
        console.log(`Installed ${name}: ${id}`);
    }
    return installed;
}

/** The bot's Candid file in the bot SDK's repo, as its dfx.json names it. */
function candidOf(canister) {
    const dfxJson = JSON.parse(readFileSync(path.join(botsDir, "dfx.json"), "utf8"));
    return path.join(botsDir, dfxJson.canisters[canister].candid);
}

/** A bot's endpoint on the e2e replica. */
export function botEndpoint(canisterId) {
    return `http://${canisterId}.raw.localhost:${replicaPort}`;
}

/**
 * The user ids OpenChat registered the bots under (not their canisters'), from user_index's
 * `bot_updates`, by name: `{ name: botId }`. dfx prints the answer without field names, so they're
 * matched by their Candid hashes: `id` 23_515, `name` 1_224_700_491.
 */
export function registeredBotIds(names) {
    const userIndex = canisterIds().user_index.local;
    const answer = dfx([
        "canister",
        "--network",
        network(),
        "call",
        userIndex,
        "bot_updates",
        "(record { updated_since = 0 : nat64 })",
        "--query",
    ]);
    const ids = {};
    for (const chunk of answer.split("23_515 = principal ").slice(1)) {
        const id = chunk.match(/^"([^"]+)"/)?.[1];
        const name = chunk.match(/1_224_700_491 = "([^"]+)"/)?.[1];
        if (id && names.includes(name)) ids[name] = id;
    }
    return ids;
}

/**
 * Publishes a registered bot, by the user id it was registered as, as OpenChat's governance
 * principal (the dfx identity `default`). Throws unless user_index says it did.
 */
export function publishBot(botId) {
    const userIndex = canisterIds().user_index.local;
    const answer = dfx(
        [
            "canister",
            "--network",
            network(),
            "call",
            userIndex,
            "publish_bot",
            `(record { bot_id = principal "${botId}" })`,
        ],
        { stdio: ["ignore", "pipe", "inherit"] },
    );
    // Success's Candid hash: dfx can't name the variant without the interface
    if (!/variant \{ (Success|2_241_809_827) \}/.test(answer)) {
        throw new Error(`Publishing bot ${botId}: ${answer}`);
    }
}
