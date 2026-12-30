import type { Locator, Page } from "@playwright/test";
import { failAddressBook } from "../fixtures/addressBook";
import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, messageAction, messageRow, sendText } from "../fixtures/messages";
import {
    askedWithdrawals,
    CKSOL_LEDGER,
    expectAddress,
    expectNetwork,
    openWalletSend,
    PIN_INCORRECT,
    pickChain,
    sendToAddress,
    sendWithNoTime,
    stubMinters,
    USDC_LEDGER,
} from "../fixtures/minters";
import {
    buyMonth,
    attachTransfer,
    chatBalance,
    enterPin,
    fundChat,
    fundIcp,
    icpBalance,
    ICP_LEDGER,
    openSendCrypto,
    sendCrypto,
    setPin,
} from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { sendPrize } from "../fixtures/prizes";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { postSwapOffer } from "../fixtures/swaps";
import { userIdOf, type User } from "../fixtures/users";

// Tips, prizes, Send crypto and Diamond (#10550 phase 3). The money moves on the suite's replica,
// in its test ICP (fixtures/money.ts). v3 mobile can't buy Diamond yet, so that's desktop's. Send
// crypto and Prize are dialogs in v3 desktop and pushed screens in v3 mobile (N9, #10376); a tip is
// a dialog in v3 desktop and a sheet in v3 mobile (#10836).

/** The backend's code for a frozen chat (ErrorCode.ChatFrozen). */
const CHAT_FROZEN = 233;

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

test("a tip reaches the message's author, shown on the message and in their wallet", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    await fundIcp(a, 1);
    const groupId = await groupOfTwo(a, b, idB, unique("tips"));
    const text = unique("tip me");
    await openGroup(b, groupId);
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    const before = await icpBalance(b);

    await messageAction(a, text, "tip");
    const dialog = a.page.getByRole("dialog", { name: "Tip" });
    await dialog.getByRole("textbox", { name: "Amount" }).fill("0.1");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();

    await expect(messageRow(b, text)).toContainText(/0\.10?\s*ICP/);
    await expect.poll(() => icpBalance(b)).toBe(before + 10_000_000n);
});

test("a prize made in the builder can be claimed by the group's member", async ({ pair }) => {
    const { a, b, idB } = pair;
    await fundIcp(a, 2);
    const groupId = await groupOfTwo(a, b, idB, unique("prizes"));
    await openGroup(a, groupId);
    const before = await icpBalance(b);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    if (a.tree === "mobile") {
        await a.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Prize" })
            .click();
        const builder = a.page.getByRole("region", { name: "Prize" });
        // the button says all of what's attached (#11082)
        await builder.getByRole("textbox", { name: "Total prize" }).fill("1.2345678");
        await expect(
            builder.getByRole("button", { name: "Attach 1.2345678 ICP prize" }),
        ).toBeVisible();
        await builder.getByRole("textbox", { name: "Total prize" }).fill("0.5");
        // one winner, so the whole prize is B's (it starts at 20)
        await builder.getByRole("textbox", { name: "Number of winners" }).fill("1");
        await builder.getByRole("button", { name: /^Attach 0\.50? ICP prize$/ }).click();
        await expect(builder).toBeHidden();
        // N9 invariant 5: the chip's Edit opens the prize with what it holds
        await a.page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect(builder.getByRole("textbox", { name: "Total prize" })).toHaveValue(/^0\.50?$/);
        await expect(builder.getByRole("textbox", { name: "Number of winners" })).toHaveValue("1");
        await builder.getByRole("button", { name: "Back" }).click();
        await expect(builder).toBeHidden();
    } else {
        await a.page.getByRole("menuitem", { name: "Prize message" }).click();
        const builder = a.page.getByRole("dialog", { name: "Create a prize" });
        const amount = builder.getByRole("textbox", { name: "Total prize amount" });
        // #10907: Max and its fees come to the whole balance (5%, and 20 winners' transfer fees,
        // the fund's own and its approval's), and it's the max the not-enough message gives
        const balance = Number(await icpBalance(a)) / 1e8;
        await builder.getByRole("button", { name: "Max", exact: true }).click();
        await expect(builder.getByRole("button", { name: "Attach prize" })).toBeEnabled();
        const max = Number(await amount.inputValue());
        expect(max * 1.05 + 22 * 0.0001).toBeCloseTo(balance, 6);
        await amount.fill("1000000");
        const refused = builder.getByText(/Not enough ICP \(max [\d.]+ after fees\)/).first();
        const shown = /max ([\d.]+)/.exec((await refused.textContent()) ?? "")?.[1];
        // the message shows as few as two decimals, rounded down
        expect(Number(shown)).toBeCloseTo(max, 1);
        await amount.fill("0.5");
        // one winner, so the whole prize is B's (it starts at 20, in random amounts)
        await builder.getByRole("button", { name: /^Winners/ }).click();
        await builder.getByLabel("Number of winners").fill("1");
        await builder.getByRole("button", { name: "Attach prize" }).click();
    }
    // N9 invariant 4: attaching funded nothing; the composer's Send does
    await a.page.getByRole("button", { name: "Send message" }).click();

    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Claim prize" }).click();
    await expect(b.page.getByText("You won").first()).toBeVisible();
    await expect.poll(() => icpBalance(b)).toBe(before + 50_000_000n);
});

test("someone who buys Diamond with ICP becomes a Diamond member @desktop-only", async ({
    users,
}) => {
    // their own person: a purchase can't be undone
    const buyer = await users.signedIn("buyer");
    await fundIcp(buyer, 100);
    // the rail's own-profile button, then Profile's Diamond row
    await buyer.page.goto("/");
    await buyer.page.getByRole("button", { name: new RegExp(`@${buyer.username}$`) }).click();
    await buyer.page.getByRole("button", { name: /^Diamond/ }).click();

    // what it gives beside the free plan, and only where they differ if asked
    const comparison = buyer.page.getByRole("dialog").last();
    await expect(comparison.getByText("Text messages")).toBeVisible();
    await comparison.getByRole("button", { name: "What’s different" }).click();
    await expect(comparison.getByText("Text messages")).toHaveCount(0);
    await expect(comparison.getByText("Create communities")).toBeVisible();

    await buyer.page.getByRole("button", { name: "Upgrade to Diamond" }).click();
    for (const plan of ["Three months", "One year", "Lifetime"]) {
        await expect(
            buyer.page.getByRole("button", { name: new RegExp(`^${plan}`) }),
        ).toBeVisible();
    }
    // once the wallet's ICP is in: until then the plan says how much more it needs, and does nothing
    await buyer.page.getByRole("button", { name: /^One month Until/ }).click();
    await buyer.page.getByRole("button", { name: /^Confirm 1 month membership/ }).click();

    await expect(buyer.page.getByText(/^Diamond until/).first()).toBeVisible();
    // it renews itself unless that's turned off
    expect(await diamondStatus(buyer)).toMatchObject({ kind: "active", subscription: "one_month" });
});

