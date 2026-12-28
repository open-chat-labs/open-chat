import { groupOfTwo } from "../fixtures/groups";
import {
    expectMessage,
    messageAction,
    messageRow,
    openMessage,
    sendText,
} from "../fixtures/messages";
import {
    chatBalance,
    enterPin,
    fixPrices,
    fundChat,
    fundIcp,
    icpBalance,
    openSendCrypto,
    sendCrypto,
    setPin,
} from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { openPrizeBuilder, postShortPrize } from "../fixtures/prizes";
import { openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Tips, prizes and transfers past the first one (#10550): another token than ICP, a tip on a tip, a
// prize's restrictions and its end. The first of each is money.spec.ts's. In the suite's replica's
// test ICP and CHAT.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const CHAT = 100_000_000n;
// CHAT's transfer fee, paid twice: the wallet's approval, then the transfer
const CHAT_FEES = 200_000n;

/** Picks `token` in an open payment form, unless it's on it already: a form starts on the token last sent. */
async function pickToken({ page, tree }: User, token: "ICP" | "CHAT") {
    if (tree === "mobile") {
        const picker = page.getByRole("button", { name: /^(ICP|CHAT) Balance/ });
        await expect(picker).toBeVisible();
        const on = page.getByRole("button", { name: new RegExp(`^${token} Balance`) });
        if ((await on.count()) > 0) return;
        await picker.click();
        const sheet = page.getByRole("dialog", { name: "Choose a token" });
        await sheet.getByRole("button", { name: new RegExp(`^${token} `) }).click();
        await expect(sheet).toBeHidden();
    } else {
        await page.getByRole("button", { name: /^Change (prize )?token$/ }).click();
        await page
            .getByRole("dialog")
            .getByRole("button", { name: new RegExp(`\\b${token}\\b`) })
            .last()
            .click();
    }
}

test("tips in a picked token are paid exactly, add up on the message, and say who gave them", async ({
    pair,
}) => {
    const { a, b, idB, nameA } = pair;
    await fixPrices(a);
    await fundIcp(a, 1);
    await fundChat(a, 10);
    const groupId = await groupOfTwo(a, b, idB, unique("chat tips"));
    const text = unique("tip me twice");
    await openGroup(b, groupId);
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    const [tipper, author] = [await chatBalance(a), await chatBalance(b)];
    const dialog = a.page.getByRole("dialog", { name: "Tip" });
    const amount = dialog.getByRole("textbox", { name: "Amount" });
    const send = dialog.getByRole("button", { name: "Send" });

    await messageAction(a, text, "tip");
    await pickToken(a, "CHAT");
    await amount.fill("2");
    // what it is in dollars, its fees and what's held
    await expect(dialog.getByText(/\$0\.20? · \+ 0\.002 CHAT fee/)).toBeVisible();
    await expect(dialog.getByText(/Balance/).first()).toBeVisible();
    await send.click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => chatBalance(b)).toBe(author + 2n * CHAT);

    // its chip tips again, in its token
    await messageRow(a, text)
        .getByRole("button", { name: /^2(\.0+)? CHAT$/ })
        .click();
    await amount.fill("3");
    await expect(dialog.getByText(/CHAT fee/)).toBeVisible();
    await send.click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => chatBalance(b)).toBe(author + 5n * CHAT);
    await expect.poll(() => chatBalance(a)).toBe(tipper - 5n * CHAT - 2n * CHAT_FEES);
    await expect(messageRow(b, text)).toContainText(/\b5(\.0+)?\s*CHAT/);

    // who gave it: desktop's chip says so, a phone has it in the message's Info
    if (b.tree === "desktop") {
        await expect(
            messageRow(b, text).getByTitle(new RegExp(`${nameA} 5(\\.0+)?`)),
        ).toBeVisible();
    }
    // b's own message has no Tip to give
    const menu = await openMessage(b, text);
    await expect(menu.getByRole("menuitem", { name: "Tip", exact: true })).toHaveCount(0);
    if (b.tree === "mobile") {
        await menu.getByRole("menuitem", { name: "Info" }).click();
        await expect(b.page.getByText(nameA).last()).toBeVisible();
        await expect(b.page.getByText(/^5(\.0+)? CHAT$/).last()).toBeVisible();
    } else {
        await b.page.keyboard.press("Escape");
    }
});

