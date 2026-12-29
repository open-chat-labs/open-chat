import { CHAT_LEDGER, sendChat, sendIcp } from "../replica/replica.mjs";
import { sendToAddress } from "../fixtures/minters";
import {
    chatBalance,
    enterPin,
    fundChat,
    fundIcp,
    icpBalance,
    ICP_LEDGER,
    setPin,
} from "../fixtures/money";
import { expectConfirmed, expectMessage, sendText } from "../fixtures/messages";
import { openDirectChat } from "../fixtures/routes";
import { expect, test, userIdOf, type User } from "../fixtures/users";

// The wallet's own rules (#10550): what a send charges and to whom, what it refuses, the PIN, the
// address book, hidden tokens and the address a deposit goes to. Balances are read from the ledgers,
// in whole ledger units, against amounts worked out by hand. The replica has no exchange, so a swap
// isn't here (money.spec.ts has the stubbed ones).

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** `user`'s wallet addresses: an account id for ICP, their principal for every other token. */
function addressesOf({ page }: User): Promise<{ icp: string; icrc: string }> {
    return page.evaluate(async () => {
        const { client } = window.__ocTest!;
        const { cryptoAccount } = await client.getCurrentUser();
        return { icp: cryptoAccount!, icrc: client.OcIdentityPrincipal };
    });
}

const amount = ({ page }: User) => page.getByRole("textbox", { name: "Amount" });

/** The button that sends `sum` of `symbol`, as it says once it can. v3 mobile says 0.1 as 0.10. */
const sendButton = ({ page }: User, sum: string, symbol = "ICP") =>
    page.getByRole("button", { name: new RegExp(`^Send ${sum.replace(".", "\\.")}0? ${symbol} `) });

/** Opens the wallet's Send for a token whose balance is in. */
async function openSend({ page }: User, ledger: string): Promise<void> {
    await page.goto(`/wallet/send?token=${ledger}`);
}

test("ICP sent to an address charges the amount and one fee, and a wrong address or too much is refused", async ({
    users,
}) => {
    const sender = await users.signedIn("sender");
    const payee = await users.signedIn("payee");
    const { page, tree } = sender;
    await fundIcp(sender, 1);
    const own = await addressesOf(sender);
    const to = await addressesOf(payee);
    const before = await icpBalance(payee);
    // one figure mistyped: the account id's own checksum gives it away
    const mistyped = to.icp.slice(0, -1) + (to.icp.endsWith("0") ? "1" : "0");

    await openSend(sender, ICP_LEDGER);
    if (tree === "desktop") {
        await page.getByText("Wallet address", { exact: true }).click();
        const field = page.getByRole("textbox", { name: "Destination address" });
        const refused = page.getByRole("button", { name: "Add a valid address" });
        await amount(sender).fill("0.1");
        // taken first, so a refusal isn't just the form still loading
        await field.fill(to.icp);
        await expect(sendButton(sender, "0.1")).toBeEnabled();
        for (const address of [own.icp, own.icrc, mistyped]) {
            await field.fill(address);
            await expect(refused).toBeDisabled();
        }
    } else {
        await page
            .getByRole("button", { name: "Choose who to pay", disabled: false })
            .first()
            .click();
        const recipients = page.getByRole("dialog", { name: "Send to" });
        const search = recipients.getByRole("searchbox");
        const take = recipients.getByRole("button", { name: /Send to this address/ });
        await search.fill(to.icp);
        await expect(take).toBeVisible();
        for (const address of [own.icp, own.icrc, mistyped]) {
            await search.fill(address);
            await expect(take).toBeHidden();
            await expect(recipients.getByText("No one matches.")).toBeVisible();
        }
        await page.keyboard.press("Escape");
        await expect(recipients).toBeHidden();
    }

    await sendToAddress(sender, to.icp);
    // all they have, which leaves nothing for the fee
    await amount(sender).fill("1");
    await expect(
        page.getByRole("button", {
            name: tree === "desktop" ? "Amount too high" : "Not enough ICP",
        }),
    ).toBeDisabled();
    // every figure typed is sent (#11423 invariant 1)
    await amount(sender).fill("0.12345678");
    await sendButton(sender, "0.12345678").click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();

    await expect.poll(() => icpBalance(payee)).toBe(before + 12_345_678n);
    await expect.poll(() => icpBalance(sender)).toBe(87_644_322n);
});