test("Diamond paid in CHAT waits for the balance and the PIN, charges its price once, and works at once without renewing @desktop-only", async ({
    users,
    pair,
}) => {
    // their own person: they have a PIN, and Diamond, from here on
    const buyer = await users.signedIn("chatbuyer");
    const { page } = buyer;
    await setPin(buyer, "123456");
    // a new group doesn't take swap offers by default; a DM does
    await openWrittenChat(buyer, pair.b, (await userIdOf(buyer))!, pair.idB);

    await page.getByRole("button", { name: new RegExp(`@${buyer.username}$`) }).click();
    await page.getByRole("button", { name: /^Diamond/ }).click();
    await page.getByRole("button", { name: "Upgrade to Diamond" }).click();
    await page.getByRole("button", { name: /^ICP .*available/ }).click();
    await page.getByRole("button", { name: /^CHAT CHAT/ }).click();

    // with nothing in the wallet no plan can be picked: it says how much more it needs
    const month = page.getByRole("button", { name: /^One month/ });
    await expect(month).toContainText(/Need 2\.\d+ CHAT more/);
    await month.click();
    await expect(page.getByText("Confirm payment")).toHaveCount(0);
    await page.getByRole("button", { name: "Top up", exact: true }).click();
    await expect(page.getByText(/^Send CHAT to your account address/)).toBeVisible();
    await fundChat(buyer, 10);
    await page.getByRole("button", { name: "Refresh CHAT balance" }).click();
    await expect(month).toContainText("Until");
    const before = 1_000_000_000n;

    await month.click();
    await page.getByRole("switch", { name: "Auto-renew" }).click();
    const confirm = page.getByRole("button", { name: "Confirm 1 month membership" });
    // the PIN given up buys nothing
    await confirm.click();
    const prompt = page.getByRole("dialog", { name: /^Enter your pin/i });
    await expect(prompt).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(prompt).toBeHidden();
    expect(await chatBalance(buyer)).toBe(before);
    expect(await diamondStatus(buyer)).toMatchObject({ kind: "inactive" });

    await confirm.click();
    await enterPin(buyer, "123456");
    await expect(page.getByText(/^Diamond until/).first()).toBeVisible();
    // the backend's price in CHAT, 2, and the fee for approving it
    await expect.poll(() => chatBalance(buyer)).toBe(before - 200_000_000n - 100_000n);
    expect(await diamondStatus(buyer)).toMatchObject({ kind: "active", subscription: "disabled" });

    // a swap offer needs Diamond: the same page, not reloaded, now has its builder
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(async () => {
        if ((await page.getByRole("dialog").count()) > 0) await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 1_000 });
    }).toPass();
    await page.getByRole("button", { name: "Add to message" }).click();
    await page.getByRole("menuitem", { name: "Swap crypto" }).click();
    await expect(page.getByRole("dialog", { name: "Create swap offer" })).toBeVisible();
});