test("a reply in a thread can be tipped, in the token last sent or another", async ({ pair }) => {
    const { a, b, idB } = pair;
    await fundIcp(a, 1);
    await fundChat(a, 3);
    const groupId = await groupOfTwo(a, b, idB, unique("thread tips"));
    const [root, reply] = [unique("root"), unique("reply")];
    await openGroup(b, groupId);
    await sendText(b, root);
    await messageAction(b, root, "thread");
    const box = b.page.getByRole("textbox", { name: /^Reply to/ });
    await box.fill(reply);
    if (b.tree === "desktop") await box.press("Enter");
    else await b.page.getByRole("button", { name: "Send message" }).last().click();

    // CHAT is what's sent last
    const before = await chatBalance(b);
    await openGroup(a, groupId);
    await messageAction(a, root, "tip");
    const dialog = a.page.getByRole("dialog", { name: "Tip" });
    await pickToken(a, "CHAT");
    await dialog.getByRole("textbox", { name: "Amount" }).fill("1");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => chatBalance(b)).toBe(before + CHAT);

    await messageRow(a, root)
        .getByRole("button", { name: /^Open thread/ })
        .click();
    await messageAction(a, reply, "tip");
    await dialog.getByRole("textbox", { name: "Amount" }).fill("1");
    await expect(dialog.getByText(/CHAT fee/)).toBeVisible();
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();
    await expect(messageRow(b, reply)).toContainText(/\b1(\.0+)?\s*CHAT/);
    await expect.poll(() => chatBalance(b)).toBe(before + 2n * CHAT);

    // starting on CHAT again, but tipped in ICP
    const icp = await icpBalance(b);
    await messageAction(a, reply, "tip");
    await expect(dialog.getByText(/CHAT fee|\bCHAT\b/).first()).toBeVisible();
    await pickToken(a, "ICP");
    await dialog.getByRole("textbox", { name: "Amount" }).fill("0.2");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => icpBalance(b)).toBe(icp + 20_000_000n);
    expect(await chatBalance(b)).toBe(before + 2n * CHAT);
});

test("someone holding nothing is shown where to receive tokens, from a tip and from Send crypto", async ({
    users,
    pair,
}) => {
    const { b } = pair;
    // their own person, holding nothing
    const empty = await users.signedIn("empty");
    const { page, tree } = empty;
    const text = unique("no money for this");
    const groupId = await groupOfTwo(b, empty, (await userIdOf(empty))!, unique("empty"));
    await openGroup(b, groupId);
    await sendText(b, text);
    await expectMessage(empty, text);
    await messageAction(empty, text, "tip");
    const tip = page.getByRole("dialog", { name: "Tip" });

    if (tree === "desktop") {
        // the tip itself shows the wallet's own ICP address
        const account = await page.evaluate(
            async () => (await window.__ocTest!.client.getCurrentUser()).cryptoAccount!,
        );
        await expect(tip.getByText(account)).toBeVisible();
        await fundIcp(empty, 1);
        await expect(async () => {
            await tip.getByRole("button", { name: "Refresh" }).click({ timeout: 2_000 });
            await expect(tip.getByRole("button", { name: "Send" })).toBeVisible({ timeout: 3_000 });
        }).toPass();
        return;
    }
    // a phone's way there is the wallet's Receive, with its QR code
    for (const open of [undefined, "Send crypto"]) {
        if (open !== undefined) {
            await openGroup(empty, groupId);
            await page.getByRole("button", { name: "Add to message" }).last().click();
            await page
                .getByRole("group", { name: "Attach" })
                .getByRole("button", { name: open })
                .click();
        }
        await expect(page.getByText("No tokens to send")).toBeVisible();
        await page.getByRole("button", { name: "Receive", exact: true }).last().click();
        await expect(page).toHaveURL(/\/wallet\/receive/);
        await page.getByRole("button", { name: "Choose a token" }).click();
        await page
            .getByRole("dialog")
            .getByRole("button", { name: /\bICP\b/ })
            .first()
            .click();
        await expect(page.getByRole("img", { name: "QR Code" })).toBeVisible();
    }
});