test("a send from the wallet needs the PIN, and a wrong one sends nothing", async ({ users }) => {
    // their own person: the PIN would be asked for in the other tests
    const sender = await users.signedIn("pinned");
    const payee = await users.signedIn("payee");
    const { page } = sender;
    await fundIcp(sender, 1);
    await setPin(sender, "123456");
    const before = await icpBalance(payee);

    await openSend(sender, ICP_LEDGER);
    await sendToAddress(sender, (await addressesOf(payee)).icp);
    await amount(sender).fill("0.1");
    await sendButton(sender, "0.1").click();
    await enterPin(sender, "654321");
    // #11422 invariant 1
    await expect(page.getByText(/Pin incorrect/i).first()).toBeVisible();
    expect(await icpBalance(payee)).toBe(before);
    expect(await icpBalance(sender)).toBe(100_000_000n);

    // the form is as it was, to send again
    await sendButton(sender, "0.1").click();
    await enterPin(sender, "123456");
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await expect.poll(() => icpBalance(payee)).toBe(before + 10_000_000n);
    await expect.poll(() => icpBalance(sender)).toBe(89_990_000n);
});

test("ICP sent from the wallet to a person reaches their wallet and your chat, for two fees and no less than ten", async ({
    users,
}) => {
    const sender = await users.signedIn("sender");
    const payee = await users.signedIn("payee");
    const { page, tree } = sender;
    const payeeId = (await userIdOf(payee))!;
    await fundIcp(sender, 1);
    const before = await icpBalance(payee);
    // Send offers the people you have a direct chat with
    const hello = unique("hello");
    if (tree === "desktop") {
        // #11425 invariant 1: what's typed finds them once their chat has loaded, not typed again
        await openSend(sender, ICP_LEDGER);
        await page.getByRole("textbox", { name: "Search OpenChat users" }).fill(payee.username!);
        await expect(page.getByText("No one found")).toBeVisible();
        await openDirectChat(payee, (await userIdOf(sender))!);
        await sendText(payee, hello);
        const found = page.getByRole("option", { name: payee.username! });
        await expect(found).toBeVisible({ timeout: 60_000 });
        await found.click();
    } else {
        await openDirectChat(sender, payeeId);
        await sendText(sender, hello);
        await expectConfirmed(sender, hello);
        await openSend(sender, ICP_LEDGER);
        await page
            .getByRole("button", { name: "Choose who to pay", disabled: false })
            .first()
            .click();
        const recipients = page.getByRole("dialog", { name: "Send to" });
        await recipients.getByRole("button", { name: payee.username! }).click();
    }

    // ten fees of 0.0001 are the least a person can be sent
    await amount(sender).fill("0.0009");
    await expect(
        page.getByRole("button", {
            name: tree === "desktop" ? "Amount too low" : "At least 0.001 ICP",
        }),
    ).toBeDisabled();
    await amount(sender).fill("0.1234");
    const note = unique("for lunch");
    if (tree === "desktop") await page.getByRole("button", { name: "Add a message" }).click();
    await page
        .getByPlaceholder(tree === "desktop" ? /^Add a note / : "Add a note for the chat")
        .fill(note);
    await sendButton(sender, "0.1234").click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();

    await expect.poll(() => icpBalance(payee)).toBe(before + 12_340_000n);
    // the approval's fee as well as the transfer's
    await expect.poll(() => icpBalance(sender)).toBe(87_640_000n);
    await openDirectChat(payee, (await userIdOf(sender))!);
    await expectMessage(payee, note);
});

test("Send offers only the saved addresses its token can go to, and pays the one picked", async ({
    users,
}) => {
    const sender = await users.signedIn("bookkeeper");
    const payee = await users.signedIn("payee");
    const { page, tree } = sender;
    await fundIcp(sender, 1);
    await fundChat(sender, 10);
    const to = await addressesOf(payee);
    // an account id only takes ICP; a principal takes ICP and CHAT
    const book = [
        { name: unique("Vault"), account: to.icp },
        { name: unique("Friend"), account: to.icrc },
    ];
    const [vault, friend] = book;
    for (const entry of book) {
        const saved = await page.evaluate(
            (a) => window.__ocTest!.client.saveCryptoAccount(a),
            entry,
        );
        expect(saved.kind).toBe("success");
    }
    const before = await chatBalance(payee);

    const openBook = async () => {
        if (tree === "desktop") {
            await page.getByText("Wallet address", { exact: true }).click();
            await page.getByRole("button", { name: "Saved", exact: true }).click();
            return page.getByRole("dialog", { name: "Address book" });
        }
        await page
            .getByRole("button", { name: "Choose who to pay", disabled: false })
            .first()
            .click();
        return page.getByRole("dialog", { name: "Send to" });
    };
    await openSend(sender, ICP_LEDGER);
    let list = await openBook();
    await expect(list.getByText(vault.name)).toBeVisible();
    // desktop's say which network each is on
    if (tree === "desktop") {
        await expect(list.getByRole("button", { name: vault.name })).toContainText(
            "Internet Computer",
        );
    }
    await expect(list.getByText(friend.name)).toBeVisible();

    await openSend(sender, CHAT_LEDGER);
    list = await openBook();
    await expect(list.getByText(friend.name)).toBeVisible();
    await expect(list.getByText(vault.name)).toBeHidden();
    await list.getByText(friend.name).click();
    await amount(sender).fill("2.5");
    await sendButton(sender, "2.5", "CHAT").click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    await expect.poll(() => chatBalance(payee)).toBe(before + 250_000_000n);
    // CHAT's fee is 0.001
    await expect.poll(() => chatBalance(sender)).toBe(749_900_000n);
});