test("the /diamond page compares Diamond with the free plan, and its Upgrade opens the plans' dialog @desktop-only", async ({
    pair,
}) => {
    const { page } = pair.b; // not a Diamond member
    await page.goto("/diamond");
    await expect(page.getByText("Create communities")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // the page takes them for a guest, who has to sign in first, until the app has their session
    await expect(page.getByRole("link", { name: "Open OpenChat" })).toBeVisible();
    await page.getByRole("button", { name: "Upgrade to Diamond" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Upgrade to Diamond" }).click();
    await expect(page.getByRole("dialog").getByText("MEMBERSHIP DURATION")).toBeVisible();
});

test("the You tab's Diamond screen says whether you're a member, and until when @mobile-only", async ({
    users,
    pair,
}) => {
    const openDiamond = async ({ page }: User, status: string) => {
        await page.goto("/profile_summary");
        await page.getByRole("button", { name: `Diamond membership ${status}` }).click();
        await expect(page.getByText("What you get")).toBeVisible();
    };
    await openDiamond(pair.a, "Lifetime");
    await expect(pair.a.page.getByText("Never expires")).toBeVisible();

    // their own person: a purchase can't be undone
    const member = await users.signedIn("monthly");
    const { page } = member;
    await openDiamond(member, "Not a member");
    await expect(page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
    await fundIcp(member, 1);
    await buyMonth(member);
    await page.goto("/");
    await expect.poll(() => diamondEnds(member)).toBeDefined();
    const ends = (await diamondEnds(member))!;
    await openDiamond(member, "Active");
    const year = new Date(ends).getFullYear();
    await expect(page.getByText(new RegExp(`^Until .*${year}`))).toBeVisible();
    await expect(page.getByRole("button", { name: "Extend Diamond" })).toBeVisible();
});

/**
 * Opens `a`'s direct chat with `idB`, once `b` has written in it and `a`'s device has it. Opened
 * before that, the app goes to it again once it has looked `b` up, which closes a builder open by then.
 */
async function openWrittenChat(a: User, b: User, idA: string, idB: string) {
    await openDirectChat(b, idA);
    const hello = unique("hello");
    await sendText(b, hello);
    await openDirectChat(a, idB);
    await expectMessage(a, hello);
    await a.page.reload();
    await expectMessage(a, hello);
}

/** A swap offer's `builder` won't take under ten fees, nor a unit more than `held` less its three. */
async function refusesOver({ page, tree }: User, builder: Locator, held: bigint) {
    const offer = builder.getByRole("textbox", { name: "You offer" });
    const attach = builder.getByRole("button", { name: /^(Attach offer|Not enough|At least)/ });
    const icp = (e8s: bigint) => `${e8s / 10n ** 8n}.${String(e8s % 10n ** 8n).padStart(8, "0")}`;
    const most = held - 30_000n;
    await offer.fill(icp(most));
    await expect(attach).toBeEnabled();
    for (const amount of [icp(most + 1n), "0.00099999"]) {
        await offer.fill(amount);
        await expect(attach).toBeDisabled();
    }
    // pressed all the same, nothing's asked for: a phone's Confirm, or desktop's dialog in its place
    await attach.click({ force: true });
    await expect(
        tree === "mobile"
            ? page.getByRole("button", { name: "Confirm", exact: true })
            : page.getByRole("dialog", { name: "Make swap offer" }),
    ).toHaveCount(0);
    await expect(builder).toBeVisible();
}

// N9 (#10376): A is a Diamond member (fixtures/pair), so can make one. Invariant 4: attaching takes
// nothing; Send locks what's offered and its fees (two deposit fees and the approval's)
test("a swap offer made in the builder takes what's offered, with its fees, once it's sent", async ({
    pair,
}) => {
    // a new group doesn't take swap offers by default; a DM does
    const { a, b, idA, idB } = pair;
    await fundIcp(a, 2);
    await openWrittenChat(a, b, idA, idB);
    // the funds reach the ledger before the balance is read
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(0n);
    const before = await icpBalance(a);

    const takes = a.page.getByText(/\b0\.5003 ICP \(includes 3 transaction fees\)/);
    await a.page.getByRole("button", { name: "Add to message" }).click();
    if (a.tree === "mobile") {
        await a.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Swap" })
            .click();
        const builder = a.page.getByRole("region", { name: "Swap offer" });
        await builder.getByRole("textbox", { name: "You want" }).fill("10");
        await refusesOver(a, builder, before);
        await builder.getByRole("textbox", { name: "You offer" }).fill("0.5");
        await builder.getByRole("button", { name: "Attach offer" }).click();
        // it locks the tokens offered: asked first, with what it takes
        await expect(takes).toBeVisible();
        await a.page.getByRole("button", { name: "Confirm", exact: true }).click();
        await expect(builder).toBeHidden();
        // N9 invariant 5: the chip's Edit opens the offer with what it holds
        await a.page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect(builder.getByRole("textbox", { name: "You offer" })).toHaveValue(/^0\.50?$/);
        await expect(builder.getByRole("textbox", { name: "You want" })).toHaveValue(/^10(\.0+)?$/);
        await builder.getByRole("button", { name: "Back" }).click();
        await expect(builder).toBeHidden();
    } else {
        await a.page.getByRole("menuitem", { name: "Swap crypto" }).click();
        const builder = a.page.getByRole("dialog", { name: "Create swap offer" });
        // a share of the balance, less the fees, instead of typing an amount
        const offered = builder.getByRole("textbox", { name: "You offer" });
        await builder.getByRole("button", { name: "Max", exact: true }).click();
        const offeredE8s = async () => {
            const [whole, fraction = ""] = (await offered.inputValue()).split(".");
            return BigInt(whole + fraction.padEnd(8, "0"));
        };
        const most = before - 30_000n;
        await expect.poll(offeredE8s).toBe(most);
        for (const share of [25n, 50n, 75n]) {
            await builder.getByRole("button", { name: `${share}%`, exact: true }).click();
            // rounded down to the four decimals ICP is shown with
            const exact = (most * share) / 100n;
            await expect.poll(offeredE8s).toBe(exact - (exact % 10_000n));
        }
        await builder.getByRole("textbox", { name: "You want" }).fill("10");
        await refusesOver(a, builder, before);
        await builder.getByRole("textbox", { name: "You offer" }).fill("0.5");
        await builder.getByRole("button", { name: "Attach offer" }).click();
        // it locks the tokens offered: asked first, in the builder's place, with what it takes
        await expect(takes).toBeVisible();
        await a.page.getByRole("button", { name: "Attach offer" }).click();
    }
    expect(await icpBalance(a)).toBe(before);
    await a.page.getByRole("button", { name: "Send message" }).click();

    await expect.poll(() => icpBalance(a)).toBe(before - 50_000_000n - 30_000n);
});

test("ICP sent in a direct chat reaches the other person's wallet", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    await fundIcp(a, 1);
    await openDirectChat(b, idA);
    await sendText(b, unique("hello"));
    await openDirectChat(a, idB);
    const before = await icpBalance(b);

    await openSendCrypto(a);
    if (a.tree === "mobile") {
        // the button says all of what's attached, and so does what's confirmed (#11082)
        await sendCrypto(a).getByRole("textbox", { name: "Amount" }).fill("0.12345678");
        await sendCrypto(a)
            .getByRole("button", { name: /^Attach 0\.12345678 ICP for / })
            .click();
        const confirm = a.page.getByRole("alertdialog");
        await expect(confirm).toContainText("0.12345678 ICP");
        await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
    }
    await attachTransfer(a, "0.2");
    if (a.tree === "mobile") {
        // back in the chat, the attach panel has gone; N9 invariant 5: the chip's Edit opens the
        // transfer with what it holds
        await expect(a.page.getByRole("group", { name: "Attach" })).toBeHidden();
        await a.page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect(sendCrypto(a).getByRole("textbox", { name: "Amount" })).toHaveValue(
            /^0\.20?$/,
        );
        await sendCrypto(a).getByRole("button", { name: "Back" }).click();
        await expect(sendCrypto(a)).toBeHidden();
    }
    // N9 invariant 4: attaching sent nothing; the composer's Send does
    expect(await icpBalance(b)).toBe(before);
    await a.page.getByRole("button", { name: "Send message" }).click();

    await expect.poll(() => icpBalance(b)).toBe(before + 20_000_000n);
});

// #11232 invariant 1: the builder reads the balance as it opens, and again on its Refresh. The app
// last knew of none
test(
    "ICP that arrives while the app is open can be used in Send crypto",
    { tag: "@desktop-only" },
    async ({ pair, users }) => {
        const user = await users.signedIn("just funded");
        const { idA } = pair;
        await openDirectChat(user, idA);
        await user.page.getByRole("button", { name: "Add to message" }).last().click();
        await user.page.getByRole("menuitem", { name: "Send crypto" }).click();
        const refresh = user.page.getByRole("button", { name: "Refresh balances" });
        await expect(refresh).toBeVisible();

        await fundIcp(user, 3);
        // the empty state takes no Refresh while the last one is still on the other tokens
        await expect(async () => {
            await refresh.click({ timeout: 5_000 });
            await expect(
                sendCrypto(user)
                    .getByText(/\b3(\.0+)? ICP/)
                    .first(),
            ).toBeVisible({
                timeout: 5_000,
            });
        }).toPass({ timeout: 60_000 });

        // and what arrives next is there on opening it again, without Refresh
        await sendCrypto(user).getByRole("button", { name: "Close" }).click();
        await expect(sendCrypto(user)).toBeHidden();
        await fundIcp(user, 2);
        await openSendCrypto(user);
        await expect(
            sendCrypto(user)
                .getByText(/\b5(\.0+)? ICP/)
                .first(),
        ).toBeVisible();
    },
);

test("ICP sent to someone's wallet shows in it", async ({ users }) => {
    // their own person, so the balance is just what's sent here
    const user = await users.signedIn("holder");
    await fundIcp(user, 3);
    await user.page.goto("/wallet");
    // the ICP row, holding the amount as its own text (its value and rate run into it otherwise)
    const row = user.page.getByRole("button", { name: /ICP/ }).first();
    await expect(row.getByText("3", { exact: true })).toBeVisible();
});

test("Refresh in the wallet brings in ICP that's arrived since, for every token or just one", async ({
    users,
}) => {
    const user = await users.signedIn("refresher");
    const { page, tree } = user;
    await fundIcp(user, 3);
    await page.goto("/wallet");
    const row = page.getByRole("button", { name: /ICP/ }).first();
    await expect(row.getByText("3", { exact: true })).toBeVisible();

    await fundIcp(user, 2);
    await page.getByRole("button", { name: "Refresh balances" }).click();
    await expect(row.getByText("5", { exact: true })).toBeVisible();

    await fundIcp(user, 1);
    const refreshOne = page.getByRole("menuitem", { name: "Refresh balance" });
    if (tree === "mobile") {
        await row.click();
        await page.getByRole("button", { name: "Token options" }).click();
        await refreshOne.click();
        await page.getByRole("button", { name: "Back" }).last().click();
        await expect(row.getByText("6", { exact: true })).toBeVisible();
    } else {
        // the panel takes no Refresh while the last one is still on its other tokens
        await expect(async () => {
            await row.click({ button: "right" });
            await refreshOne.click();
            await expect(row.getByText("6", { exact: true })).toBeVisible({ timeout: 5_000 });
        }).toPass();
    }
});

test("an address just sent to can be saved by name, as it was sent to", async ({ users }) => {
    const user = await users.signedIn("saver");
    const { page, tree } = user;
    await fundIcp(user, 1);
    // the anonymous principal's account, no one's
    const address = "1c7a48ba6a562aa9eaa2481a9049cdf0433b9738c992d698c31d8abf89cadc79";
    const name = unique("Cold");
    await page.goto(`/wallet/send?token=${ICP_LEDGER}`);
    await sendToAddress(user, address);

    if (tree === "mobile") {
        await page.getByRole("textbox", { name: "Amount" }).fill("0.1");
        await page.getByRole("button", { name: /^Send 0\.10? ICP/ }).click();
        await page.getByRole("button", { name: "Save address" }).click();
        const sheet = page.getByRole("dialog", { name: "Save address" });
        await sheet.getByRole("textbox", { name: "Name" }).fill(name);
        await sheet.getByRole("button", { name: "Save", exact: true }).click();
        await expect(sheet).toBeHidden();
        // saved now: the receipt has nothing more to offer
        await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Save address" })).toBeHidden();
    } else {
        await page.getByRole("textbox", { name: "Amount" }).fill("0.1");
        await page.getByRole("button", { name: /^Send 0\.10? ICP/ }).click();
        await page.getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: "Save address" }).click();
        await page.getByPlaceholder(/^Internet Computer recip/).fill(name);
        await page.getByRole("button", { name: "Save recipient" }).click();
        await expect(page.getByText(name)).toBeVisible();
    }

    const saved = await page.evaluate(() => window.__ocTest!.client.loadSavedCryptoAccounts());
    expect(saved).toEqual([{ name, account: address }]);
});

// The load of the address book fails in the page (fixtures/addressBook.ts). The rest is real.
test("an address sent to isn't offered for saving when the address book didn't load", async ({
    users,
}) => {
    const user = await users.signedIn("unloaded");
    const { page, tree } = user;
    await fundIcp(user, 1);
    const saved = {
        name: unique("Cold"),
        account: "1c7a48ba6a562aa9eaa2481a9049cdf0433b9738c992d698c31d8abf89cadc79",
    };
    const stored = await page.evaluate((a) => window.__ocTest!.client.saveCryptoAccount(a), saved);
    expect(stored.kind).toBe("success");
    await failAddressBook(user);

    await page.goto(`/wallet/send?token=${ICP_LEDGER}`);
    await sendToAddress(user, saved.account);
    await page.getByRole("textbox", { name: "Amount" }).fill("0.1");
    await page.getByRole("button", { name: /^Send 0\.10? ICP/ }).click();
    const done = page.getByRole("button", { name: "Done" });
    if (tree === "mobile") {
        await expect(done).toBeVisible();
    } else {
        await done.click();
        // the toast's button, which is Save address for an address that isn't saved
        await expect(page.getByRole("button", { name: "View", exact: true })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Save address" })).toBeHidden();
});

// The withdrawal itself is a stub: it's recorded where the app asks for it, and nothing reaches a
// canister or a chain (fixtures/minters.ts). What's shown is that the app asks for what's on screen.
test("SOL to a Solana address asks for that address and amount (withdrawal stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("solana");
    const { page, tree } = user;
    await stubMinters(user);
    const address = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
    // Send's own URL, as a reload opens it: a token held that the wallet doesn't list until its
    // balance is in opens on it, rather than asking which token (#11074)
    await page.goto(`/wallet/send?token=${CKSOL_LEDGER}`);
    await sendToAddress(user, address);
    const amount = page.getByRole("textbox", { name: "Amount" });

    // under the minter's minimum it can't go
    await amount.fill("0.009");
    await expect(
        page.getByText(/(At least|least you can send is) 0\.01 SOL/).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Send 0\.009/ })).toBeHidden();

    await amount.fill("1.2345");
    // the ledger's fee twice (the approval and the transfer), and what the minter takes
    await expectNetwork(user, "Solana", "0.002 SOL");
    await expectAddress(user, address);
    const send = page.getByRole("button", { name: /^Send 1\.2345 SOL/ });
    if (tree === "desktop") await sendWithNoTime(page, send);
    else await send.click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    // the minter has only accepted it: it's on its way, not delivered (#11056)
    if (tree === "mobile") {
        await expect(page.getByText("On its way to the address")).toBeVisible();
    }

    expect(await askedWithdrawals(page)).toEqual([
        { kind: "withdrawSol", address, amount: 1_234_500_000n, pin: undefined },
    ]);
});

