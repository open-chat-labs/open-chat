import { expect } from "@playwright/test";
import { CHAT_LEDGER, ownReplica, sendChat, sendIcp } from "../replica/replica.mjs";
import type { User } from "./users";

/** The ICP ledger, on the local replica as on mainnet. */
export const ICP_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";

/**
 * Gives `user` `icp` of the suite's replica's test ICP, sent to their wallet from the replica's own
 * dfx identity. Only on the suite's replica: a developer's own replica's ICP is left alone.
 */
export async function fundIcp(user: User, icp: number): Promise<void> {
    if (!ownReplica) throw new Error("Funding a user needs the suite's own replica (npm run seed)");
    const account = await user.page.evaluate(
        async () => (await window.__ocTest!.client.getCurrentUser()).cryptoAccount!,
    );
    sendIcp(account, icp);
}

/** Gives `user` `chat` whole CHAT of the suite's replica's test CHAT, as `fundIcp` does ICP. */
export async function fundChat(user: User, chat: number): Promise<void> {
    if (!ownReplica) throw new Error("Funding a user needs the suite's own replica (npm run seed)");
    const principal = await user.page.evaluate(() => window.__ocTest!.client.OcIdentityPrincipal);
    sendChat(principal, BigInt(chat) * 100_000_000n);
}

/** `user`'s ICP balance in e8s, fetched afresh. */
export function icpBalance(user: User): Promise<bigint> {
    return balanceOf(user, ICP_LEDGER);
}

/** `user`'s CHAT balance in e8s, fetched afresh. */
export function chatBalance(user: User): Promise<bigint> {
    return balanceOf(user, CHAT_LEDGER);
}

async function balanceOf(user: User, ledger: string): Promise<bigint> {
    // a page just opened has no client yet
    await user.page.waitForFunction(() => window.__ocTest !== undefined);
    const e8s = await user.page.evaluate(
        async (ledger) =>
            (await window.__ocTest!.client.refreshAccountBalance(ledger, false))?.toString(),
        ledger,
    );
    if (e8s === undefined) throw new Error(`couldn't read the balance on ${ledger}`);
    return BigInt(e8s);
}

/** Send crypto: a dialog in v3 desktop, a pushed screen in v3 mobile. */
export function sendCrypto(user: User) {
    return user.tree === "mobile"
        ? user.page.getByRole("region", { name: "Send crypto" })
        : user.page.getByRole("dialog", { name: "Send crypto" });
}

export async function openSendCrypto(user: User) {
    // a thread is pushed over its chat, whose composer stays under it (inert): the top one is last
    await user.page.getByRole("button", { name: "Add to message" }).last().click();
    if (user.tree === "mobile") {
        await user.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Send crypto" })
            .click();
    } else {
        await user.page.getByRole("menuitem", { name: "Send crypto" }).click();
    }
    await expect(sendCrypto(user).getByRole("textbox", { name: "Amount" })).toBeVisible();
}

// Send crypto asks once more before attaching: transfers can't be reversed (#10813). v3 mobile's
// button says what it attaches
export async function attachTransfer(user: User, icp: string) {
    await sendCrypto(user).getByRole("textbox", { name: "Amount" }).fill(icp);
    await sendCrypto(user)
        .getByRole("button", {
            name: user.tree === "mobile" ? /^Attach [\d.]+ ICP for / : "Attach",
        })
        .click();
    await user.page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(sendCrypto(user)).toBeHidden();
}

/** Sets `user`'s PIN, through their client. Payments ask for it from then on. */
export async function setPin(user: User, pin: string): Promise<void> {
    const outcome = await user.page.evaluate(
        (pin) => window.__ocTest!.client.setPinNumber({ kind: "no_verification" }, pin),
        pin,
    );
    expect(outcome.kind).toBe("success");
}

/** Types `pin` where a payment asks for `user`'s PIN. */
export async function enterPin(user: User, pin: string) {
    // v3 web's says "Enter your pin number"
    const prompt = user.page.getByRole("dialog", { name: /^Enter your pin/i });
    await expect(prompt).toBeVisible();
    if (user.tree === "desktop") await prompt.locator("input").first().click();
    await user.page.keyboard.type(pin, { delay: 50 });
    await expect(prompt).toBeHidden();
}

/** Buys `user` a month of Diamond with their ICP, through their client. Returns its price in e8s. */
export async function buyMonth({ page }: User): Promise<bigint> {
    return page.evaluate(async (ledger) => {
        const client = window.__ocTest!.client;
        const fees = (await client.diamondMembershipFees()).find((f) => f.token === "ICP")!;
        const bought = await client.payForDiamondMembership(
            ledger,
            "one_month",
            false,
            fees.oneMonth,
        );
        if (bought.kind !== "success") throw new Error(JSON.stringify(bought));
        return fees.oneMonth;
    }, ICP_LEDGER);
}

/**
 * Prices ICP at $2 and CHAT at $0.10 in `user`'s pages from their next load on, standing in for
 * OpenChat's price service, which is on the internet. Returns what takes them off again, for a person
 * other tests share.
 */
export async function fixPrices({ context }: User): Promise<() => Promise<void>> {
    const service = "**/v1/prices";
    await context.route(service, (route) =>
        route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json: {
                prices: { [ICP_LEDGER]: { usd: 2 }, [CHAT_LEDGER]: { usd: 0.1 } },
                coins: {},
                sources: {},
            },
        }),
    );
    return () => context.unroute(service);
}