test("CHAT sent to a group member from a thread reaches them, with its caption, once it's confirmed", async ({
    pair,
}) => {
    const { a, b, idB, nameB } = pair;
    const [root, caption] = [unique("pay in thread"), unique("for lunch")];
    await fundIcp(a, 1);
    await fundChat(a, 5);
    const groupId = await groupOfTwo(a, b, idB, unique("money"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await expectMessage(b, root);
    const [payer, payee] = [await chatBalance(a), await chatBalance(b)];

    await messageAction(a, root, "thread");
    await openSendCrypto(a);
    const form = sendCrypto(a);
    if (a.tree === "mobile") {
        // the To row; the pinned button says the same, disabled, until someone's picked
        await form.getByRole("button", { name: "Choose a member", disabled: false }).click();
        const members = a.page.getByRole("dialog", { name: "Send to" });
        await members.getByRole("button", { name: /@/ }).click();
        await expect(members).toBeHidden();
    } else {
        await form.getByRole("button", { name: /^Recipient/ }).click();
        await form.getByRole("option", { name: new RegExp(nameB) }).click();
    }
    await pickToken(a, "CHAT");
    await form.getByRole("textbox", { name: "Amount" }).fill("1.5");
    await form
        .getByRole("button", { name: a.tree === "mobile" ? /^Attach 1\.50? CHAT for / : "Attach" })
        .click();
    // asked once more, with the warning
    await expect(a.page.getByText(/OpenChat cannot reverse any CHAT/).last()).toBeVisible();
    await a.page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(form).toBeHidden();
    const box = a.page.getByRole("textbox", { name: /caption|message|^Reply to/i }).last();
    await box.fill(caption);
    expect(await chatBalance(b)).toBe(payee);
    await a.page.getByRole("button", { name: "Send message" }).last().click();

    await expect.poll(() => chatBalance(b)).toBe(payee + 150_000_000n);
    await expect.poll(() => chatBalance(a)).toBe(payer - 150_000_000n - CHAT_FEES);
    // both see it in the thread: the amount and its token, the caption, a way to the transaction
    await messageRow(b, root)
        .getByRole("button", { name: /^Open thread, 1 repl/ })
        .click();
    for (const [user, sign] of [
        [a, "−"],
        [b, "\\+"],
    ] as const) {
        const card = messageRow(user, caption);
        await expect(card).toContainText(new RegExp(`${sign}1\\.50? CHAT`));
        await expect(card.getByRole("button", { name: "View transaction" })).toBeVisible();
    }
    await expect(messageRow(a, caption)).toContainText(nameB);

    // the next starts on CHAT, the token last sent; v3 desktop's starts on ICP (#11013)
    if (a.tree === "mobile") {
        await openSendCrypto(a);
        await expect(form.getByRole("button", { name: /^CHAT Balance/ })).toBeVisible();
    }
});

test("a prize is sent with its token, length and restrictions, needs the PIN, and the next one starts from them", async ({
    users,
    pair,
}) => {
    const { b, idB } = pair;
    // their own person: a builder starts from the settings last used, and the PIN is theirs
    const host = await users.signedIn("host");
    const { page } = host;
    const mobile = host.tree === "mobile";
    await fundIcp(host, 1);
    await fundChat(host, 20);
    const groupId = await groupOfTwo(host, b, idB, unique("strict prize"));
    await openGroup(host, groupId);
    await expect.poll(() => chatBalance(host)).toBe(20n * CHAT);
    await setPin(host, "123456");
    const caption = unique("good luck");

    const builder = await openPrizeBuilder(host);
    await pickToken(host, "CHAT");
    if (mobile) {
        await builder.getByRole("textbox", { name: "Total prize" }).fill("10");
        await builder.getByRole("textbox", { name: "Number of winners" }).fill("2");
        await builder.getByRole("radio", { name: "7 days" }).click();
        await builder.getByRole("checkbox", { name: "Lifetime Diamond" }).click();
        for (const [gate, least] of [
            ["CHIT", /^10K/i],
            ["Streak", /^7-day/],
            ["Account age", /^30\+/],
        ] as const) {
            await builder.getByRole("checkbox", { name: gate, exact: true }).click();
            await page.getByRole("dialog").getByRole("radio", { name: least }).click();
        }
        await builder.getByRole("button", { name: /^More options/ }).click();
        const more = page.getByRole("dialog", { name: "More options" });
        await more.getByRole("switch", { name: /^Equal split/ }).click();
        await more.getByRole("button", { name: "Done" }).click();
        await builder.getByRole("button", { name: /^Attach .* prize$/ }).click();
    } else {
        await builder.getByRole("textbox", { name: "Total prize amount" }).fill("10");
        await builder.getByRole("button", { name: /^Winners/ }).click();
        await builder.getByLabel("Number of winners").fill("2");
        await builder.getByRole("switch", { name: /^Split evenly/ }).click();
        await builder.getByRole("button", { name: /^Ends after/ }).click();
        await builder.getByRole("button", { name: "7 days", exact: true }).click();
        await builder.getByRole("button", { name: /^Who can claim/ }).click();
        await builder.getByRole("button", { name: "Lifetime Diamond", exact: true }).click();
        for (const [gate, least] of [
            ["CHIT earned", /^10k .*or more/],
            ["Streak", /^7 days or more/],
        ] as const) {
            await builder.getByRole("button", { name: gate, exact: true }).click();
            await builder.getByRole("button", { name: least }).click();
        }
        // any number of days can be typed: 400, as no one here is that old
        await builder.getByRole("button", { name: "Account age", exact: true }).click();
        await builder.getByRole("textbox", { name: "Or type a number of days" }).fill("400");
        await builder.getByRole("button", { name: "Attach prize" }).click();
    }
    await expect(builder).toBeHidden();
    await page.getByRole("textbox", { name: /caption|message/i }).fill(caption);
    await page.getByRole("button", { name: "Send message" }).click();
    await enterPin(host, "654321");
    await expect(page.getByText(/Pin incorrect/i).first()).toBeVisible();
    expect(await chatBalance(host)).toBe(20n * CHAT);
    await page.getByRole("button", { name: "Send message" }).click();
    await enterPin(host, "123456");
    // 10 CHAT, 5% of it, and four fees: a transfer each for two winners, the fund's and its approval
    await expect.poll(() => chatBalance(host)).toBe(20n * CHAT - 1_050_000_000n - 400_000n);

    // b, who meets none of them, sees them all as the backend has them, and can't claim
    const prize = messageRow(b, caption);
    await expect(prize).toContainText("Win CHAT", { timeout: 60_000 });
    await expect(prize).toContainText("2 winners");
    await expect(prize).toContainText("2 of 2 left");
    await expect(prize).toContainText(/Ends in (7d|6d)/);
    const asked = prize.getByRole("listitem");
    for (const requirement of [
        /Lifetime diamond membership/,
        /streak of 7 days|7 days or more/i,
        /10,?000 CHIT/,
        mobile ? /at least 30 days/ : /at least 400 days/,
    ]) {
        await expect(asked.filter({ hasText: requirement })).toHaveAccessibleName(/not met/i);
    }
    await expect(prize).toContainText("Requirements not met");
    await expect(prize.getByRole("button", { name: "Claim prize" })).toHaveCount(0);

    // the next one starts from those settings
    const next = await openPrizeBuilder(host);
    if (mobile) {
        await expect(next.getByRole("button", { name: /^CHAT Balance/ })).toBeVisible();
        await expect(next.getByRole("button", { name: /^More options/ })).toContainText(
            "Equal split",
        );
        await expect(next.getByRole("radio", { name: "7 days" })).toBeChecked();
        for (const gate of [/^Lifetime/, /CHIT$/, /streak$/, /days old$/]) {
            await expect(next.getByRole("checkbox", { name: gate })).toBeChecked();
        }
    } else {
        await expect(next.getByRole("button", { name: "Change prize token" })).toContainText(
            "CHAT",
        );
        await expect(next.getByRole("button", { name: /^Winners/ })).toContainText("even split");
        await expect(next.getByRole("button", { name: /^Ends after 7 days/ })).toBeVisible();
        await expect(next.getByRole("button", { name: /^Who can claim/ })).toContainText(
            /Lifetime Diamond · .*10k.* · 7\+ day streak · Accounts 400\+ days old/,
        );
    }
});

test("a prize that ends takes Claim away, names its winner, and gives back what wasn't claimed", async ({
    users,
    pair,
}) => {
    test.slow(); // a minute of it is the prize running out
    const { b, idB, nameB } = pair;
    // their own person, so their balance is just what's sent here
    const host = await users.signedIn("host");
    await fundIcp(host, 2);
    const groupId = await groupOfTwo(host, b, idB, unique("short prize"));
    await openGroup(host, groupId);
    await expect.poll(() => icpBalance(host)).toBe(200_000_000n);
    const before = await icpBalance(b);

    const cost = await postShortPrize(host, groupId, [30_000_000n, 30_000_000n], 60_000);
    await expect.poll(() => icpBalance(host)).toBe(200_000_000n - cost);
    await b.page.getByRole("button", { name: "Claim prize" }).click({ timeout: 40_000 });
    await expect(b.page.getByText("You won").first()).toBeVisible();
    await expect.poll(() => icpBalance(b)).toBe(before + 30_000_000n);

    // the half no one claimed comes back to the host, and OpenChat's 5% of it: 0.3 and 0.015
    await expect
        .poll(() => icpBalance(host), { timeout: 90_000 })
        .toBe(200_000_000n - cost + 31_500_000n);
    await expect(host.page.getByText("This prize has ended")).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Claim prize" })).toHaveCount(0);

    // the winner is in the prize's thread, with what they won
    await host.page.getByRole("button", { name: /^Open thread, 1 repl/ }).click();
    const won = messageRow(host, nameB);
    await expect(won).toContainText(/0\.30? ICP/);
});