test("USDC to an EVM address asks for that address, amount and the chain picked (withdrawal stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("evm");
    const { page, tree } = user;
    await stubMinters(user);
    const address = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
    await openWalletSend(user, "USDC");
    await sendToAddress(user, address);
    const amount = page.getByRole("textbox", { name: "Amount" });

    // over the most oneSec takes it can't go (#11055)
    await amount.fill("50.01");
    await expect(
        page.getByText(/(At most|most you can send is) 50(\.00)? USDC/).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Send 50\.01/ })).toBeHidden();

    // the field takes all six of USDC's decimals, and the button and the receipt say all of what's
    // typed, which is what's sent (#11073, #11423)
    const said = /\b12\.345678 USDC/;
    await amount.fill("12.345678");
    await expectNetwork(user, "Ethereum", "3.02 USDC");
    await pickChain(user, "Base", "Ethereum");
    await expectNetwork(user, "Base", "1.02 USDC");
    await expectAddress(user, address);
    const send = page.getByRole("button", { name: said });
    if (tree === "desktop") await sendWithNoTime(page, send);
    else await send.click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    // the minter has only accepted it: it's on its way, not delivered (#11056)
    if (tree === "mobile") {
        await expect(page.getByText("On its way to the address")).toBeVisible();
    }
    await expect(page.getByText(said).first()).toBeVisible();

    expect(await askedWithdrawals(page)).toEqual([
        {
            kind: "withdrawViaOneSec",
            ledger: USDC_LEDGER,
            tokenSymbol: "USDC",
            chain: "Base",
            address,
            amount: 12_345_678n,
            pin: undefined,
        },
    ]);
});