test("a token hidden from the wallet is still held, and comes back with its balance", async ({
    users,
}) => {
    // their own person: which tokens show is kept with the user
    const user = await users.signedIn("hider");
    const { page, tree } = user;
    await fundIcp(user, 3);
    await fundChat(user, 7);
    // only a hand-picked wallet hides tokens. v3 mobile has no setting for one yet (#10995)
    const picked = await page.evaluate(
        (tokens) =>
            window.__ocTest!.client.setWalletConfig({
                kind: "manual_wallet",
                tokens: new Set(tokens),
            }),
        [ICP_LEDGER, CHAT_LEDGER],
    );
    expect(picked).toBe(true);
    await page.goto("/wallet");
    // a token's row, holding its balance as its own text
    const row = (symbol: string, held: string) =>
        page
            .getByRole("button", { name: new RegExp(`\\b${symbol}\\b`) })
            .filter({ has: page.getByText(held, { exact: true }) })
            .first();
    const icp = row("ICP", "3");
    const chat = row("CHAT", "7");
    await expect(icp).toBeVisible();
    await expect(chat).toBeVisible();

    const menu = page.getByRole("menu");
    const hide = page.getByRole("menuitem", { name: /^Hide/ });
    // the page starts from the setting it last held, which hides nothing, until it hears of this one
    await expect(async () => {
        // desktop's is a menu in a menu
        if (await menu.first().isVisible()) await page.keyboard.press("Escape");
        await icp.click({ button: "right" });
        await expect(hide).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await hide.click();
    // the list is out of reach while the menu is up, so CHAT first
    await expect(menu).toHaveCount(0);
    await expect(chat).toBeVisible();
    await expect(icp).toBeHidden();
    expect(await icpBalance(user)).toBe(300_000_000n);

    if (tree === "desktop") {
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Settings" }).click();
        const settings = page.getByRole("dialog", { name: "Wallet settings" });
        await settings.getByRole("button", { name: /^Token list/ }).click();
        await settings.getByPlaceholder("Search tokens…").fill("ICP");
        await settings
            .getByRole("button", { name: /\bICP\b/ })
            .last()
            .click();
        await settings.getByRole("button", { name: "Done" }).last().click();
        await settings.getByRole("button", { name: "Done" }).click();
    } else {
        await page.getByRole("button", { name: /^Supported tokens/ }).click();
        const all = page.getByRole("dialog", { name: "Supported tokens" });
        await all.getByRole("button", { name: /\bICP\b/ }).click({ button: "right" });
        await page.getByRole("menuitem", { name: "Show", exact: true }).click();
        await page.keyboard.press("Escape");
        await expect(all).toBeHidden();
    }
    await expect(icp).toBeVisible();
});

test("what's sent to the address Receive shows arrives, for ICP and for CHAT", async ({
    users,
}) => {
    const user = await users.signedIn("receiver");
    const { page } = user;
    const shownAddress = async (ledger: string) => {
        await page.goto(`/wallet/receive?token=${ledger}`);
        const address = page.locator(".address").filter({ hasText: /^[0-9a-z-]{40,}$/ });
        await expect(address).toBeVisible();
        return (await address.textContent())!.trim();
    };

    sendIcp(await shownAddress(ICP_LEDGER), 1.5);
    await expect.poll(() => icpBalance(user)).toBe(150_000_000n);
    sendChat(await shownAddress(CHAT_LEDGER), 250_000_000n);
    await expect.poll(() => chatBalance(user)).toBe(250_000_000n);
});
