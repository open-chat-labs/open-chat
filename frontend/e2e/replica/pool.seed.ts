import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { freshUsername, newUser, passkeyOf, signUp, userIdOf, type User } from "../fixtures/users";
import { replicaDir, replicaPort } from "./replica.mjs";

// One sign-up per pool user, each saved as <i>.json: { username, userId, passkey, diamond }. The
// first OC_E2E_DIAMOND_COUNT are made Diamond members: public groups and communities need one.
const size = Number(process.env.OC_E2E_POOL_SIZE);
const diamonds = Number(process.env.OC_E2E_DIAMOND_COUNT);
const poolDir = process.env.OC_E2E_POOL_DIR!;
const ICP_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";

/**
 * Makes `user` a lifetime Diamond member: sends their wallet the price in test ICP from the
 * replica's own identity (the NNS install gave it the ledger's ICP), then pays from it in the app.
 * Lifetime, so a snapshot's members don't lapse.
 */
async function makeDiamond(user: User) {
    const { account, price } = await user.page.evaluate(async () => {
        const client = window.__ocTest!.client;
        const me = await client.getCurrentUser();
        const fees = await client.diamondMembershipFees();
        const icp = fees.find((f) => f.token === "ICP")!;
        return { account: me.cryptoAccount!, price: icp.lifetime.toString() };
    });
    // the price and the transfer fee, with room to spare
    const icp = (Number(BigInt(price)) / 1e8 + 1).toFixed(8);
    execFileSync(
        "dfx",
        [
            "ledger",
            "--network",
            `http://127.0.0.1:${replicaPort}`,
            "transfer",
            account,
            "--amount",
            icp,
            "--memo",
            "0",
        ],
        { cwd: replicaDir, stdio: ["ignore", "ignore", "inherit"] },
    );
    const paid = await user.page.evaluate(
        async ({ ledger, price }) =>
            (
                await window.__ocTest!.client.payForDiamondMembership(
                    ledger,
                    "lifetime",
                    false,
                    BigInt(price),
                )
            ).kind,
        { ledger: ICP_LEDGER, price },
    );
    expect(paid, "paying for Diamond").toBe("success");
}

for (let i = 0; i < size; i++) {
    test(`pool user ${i}`, async ({ browser }) => {
        const options = {
            baseURL: test.info().project.use.baseURL,
            viewport: { width: 1400, height: 900 },
        };
        const user = await newUser(browser, options, `pool${i}`, "desktop");
        const username = freshUsername("pool");
        await signUp(user, username);
        const userId = await userIdOf(user);
        const passkey = await passkeyOf(user);
        const diamond = i < diamonds;
        if (diamond) await makeDiamond(user);
        writeFileSync(
            path.join(poolDir, `${i}.json`),
            JSON.stringify({ username, userId, passkey, diamond }),
        );
        await user.context.close();
    });
}