// #11078: Max sends all that's left after the fees, to the last figure, and says so
test("Max in the wallet's Send says exactly what it sends (withdrawal stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("max");
    const { page } = user;
    await stubMinters(user);
    await openWalletSend(user, "SOL");
    await sendToAddress(user, "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg");
    const max = page.getByRole("button", { name: "Max", exact: true });
    // 100.123456789 SOL less the ledger's fee twice (the approval and the transfer)
    const said = /\b100\.123446789 SOL/;
    await max.click();
    await expect(page.getByRole("button", { name: said })).toBeVisible();

    // its last figure deleted, it's a typed amount: what's left is what would go
    await page.getByRole("textbox", { name: "Amount" }).fill("100.1234");
    await expect(page.getByRole("button", { name: /\b100\.1234 SOL/ })).toBeVisible();

    await max.click();
    await page.getByRole("button", { name: said }).click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await expect(page.getByText(said).first()).toBeVisible();

    expect(await askedWithdrawals(page)).toMatchObject([
        { kind: "withdrawSol", amount: 100_123_446_789n },
    ]);
});

/** Opens mobile's Swap on SOL for USDC (stubbed), and gets a quote for `amount`, its warning confirmed. */
async function quoteSolSwap(user: User, amount: string, swaps?: unknown[][]) {
    const { page } = user;
    await stubMinters(user, swaps);
    // where the user is decides whether they can swap
    await user.context.route("https://api.ip.sb/geoip", (route) =>
        route.fulfill({ json: { country_code: "CH" } }),
    );
    await openWalletSend(user, "SOL", "Swap");
    await page.getByRole("button", { name: "You get", exact: true }).click();
    await page
        .getByRole("dialog", { name: "You get" })
        .getByRole("button", { name: /USDC/ })
        .click();
    await page.getByRole("textbox", { name: "Amount to pay" }).fill(amount);
    await requoteSolSwap(user);
}

async function requoteSolSwap({ page }: User) {
    await page.getByRole("button", { name: "Get quote" }).click();
    // the stand-ins have no dollar price, which is asked about first
    await page.getByRole("checkbox", { name: "I understand, swap anyway" }).check();
}

// #11082: the button and the result say all of what's paid, which is what's swapped
test("Swap says all of what it pays (swap stubbed) @mobile-only", async ({ users }) => {
    const user = await users.signedIn("swapper");
    const { page } = user;
    await quoteSolSwap(user, "1.23456789");
    await page.getByRole("button", { name: /^Swap 1\.23456789 SOL for 50(\.00)? USDC$/ }).click();
    await expect(page.getByText("Swap complete")).toBeVisible();
    await expect(page.getByText(/^1\.23456789 SOL → /)).toBeVisible();

    expect(await askedWithdrawals(page)).toMatchObject([
        { kind: "swapTokens", amount: 1_234_567_890n },
    ]);
});

// the backend's error code (ErrorCode)
const SWAP_FAILED = 325;

// #11216 invariants 1 and 2
test("a swap that fails says why, and on which step, until it's closed (swap stubbed) @mobile-only", async ({
    users,
}) => {
    const user = await users.signedIn("failed-swapper");
    const { page } = user;
    await quoteSolSwap(user, "1", [
        // the PIN is checked before the first step
        [{ kind: "error", code: PIN_INCORRECT }],
        [
            { kind: "swap_step", step: "approve" },
            { kind: "swap_step", step: "swap" },
            { kind: "error", code: SWAP_FAILED },
        ],
    ]);
    const swap = page.getByRole("button", { name: /^Swap 1(\.0+)? SOL for 50(\.00)? USDC$/ });
    const failedStep = page.getByRole("img", { name: "Failed" });

    await swap.click();
    await expect(page.getByText("Pin incorrect - please try again")).toBeVisible();
    await expect(failedStep).toHaveCount(0);
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // the form again, its quote dropped
    await requoteSolSwap(user);
    await swap.click();
    await expect(page.getByText("Swap failed - the exchange rate has changed")).toBeVisible();
    await expect(failedStep).toHaveCount(1);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("button", { name: "Get quote" })).toBeVisible();
});

// #11237: nothing is sent, the exchange's refusal is a stand-in's
test("a swap refused for a wrong PIN says so beside the step it stopped at, until it's left (swap stubbed) @desktop-only", async ({
    users,
}) => {
    const user = await users.signedIn("refused");
    const { page } = user;
    await stubMinters(user, [[{ kind: "error", code: PIN_INCORRECT }]]);
    await user.context.route("https://api.ip.sb/geoip", (route) =>
        route.fulfill({ json: { country_code: "CH" } }),
    );
    await openWalletSend(user, "SOL", "Swap");
    const amount = page.getByRole("textbox", { name: /you pay/i });
    await amount.fill("1.5");
    await page.getByRole("button", { name: "Get quote" }).click();
    // the stand-ins have no dollar price, which is asked about first
    await page.getByRole("switch", { name: "I understand, swap anyway" }).click();
    // the form's, after the wallet panel's own Swap
    await page.getByRole("button", { name: "Swap", exact: true }).last().click();

    await expect(page.getByRole("alert").filter({ hasText: "Pin incorrect" })).toBeVisible();
    await expect(page.getByText("Stopped at step 1 of 3")).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).last().click();
    await expect(amount).toHaveValue("1.5");
    await expect(page.getByRole("button", { name: "Get quote" })).toBeVisible();
});

// #11237: what's sent to a user's id is lost
test("a user's id is refused as an address to send to, saying why @desktop-only", async ({
    users,
}) => {
    const user = await users.signedIn("sender");
    const other = await users.signedIn("not a wallet");
    await stubMinters(user);
    await openWalletSend(user, "USDC");
    await sendToAddress(user, (await userIdOf(other))!);
    await expect(user.page.getByRole("alert")).toContainText(
        "This address is an OpenChat user's ID rather than their wallet",
    );
});

/** Attaches an offer of 0.5 ICP for 10 CHAT, made in the builder, in the direct chat open. */
async function attachSwapOffer({ page, tree }: User) {
    await page.getByRole("button", { name: "Add to message" }).click();
    if (tree === "mobile") {
        const attach = page.getByRole("group", { name: "Attach" });
        await attach.getByRole("button", { name: "Swap" }).click();
        const builder = page.getByRole("region", { name: "Swap offer" });
        await builder.getByRole("textbox", { name: "You offer" }).fill("0.5");
        await builder.getByRole("textbox", { name: "You want" }).fill("10");
        await builder.getByRole("button", { name: "Attach offer" }).click();
        await page.getByRole("button", { name: "Confirm", exact: true }).click();
    } else {
        await page.getByRole("menuitem", { name: "Swap crypto" }).click();
        const builder = page.getByRole("dialog", { name: "Create swap offer" });
        await builder.getByRole("textbox", { name: "You offer" }).fill("0.5");
        await builder.getByRole("textbox", { name: "You want" }).fill("10");
        await builder.getByRole("button", { name: "Attach offer" }).click();
        await page.getByRole("button", { name: "Attach offer" }).click();
    }
}

/**
 * The next message `page` sends reaches the backend, but the app is told at once that it was refused,
 * as it is when a payment goes through and what follows it doesn't. Told later, the chat's update
 * may have brought the message by then, and the app rightly counts it as sent.
 */
