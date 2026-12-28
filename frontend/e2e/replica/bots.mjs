// The seed's bots: sample canister bots from the bot SDK's repo (open-chat-bots, beside this
// checkout), installed on the e2e network so they're in the snapshot. Each is registered by a pool
// user (pool.seed.ts) and then published by the suite's identity, which the local install made
// OpenChat's governance principal, so every user is offered it, as a published bot is.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { IDENTITY, canisterId, icp, icpEnv, repoRoot, replicaPort } from "./replica.mjs";

/** The bot SDK's Rust workspace, where its sample canister bots are built. */
export const botsDir =
    process.env.OC_E2E_BOTS_DIR ?? path.resolve(repoRoot, "..", "open-chat-bots", "rs");

/** The sample bots the seed installs: the dfx canister name, and the name it's registered as. */
export const SAMPLE_BOTS = [{ canister: "echo_bot", name: "EchoBot" }];

/** OpenChat's public key, which a bot checks the JWTs OpenChat sends it against. */
async function ocPublicKey() {
    const url = `http://${canisterId("user_index")}.raw.localhost:${replicaPort}/metrics`;
    const metrics = await (await fetch(url)).json();
    if (!metrics.oc_public_key) throw new Error(`No oc_public_key in ${url}`);
    return metrics.oc_public_key;
}

/**
 * Builds and installs the sample bots on the running e2e network, returning `{ name: canisterId }`.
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
        // the bot SDK's repo is a dfx project, and dfx builds it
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

        // The network's cycles are the anonymous identity's, which pays for the canister and
        // hands it to the suite's
        const owner = execFileSync("icp", ["identity", "principal", "--identity", IDENTITY], {
            env: icpEnv,
            encoding: "utf8",
        }).trim();
        const id = icp(
            [
                "canister",
                "create",
                "--detached",
                "--quiet",
                "--cycles",
                "100t",
                "--controller",
                owner,
            ],
            "anonymous",
        ).trim();
        icp([
            "canister",
            "install",
            id,
            "--wasm",
            wasm,
            "--args",
            `(record { oc_public_key = ${JSON.stringify(key)} })`,
            "--yes",
        ]);
        installed[name] = id;
        console.log(`Installed ${name}: ${id}`);
    }
    return installed;
}

/** A bot's endpoint on the e2e network. */
export function botEndpoint(bot) {
    return `http://${bot}.raw.localhost:${replicaPort}`;
}

/**
 * The user ids OpenChat registered the bots under (not their canisters'), from user_index's
 * `bot_updates`, by name: `{ name: botId }`. The answer comes without field names, as user_index
 * doesn't publish its interface, so they're matched by their Candid hashes: `id` 23_515, `name`
 * 1_224_700_491.
 */
export function registeredBotIds(names) {
    const answer = icp([
        "canister",
        "call",
        canisterId("user_index"),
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
 * principal (the suite's identity). Throws unless user_index says it did.
 */
export function publishBot(botId) {
    const answer = icp([
        "canister",
        "call",
        canisterId("user_index"),
        "publish_bot",
        `(record { bot_id = principal "${botId}" })`,
    ]);
    // Success's Candid hash: the variant can't be named without the interface
    if (!/variant \{ (Success|2_241_809_827) \}/.test(answer)) {
        throw new Error(`Publishing bot ${botId}: ${answer}`);
    }
}