async function refuseNextSend(page: Page) {
    await page.evaluate((code) => {
        const { postMessage } = Worker.prototype;
        Worker.prototype.postMessage = function (this: Worker, req, ...rest: unknown[]) {
            postMessage.apply(this, [req, ...rest] as Parameters<typeof postMessage>);
            if (req?.kind !== "sendMessage") return;
            Worker.prototype.postMessage = postMessage;
            const data = {
                kind: "worker_response",
                requestKind: req.kind,
                correlationId: req.correlationId,
                response: [{ kind: "error", code }, req.event.event],
                final: true,
            };
            setTimeout(() => this.onmessage?.(new MessageEvent("message", { data })));
        };
    }, CHAT_FROZEN);
}

// The builder is done once it's attached, so it's Send that fails, after the money is approved. The
// money may have gone, so the app says to check, and lets go of the offer: a second Send can't pay
test("a swap offer that fails to send says so, and sending again doesn't pay twice", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    await fundIcp(a, 2);
    await openWrittenChat(a, b, idA, idB);
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(0n);
    const before = await icpBalance(a);
    const paid = before - 50_000_000n - 30_000n;

    await attachSwapOffer(a);
    const staged = a.page.getByRole("button", { name: "Edit", exact: true });
    await expect(staged).toBeVisible();
    await refuseNextSend(a.page);
    await a.page.getByRole("button", { name: "Send message" }).click();
    await expect(
        a.page.getByText(/Couldn't confirm whether the payment went through\. Check your balance/),
    ).toBeVisible();
    await expect(staged).toBeHidden();
    await expect.poll(() => icpBalance(a)).toBe(paid);

    // what's sent next goes without the offer
    const text = unique("again");
    await sendText(a, text);
    await expectMessage(b, text);
    expect(await icpBalance(a)).toBe(paid);
});

// #11018: the author's own offer has Cancel, anyone else's Accept (both need Diamond members: one to
// make it, one to accept it)
test("a swap offer says what accepting it takes, and its author can cancel it", async ({
    users,
}) => {
    const [a, b] = await Promise.all([
        users.signedIn("a", { diamond: true }),
        users.signedIn("b", { diamond: true }),
    ]);
    const [idA, idB] = await Promise.all([userIdOf(a), userIdOf(b)]);
    await fundIcp(a, 2);
    await openWrittenChat(a, b, idA!, idB!);
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(0n);
    const before = await icpBalance(a);

    await attachSwapOffer(a);
    await a.page.getByRole("button", { name: "Send message" }).click();
    await expect.poll(() => icpBalance(a)).toBe(before - 50_000_000n - 30_000n);

    // b sees what's offered, what's asked and how long is left
    const offer = b.page.getByRole("button", { name: /0\.50?.*ICP/ }).last();
    await expect(offer).toContainText(/\b10(\.0+)?\s*CHAT/);
    await expect(b.page.getByText(/^\s*\d+[dh]\b.* left\s*$/).last()).toBeVisible();

    // b has none of the token asked for: told what the accept takes, with nothing to confirm
    await b.page.getByRole("button", { name: "Accept swap" }).click();
    const accept = b.page.getByRole(b.tree === "mobile" ? "alertdialog" : "dialog", {
        name: "Accept",
    });
    await expect(accept).toContainText(/You need at least 10/);
    const confirm = accept.getByRole("button", { name: "Accept", exact: true });
    if (b.tree === "mobile") await expect(confirm).toHaveCount(0);
    else await expect(confirm).toHaveAttribute("aria-disabled", "true");
    await accept.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(accept).toBeHidden();

    // the card opens the offer's details: a's deposit is in escrow, waiting for a taker
    await offer.click();
    const details = b.page.getByRole("dialog", { name: /^Offer to swap 0\.50? ICP/ });
    await expect(details).toContainText("Waiting to be accepted");

    // a cancels: asked first, then what was offered comes back, less the transfer's fee
    await a.page.getByRole("button", { name: "Cancel offer" }).click();
    const cancel = a.page.getByRole(a.tree === "mobile" ? "alertdialog" : "dialog", {
        name: "Cancel this swap offer?",
    });
    await cancel.getByRole("button", { name: "Cancel offer" }).click();
    await expect(cancel).toBeHidden();
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(before - 100_000n);
    // #11046: the details b has open follow it
    await expect(details).toContainText("Cancelled");
    await b.page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await expect(b.page.getByRole("button", { name: "Accept swap" })).toHaveCount(0);
});

/** a, a Diamond member with ICP to offer, and b, one with CHAT to pay for it, in their chat. */
async function offererAndTaker(users: {
    signedIn(label: string, options?: { diamond?: boolean }): Promise<User>;
}) {
    const [a, b] = await Promise.all([
        users.signedIn("offerer", { diamond: true }),
        users.signedIn("taker", { diamond: true }),
    ]);
    const [idA, idB] = await Promise.all([userIdOf(a), userIdOf(b)]);
    await fundIcp(a, 2);
    await fundChat(b, 5);
    await openDirectChat(b, idA!);
    const hello = unique("hello");
    await sendText(b, hello);
    await openDirectChat(a, idB!);
    await expectMessage(a, hello);
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(0n);
    await expect.poll(() => chatBalance(b)).toBeGreaterThan(0n);
    return { a, b, idB: idB! };
}

// #11046
test("a swap offer cancelled while it's being accepted says so, and one accepted completes in its open details", async ({
    users,
}) => {
    const { a, b, idB } = await offererAndTaker(users);
    const acceptSwap = b.page.getByRole("button", { name: "Accept swap" });
    const accept = b.page.getByRole(b.tree === "mobile" ? "alertdialog" : "dialog", {
        name: "Accept",
    });
    const confirm = accept.getByRole("button", { name: "Accept", exact: true });
    const before = await chatBalance(b);

    await postSwapOffer(a, idB, 60 * 60 * 1000);
    await acceptSwap.click();
    await expect(accept).toContainText("includes 3 transaction fees");
    await a.page.getByRole("button", { name: "Cancel offer" }).click();
    const cancel = a.page.getByRole(a.tree === "mobile" ? "alertdialog" : "dialog", {
        name: "Cancel this swap offer?",
    });
    await cancel.getByRole("button", { name: "Cancel offer" }).click();
    // b's card says it's cancelled, under the question
    await expect(b.page.getByText("Cancelled", { exact: true }).last()).toBeVisible();
    await confirm.click();
    await expect(b.page.getByText("This swap offer has been cancelled").first()).toBeVisible();
    // it stays until it's closed, over a phone's newest message
    await b.page.getByRole("button", { name: "Dismiss" }).click();
    // an achievement toast plays where that one was, and stays for as long as the pointer is on it
    await b.page.mouse.move(0, 0);
    expect(await chatBalance(b)).toBe(before);

    await postSwapOffer(a, idB, 60 * 60 * 1000);
    // the new offer is in a's chat (the cancelled one has no Cancel), and the newest comes first
    await expect(a.page.getByRole("button", { name: "Cancel offer" })).toBeVisible();
    await a.page
        .getByRole("button", { name: /0\.50?.*ICP/ })
        .first()
        .click();
    const details = a.page.getByRole("dialog", { name: /^Offer to swap 0\.50? ICP/ });
    await expect(details).toContainText("Waiting to be accepted");
    await acceptSwap.click();
    await confirm.click();
    await expect(details).toContainText("Completed");
    await expect(details).toContainText(b.username!);
    // the CHAT asked for, two deposit fees and the approval's
    await expect.poll(() => chatBalance(b)).toBe(before - 100_000_000n - 300_000n);

    // and the offer's maker hears of it, whatever they're doing
    await a.page.goto("/notifications");
    await expect(
        a.page.getByRole("button", {
            name: new RegExp(`Your swap offer was accepted by ${b.username}`),
        }),
    ).toBeVisible();
});

// #11046
test("a swap offer left to run out stops offering Accept", async ({ users }) => {
    const { a, b, idB } = await offererAndTaker(users);
    await postSwapOffer(a, idB, 45_000);
    await expect(b.page.getByRole("button", { name: "Accept swap" })).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Accept swap" })).toHaveCount(0, {
        timeout: 60_000,
    });
    await expect(b.page.getByText("Expired", { exact: true }).last()).toBeVisible();
});

// #11026: the payment shows in the chat before the backend answers, so one it refused was taken away
// again without a word, and the composer had let go of it
test("a transfer refused for a wrong PIN says so, and stays in the composer to send again", async ({
    users,
}) => {
    // their own person: the PIN would be asked for in the other tests
    const payer = await users.signedIn("payer");
    const payee = await users.signedIn("payee");
    await fundIcp(payer, 1);
    await openDirectChat(payer, (await userIdOf(payee))!);
    await expect.poll(() => icpBalance(payer)).toBeGreaterThan(0n);
    await setPin(payer, "123456");
    const before = await icpBalance(payee);

    await openSendCrypto(payer);
    await attachTransfer(payer, "0.1");
    const staged = payer.page.getByRole("button", { name: "Edit", exact: true });
    await expect(staged).toBeVisible();
    await payer.page.getByRole("button", { name: "Send message" }).click();
    await enterPin(payer, "654321");

    await expect(payer.page.getByText(/Pin incorrect/i).first()).toBeVisible();
    await expect(staged).toBeVisible();
    expect(await icpBalance(payee)).toBe(before);

    await payer.page.getByRole("button", { name: "Send message" }).click();
    await enterPin(payer, "123456");
    await expect(staged).toBeHidden();
    await expect.poll(() => icpBalance(payee)).toBe(before + 10_000_000n);
});

// The tip's own path through the PIN: the transfer above asks for it on the composer's Send
test("a tip needs the money and the PIN, and pays exactly what was typed once it has both", async ({
    users,
    pair,
}) => {
    const { b } = pair;
    // their own person: the PIN would be asked for in the other tests
    const tipper = await users.signedIn("tipper");
    const { page } = tipper;
    await fundIcp(tipper, 1);
    const groupId = await groupOfTwo(b, tipper, (await userIdOf(tipper))!, unique("pin tips"));
    const text = unique("worth a tip");
    await openGroup(b, groupId);
    await sendText(b, text);
    await expectMessage(tipper, text);
    await expect.poll(() => icpBalance(tipper)).toBe(100_000_000n);
    await setPin(tipper, "123456");
    const before = await icpBalance(b);

    await messageAction(tipper, text, "tip");
    const dialog = page.getByRole("dialog", { name: "Tip" });
    const amount = dialog.getByRole("textbox", { name: "Amount" });
    const send = dialog.getByRole("button", { name: "Send" });
    // Send is off while the balance loads too, so it's on first
    await amount.fill("0.12345678");
    await expect(send).toBeEnabled();
    // two fees of 0.0001, as for Send crypto: 0.9998 is the most there is to tip
    await amount.fill("0.99980001");
    await expect(dialog.getByText("Not enough ICP for this tip and its fee")).toBeVisible();
    await expect(send).toBeDisabled();

    await amount.fill("0.12345678");
    await send.click();
    // given up, it sends nothing, and the tip is still there to send
    const prompt = page.getByRole("dialog", { name: /^Enter your pin/i });
    await expect(prompt).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(prompt).toBeHidden();
    await expect(dialog).toBeVisible();
    await expect(send).toBeEnabled();
    expect(await icpBalance(b)).toBe(before);

    await send.click();
    await enterPin(tipper, "654321");
    await expect(page.getByText(/Pin incorrect/i).first()).toBeVisible();
    // refused, it isn't left showing on the message
    await expect(messageRow(tipper, text)).not.toContainText("ICP");
    expect(await icpBalance(b)).toBe(before);

    // nor does a wrong one lose it
    await send.click();
    await enterPin(tipper, "123456");
    await expect(dialog).toBeHidden();
    await expect.poll(() => icpBalance(b)).toBe(before + 12_345_678n);
});

test("Send crypto won't attach more than the wallet holds after the fees, and Max is all of that", async ({
    users,
    pair,
}) => {
    const { idB, b } = pair;
    // their own person, so the balance is just what's sent here
    const sender = await users.signedIn("all in");
    await fundIcp(sender, 1);
    await openWrittenChat(sender, b, (await userIdOf(sender))!, idB);
    await expect.poll(() => icpBalance(sender)).toBe(100_000_000n);
    const before = await icpBalance(b);

    await openSendCrypto(sender);
    const form = sendCrypto(sender);
    // two fees of 0.0001: the wallet approves the payment, then it's transferred
    await form.getByRole("textbox", { name: "Amount" }).fill("0.99980001");
    const attach = form.getByRole("button", {
        name: sender.tree === "mobile" ? "Not enough ICP" : "Attach",
        exact: true,
    });
    if (sender.tree === "mobile") await expect(attach).toBeDisabled();
    else await expect(attach).toHaveAttribute("aria-disabled", "true");

    await form.getByRole("button", { name: "Max", exact: true }).click();
    await expect(form.getByRole("textbox", { name: "Amount" })).toHaveValue("0.9998");
    await attachTransfer(sender, "0.9998");
    await sender.page.getByRole("button", { name: "Send message" }).click();
    await expect.poll(() => icpBalance(b)).toBe(before + 99_980_000n);
    await expect.poll(() => icpBalance(sender)).toBe(0n);
});

test("a prize split equally pays each winner their share, once each", async ({ users, pair }) => {
    const { a, b, idA, idB } = pair;
    // their own person: a builder starts from the settings last used
    const host = await users.signedIn("host");
    await fundIcp(host, 2);
    const groupId = await createPrivateGroup(host, unique("shared prize"), [idA, idB]);
    for (const winner of [a, b]) {
        await openGroup(winner, groupId);
        await winner.page.getByRole("button", { name: /^Join/ }).first().click();
        await expect(composer(winner)).toBeVisible();
    }
    await openGroup(host, groupId);
    // a third share stays unclaimed, so a claim left on offer is one that could be pressed
    await sendPrize(host, { icp: "0.6", winners: 3 });

    for (const winner of [a, b]) {
        const { page } = winner;
        const before = await icpBalance(winner);
        const claim = page.getByRole("button", { name: "Claim prize" });
        await expect(claim).toBeVisible({ timeout: 60_000 });
        await claim.click();
        await expect(page.getByText("You won").first()).toBeVisible();
        await expect.poll(() => icpBalance(winner)).toBe(before + 20_000_000n);
        // nor is it offered again once the app starts afresh
        await openGroup(winner, groupId);
        await expect(page.getByText("You won").first()).toBeVisible();
        await expect(claim).toHaveCount(0);
    }
    await expect(host.page.getByText("1 of 3 left")).toBeVisible();
});

test("a prize for Diamond members refuses someone who isn't one, and someone its host excluded", async ({
    users,
    pair,
}) => {
    const { a, b, idA, idB, nameA } = pair; // a is a Diamond member, b isn't
    // their own person: a builder starts from the settings last used
    const host = await users.signedIn("choosy");
    await fundIcp(host, 2);
    const groupId = await createPrivateGroup(host, unique("choosy prize"), [idA, idB]);
    for (const member of [a, b]) {
        await openGroup(member, groupId);
        await member.page.getByRole("button", { name: /^Join/ }).first().click();
        await expect(composer(member)).toBeVisible();
    }
    await openGroup(host, groupId);
    await sendPrize(host, { icp: "0.6", winners: 2, diamondOnly: true, exclude: nameA });

    // a group just joined can take a while to hear of what's sent in it
    await expect(b.page.getByText("Requirements not met")).toBeVisible({ timeout: 60_000 });
    // any Diamond, not the lifetime kind: its own words are "Lifetime diamond membership"
    await expect(b.page.getByText("Diamond membership", { exact: true })).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Claim prize" })).toHaveCount(0);

    // only told once they try: nobody can see who's excluded
    const before = await icpBalance(a);
    await a.page.getByRole("button", { name: "Claim prize" }).click();
    await expect(
        a.page.getByText("Sorry you don't meet the requirements to claim this prize.").first(),
    ).toBeVisible();
    expect(await icpBalance(a)).toBe(before);
    await expect(host.page.getByText("2 of 2 left")).toBeVisible();
});

test("someone without Diamond who picks a swap offer is offered Diamond instead", async ({
    pair,
}) => {
    const { idA, b } = pair; // b isn't a Diamond member
    await openDirectChat(b, idA);
    await b.page.getByRole("button", { name: "Add to message" }).click();
    if (b.tree === "mobile") {
        await b.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Swap" })
            .click();
        await expect(b.page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
        await expect(b.page.getByRole("region", { name: "Swap offer" })).toHaveCount(0);
    } else {
        await b.page.getByRole("menuitem", { name: "Swap crypto" }).click();
        await expect(b.page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
        await expect(b.page.getByRole("dialog", { name: "Create swap offer" })).toHaveCount(0);
    }
    // what it's offered for, swaps among them
    for (const perk of [
        /^Groups you can create$/,
        b.tree === "mobile" ? /^Translate messages$/ : /^Translations$/,
        /^P2P swaps$/,
    ]) {
        await expect(b.page.getByText(perk).first()).toBeVisible();
    }
});

/** When `user`'s Diamond ends, in ms: undefined until the app has started, or with no end. */
function diamondEnds({ page }: User): Promise<number | undefined> {
    return page.evaluate(async () => {
        // the client has nobody signed in as it starts
        const user = await window.__ocTest?.client.getCurrentUser().catch(() => undefined);
        const ends = user?.diamondStatus?.expiresAt;
        return ends === undefined ? undefined : Number(ends);
    });
}

/** The user's Diamond membership, as their client has it. */
function diamondStatus({ page }: User) {
    return page.evaluate(
        async () => (await window.__ocTest!.client.getCurrentUser()).diamondStatus,
    );
}

test("extending a month of Diamond charges for one month and moves its end by one, and lifetime can still be bought @desktop-only", async ({
    users,
}) => {
    // their own person: a purchase can't be undone
    const member = await users.signedIn("extender");
    const { page } = member;
    await fundIcp(member, 100);
    await expect.poll(() => icpBalance(member)).toBe(10_000_000_000n);
    // the first month, through their client: buying it in the dialog is its own test
    const price = await buyMonth(member);
    await page.goto("/");
    await expect.poll(() => diamondEnds(member)).toBeDefined();
    const [ended, before] = [(await diamondEnds(member))!, await icpBalance(member)];

    await page.getByRole("button", { name: new RegExp(`@${member.username}$`) }).click();
    await page.getByRole("button", { name: /^Diamond/ }).click();
    const month = page.getByRole("button", { name: /^1 month extension Extend to/ });
    const [, end] = (await month.innerText()).match(/Extend to (\w+ \d+, \d{4})/) ?? [];
    expect(end).toBeDefined();
    await month.click();
    await expect(page.getByRole("switch", { name: "Auto-renew" })).toBeVisible();
    await page.getByRole("button", { name: "Confirm 1 month extension" }).click();
    // the end it said before paying is the one the backend gave
    await expect(page.getByText(`Diamond until ${end}`).first()).toBeVisible();

    // the price, and the fee for approving it
    await expect.poll(() => icpBalance(member)).toBe(before - price - 10_000n);
    await page.goto("/");
    // a page just loaded can start with the end it had cached
    await expect.poll(() => diamondEnds(member)).toBeGreaterThan(ended);
    const days = ((await diamondEnds(member))! - ended) / 86_400_000;
    expect(days).toBeGreaterThan(28);
    expect(days).toBeLessThan(32);

    // then for good, at lifetime's price
    const lifetime = await page.evaluate(
        async () =>
            (await window.__ocTest!.client.diamondMembershipFees()).find((f) => f.token === "ICP")!
                .lifetime,
    );
    const left = await icpBalance(member);
    await page.getByRole("button", { name: new RegExp(`@${member.username}$`) }).click();
    await page.getByRole("button", { name: /^Diamond/ }).click();
    await page.getByRole("button", { name: /^Lifetime Upgrade to lifetime membership/ }).click();
    const forGood = page.getByRole("button", { name: "Confirm lifetime membership" });
    await expect(forGood).toBeVisible();
    await expect(page.getByRole("switch", { name: "Auto-renew" })).toHaveCount(0);
    await forGood.click();
    await expect(page.getByText("Lifetime Diamond member").first()).toBeVisible();
    await expect.poll(() => icpBalance(member)).toBe(left - lifetime - 10_000n);
    expect(await diamondStatus(member)).toMatchObject({ kind: "lifetime" });
});
