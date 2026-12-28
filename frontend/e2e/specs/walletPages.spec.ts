import {
    askedIndexes,
    askedWithdrawals,
    CKBTC_LEDGER,
    CKSOL_LEDGER,
    DEPOSIT_ADDRESSES,
    openWalletSend,
    sendToAddress,
    stubMinters,
    USDC_LEDGER,
} from "../fixtures/minters";
import { fixPrices, fundChat, fundIcp, icpBalance, ICP_LEDGER } from "../fixtures/money";
import { pointCameraAt, readQr } from "../fixtures/qr";
import { closeSheet } from "../fixtures/routes";
import { expect, test, type User } from "../fixtures/users";

// What the wallet shows, and what it lets someone set (#10550). What a send charges is
// wallet.spec.ts's; tokens and minters the replica doesn't have are fixtures/minters.ts's.

/** ICP's index canister, on mainnet as the registry has it. */
const ICP_INDEX = "qhbym-qaaaa-aaaaa-aaafq-cai";

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const icpAddress = ({ page }: User): Promise<string> =>
    page.evaluate(async () => (await window.__ocTest!.client.getCurrentUser()).cryptoAccount!);

/** Says which country the user is in, which decides whether they can swap. */
const locate = (user: User, country: string) =>
    user.context.route("https://api.ip.sb/geoip", (route) =>
        route.fulfill({ json: { country_code: country } }),
    );

test("the wallet's total shows in the currency picked, and the balances hide and show again", async ({
    users,
}) => {
    // their own person: what they hold is what's shown
    const user = await users.signedIn("holder");
    const { page, tree } = user;
    await fixPrices(user);
    await fundIcp(user, 3);
    await fundChat(user, 7);
    await page.goto("/wallet");
    const row = page.getByRole("button", { name: /^ICP\b/ }).first();
    await expect(row).toContainText("3");

    const total =
        tree === "desktop"
            ? page.getByText(/^(\$[\d.,]+|[\d.,]+ (ICP|BTC|ETH)|[^\w\s][\d.,]+)$/).first()
            : page.getByRole("button", { name: "Total balance, tap to switch currency" });
    // 3 ICP at $2 and 7 CHAT at $0.10
    await expect(total).toHaveText("$6.70");
    if (tree === "desktop") {
        await page.getByRole("button", { name: "Display currency" }).click();
        await page.getByRole("menuitem", { name: /ICP/ }).click();
    } else {
        await total.click();
    }
    const inIcp = page.getByText(/^3\.350* ICP$/).first();
    await expect(inIcp).toBeVisible();
    if (tree === "desktop") {
        await page.getByRole("button", { name: "Display currency" }).click();
        await page.getByRole("menuitem", { name: /USD/ }).click();
    } else {
        await total.click();
    }
    await expect(total).toHaveText("$6.70");

    const hide = page.getByRole("button", { name: /^Hide balances?$/ }).first();
    await hide.click();
    // v3 desktop blurs the total, which leaves its text there to find
    if (tree === "mobile") await expect(page.getByText("$6.70", { exact: true })).toBeHidden();
    await expect(row).not.toContainText("3");
    await page.reload();
    await expect(row).toContainText("•");
    await page
        .getByRole("button", { name: /^Show balances?$/ })
        .first()
        .click();
    await expect(row).toContainText("3");

    // the token's own page: what's held, its value and price, and what can be done with it
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/wallet/${ICP_LEDGER}`));
    const here = tree === "desktop" ? page.getByRole("main") : page;
    await expect(here.getByText(/^\s*3(\.0+)?\s*ICP\s*$/).first()).toBeVisible();
    await expect(here.getByText(/^(≈ )?\$6\.00$/).first()).toBeVisible();
    await expect(here.getByText("$2.00", { exact: true }).first()).toBeVisible();
    await expect(here.getByText(/of wallet/).first()).toBeVisible();
    for (const action of ["Send ICP", "Receive ICP"]) {
        await expect(here.getByRole("button", { name: action })).toBeVisible();
    }
});

test("ICP's QR code says its address, and a camera pointed at it fills in Send", async ({
    users,
}) => {
    const payee = await users.signedIn("payee");
    await payee.page.goto(`/wallet/receive?token=${ICP_LEDGER}`);
    const qr = payee.page.getByRole("img", { name: "QR Code" });
    await expect(qr).toBeVisible();
    const address = await icpAddress(payee);
    expect(await readQr(qr)).toBe(address);

    // v3 mobile has no scanner yet (#10996)
    if (payee.tree === "mobile") return;
    const sender = await users.signedIn("sender");
    await fundIcp(sender, 1);
    await pointCameraAt(sender, qr);
    await sender.page.goto(`/wallet/send?token=${ICP_LEDGER}`);
    await sender.page.getByText("Wallet address", { exact: true }).click();
    await sender.page.getByRole("button", { name: "Scan QR" }).click();
    await expect(sender.page.getByRole("textbox", { name: "Destination address" })).toHaveValue(
        address,
    );
});

test(
    "a wallet's tokens are searched to send one, and show above a minimum value or as picked by hand",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own person: which tokens show is kept with the user
        const user = await users.signedIn("chooser");
        const { page } = user;
        await fixPrices(user);
        await fundIcp(user, 3);
        await fundChat(user, 4);
        await page.goto("/wallet");
        const icp = page.getByRole("button", { name: /^ICP\b/ }).first();
        const chat = page.getByRole("button", { name: /^CHAT\b/ }).first();
        await expect(icp).toBeVisible();
        await expect(chat).toBeVisible();

        // picking one to send, a search narrows the list
        await page.getByRole("button", { name: "Send", exact: true }).first().click();
        const which = page.getByRole("dialog", { name: "Send which token?" });
        await expect(which.getByRole("button", { name: /\bICP\b/ }).first()).toBeVisible();
        await which.getByPlaceholder("Search your tokens").fill("chat");
        await expect(which.getByRole("button", { name: /\bICP\b/ })).toHaveCount(0);
        await expect(which.getByRole("button", { name: /\bCHAT\b/ }).first()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(which).toBeHidden();

        const settings = page.getByRole("dialog", { name: "Wallet settings" });
        const open = async () => {
            await page.getByRole("button", { name: "More options" }).first().click();
            await page.getByRole("menuitem", { name: "Settings" }).click();
            await expect(settings).toBeVisible();
        };
        const done = async () => {
            // they're saved as the dialog closes
            const saved = page.waitForResponse((r) =>
                Boolean(r.request().postDataBuffer()?.includes("configure_wallet")),
            );
            await settings.getByRole("button", { name: "Done" }).first().click();
            await expect(settings).toBeHidden();
            await saved;
        };
        // 4 CHAT is worth $0.40, 3 ICP $6
        await open();
        await settings.getByRole("textbox").fill("1");
        await expect(settings.getByRole("button", { name: /^Token list 1 of 2/ })).toBeVisible();
        await done();
        await expect(chat).toBeHidden();
        await expect(icp).toBeVisible();

        // by hand: CHAT in, ICP out, however much each is worth
        await open();
        await settings.getByRole("switch", { name: "Automatic configuration" }).click();
        await settings.getByRole("button", { name: /^Token list/ }).click();
        await settings.getByRole("button", { name: /\bCHAT \$/ }).click();
        await settings.getByRole("button", { name: /\bICP \$/ }).click();
        await settings.getByRole("button", { name: "Done" }).last().click();
        await done();
        await expect(chat).toBeVisible();
        await expect(icp).toBeHidden();

        // the backend has it: it's there after a reload
        await page.reload();
        await expect(chat).toBeVisible();
        await expect(icp).toBeHidden();
    },
);

test(
    "a PIN is set, changed, reset by signing in again and turned off, and each is what a send asks for",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own person: a PIN would be asked for in the other tests
        const user = await users.signedIn("pinned");
        const { page } = user;
        await fundIcp(user, 1);
        const payee = await icpAddress(await users.signedIn("payee"));

        const settings = page.getByRole("dialog", { name: "Wallet settings" });
        const openSecurity = async () => {
            await page.goto("/wallet");
            await page.getByRole("button", { name: "More options" }).first().click();
            await page.getByRole("menuitem", { name: "Settings" }).click();
            await settings.getByRole("button", { name: "Security" }).click();
        };
        /** Pastes `pin` into a settings step, and goes on. */
        const step = async (label: string, pin: string, next: string) => {
            await pastePin(user, page.getByLabel(label, { exact: true }).last(), pin);
            await settings.getByRole("button", { name: next }).last().click();
        };
        const onTransfers = settings.getByRole("switch", { name: "PIN on transfers" });

        await openSecurity();
        await onTransfers.click();
        await step("Set up a PIN", "123456", "Continue");
        // confirmed wrongly, it isn't set
        await step("Confirm your PIN", "123457", "Save PIN");
        await expect(settings.getByRole("alert")).toContainText("did not match");
        await step("Confirm your PIN", "123456", "Save PIN");
        await expect(settings.getByText("SET", { exact: true })).toBeVisible();

        // changed only by someone who knows it
        const change = async (current: string) => {
            await step("Enter your current PIN", current, "Continue");
            await step("Set up a PIN", "222222", "Continue");
            await step("Confirm your PIN", "222222", "Save PIN");
        };
        await settings.getByRole("button", { name: "Change PIN" }).click();
        await change("999999");
        await expect(settings.getByRole("alert")).toContainText("wasn't accepted");
        await change("123456");
        await expect(settings.getByRole("button", { name: "Continue" })).toHaveCount(0);

        const prompt = page.getByRole("dialog", { name: "Enter your pin number" });
        const send = async () => {
            await page.goto(`/wallet/send?token=${ICP_LEDGER}`);
            await sendToAddress(user, payee);
            await page.getByRole("textbox", { name: "Amount" }).fill("0.1");
            await page.getByRole("button", { name: /^Send 0\.1 ICP / }).click();
        };
        const sent = page.getByRole("button", { name: "Done" });
        await send();
        await pastePin(user, prompt.locator("input"), "123456");
        await expect(page.getByText(/Pin incorrect/i).first()).toBeVisible();
        expect(await icpBalance(user)).toBe(100_000_000n);
        await send();
        await pastePin(user, prompt.locator("input"), "222222");
        await expect(sent).toBeVisible();
        await expect.poll(() => icpBalance(user)).toBe(89_990_000n);

        // forgotten: signing in again, then a new one, which the send waiting goes with
        await send();
        await prompt.getByRole("button", { name: "I've forgotten my pin" }).click();
        await page.getByRole("button", { name: "Sign in with Passkey" }).click();
        const fresh = page.getByRole("dialog", { name: "Change pin number" });
        await pastePin(user, fresh.locator("input"), "333333");
        await fresh.getByRole("button", { name: "Change pin", exact: true }).click();
        await expect(sent).toBeVisible();
        await expect.poll(() => icpBalance(user)).toBe(79_980_000n);

        // off, with the PIN: nothing's asked for any more
        await openSecurity();
        await onTransfers.click();
        await step("Enter your current PIN", "333333", "Turn off PIN");
        await expect(settings.getByText("NOT SET", { exact: true })).toBeVisible();
        await send();
        await expect(sent).toBeVisible();
        await expect.poll(() => icpBalance(user)).toBe(69_970_000n);
    },
);

/** Puts all of `pin` in `input` at once, as a paste does. */
async function pastePin({ page }: User, input: ReturnType<User["page"]["locator"]>, pin: string) {
    await input.focus();
    await page.keyboard.insertText(pin);
}

test(
    "Recipients adds, renames and removes a saved address, and takes only a new one it knows",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own person: the address book is kept with the user
        const user = await users.signedIn("bookkeeper");
        const { page } = user;
        const own = await icpAddress(user);
        const other = DEPOSIT_ADDRESSES.btc;
        const [vault, bank] = [unique("Vault"), unique("Bank")];
        await page.goto("/wallet/recipients");
        const address = page.getByPlaceholder("Paste the recipient's address");
        const save = page.getByRole("button", { name: "Save recipient" });
        const add = async (to: string, name: string) => {
            await page.getByRole("button", { name: "Add recipient" }).click();
            await address.fill(to);
            await page.locator("input.name-input").fill(name);
        };

        await add("not an address", vault);
        await expect(save).toHaveAttribute("aria-disabled", "true");
        await address.fill(other);
        await expect(page.getByText("Bitcoin address")).toBeVisible();
        await save.click();
        const saved = page.getByRole("button", { name: `Send to ${vault}` });
        await expect(saved).toBeVisible();

        // neither the address nor the name twice
        await add(other, bank);
        await expect(save).toHaveAttribute("aria-disabled", "true");
        await address.fill(own);
        await page.locator("input.name-input").fill(vault);
        await expect(save).toHaveAttribute("aria-disabled", "true");
        await page.getByRole("button", { name: "Back to recipients" }).click();

        await page.getByRole("button", { name: "Recipient options" }).click();
        await page.getByRole("menuitem", { name: "Edit" }).click();
        await page.locator("input.name-input").fill(bank);
        await page.getByRole("button", { name: "Save changes" }).click();
        const renamed = page.getByRole("button", { name: `Send to ${bank}` });
        await expect(renamed).toBeVisible();
        await page.reload();
        await expect(renamed).toBeVisible();
        await expect(saved).toHaveCount(0);

        await page.getByRole("button", { name: "Recipient options" }).click();
        await page.getByRole("menuitem", { name: "Remove" }).click();
        await page.getByRole("button", { name: "Remove", exact: true }).click();
        await expect(renamed).toHaveCount(0);
        // gone from the page at once: a reload any sooner could stop it on its way
        await expect
            .poll(() => page.evaluate(() => window.__ocTest!.client.loadSavedCryptoAccounts()))
            .toEqual([]);
        await page.reload();
        await expect(page.getByText("No saved recipients yet")).toBeVisible();
    },
);

test("a token's history says what each transaction was, a page at a time, and opens it on the explorer (history stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("historian");
    const { page, context } = user;
    await fundIcp(user, 1);
    await stubMinters(user);
    // nothing leaves this machine
    const opened: string[] = [];
    await context.route(/^https:\/\/(?!api\.ip\.sb)/, (route) => {
        if (route.request().isNavigationRequest()) opened.push(route.request().url());
        return route.fulfill({ contentType: "text/html", body: "explorer" });
    });
    await page.goto(`/wallet/${ICP_LEDGER}`);
    const row = (sum: string) =>
        page.getByRole("button", { name: new RegExp(`\\+\\s?${sum.replace(".", "\\.")}0*\\b`) });
    for (const [sum, purpose] of [
        ["0.12", /Tip/i],
        ["0.11", /Prize claim/i],
        ["0.10", /Message/i],
        ["0.09", /Transfer/i],
        ["0.08", /Prize(?! claim| refund)/i],
        ["0.07", /Prize refund/i],
        ["0.06", /Streak insurance/i],
    ] as const) {
        await expect(row(sum)).toContainText(purpose);
    }
    await expect(row("0.02")).toHaveCount(0);

    // the next page starts with the very next transaction (#11502)
    await page.getByRole("button", { name: "Load older" }).click();
    await expect(row("0.01")).toBeVisible();
    await expect(row("0.02")).toBeVisible();
    await expect(page.getByRole("button", { name: "Load older" })).toHaveCount(0);
    // from ICP's own index canister
    expect(new Set(await askedIndexes(page))).toEqual(new Set([ICP_INDEX]));

    const popup = context.waitForEvent("page");
    await row("0.12").click();
    await popup;
    await expect.poll(() => opened.some((url) => /\b12$/.test(url))).toBe(true);
});

test("BTC, SOL and USDC are received on their own networks, each at its address, or on the IC (addresses stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("receiver");
    const { page, tree } = user;
    await stubMinters(user);
    const { btc, sol, evm } = DEPOSIT_ADDRESSES;
    // on the IC, their own wallet's account
    const own = await page.evaluate(() => window.__ocTest!.client.OcIdentityPrincipal);
    const address = page.locator(".address").first();
    const pick = async (from: string, to: string) => {
        if (tree === "desktop") {
            await page
                .getByRole("main")
                .getByRole("button", { name: new RegExp(`^${from}`) })
                .click();
            await page.getByRole("option", { name: new RegExp(`^${to}`) }).click();
        } else {
            await page.getByRole("button", { name: `Network: ${from}. Choose another` }).click();
            await closeSheet(user, () =>
                page.getByRole("menu").getByText(to, { exact: true }).click(),
            );
        }
    };
    for (const [ledger, network, to, note] of [
        [CKBTC_LEDGER, "Bitcoin", btc, /Network fee: ~0\.000001/],
        [CKSOL_LEDGER, "Solana", sol, /Minimum deposit: 0\.02 SOL/],
    ] as const) {
        await page.goto(`/wallet/receive?token=${ledger}`);
        await expect(address).toHaveText(to);
        await expect(page.getByText(note).first()).toBeVisible();
        await pick(network, network === "Bitcoin" ? "ckBTC" : "ckSOL");
        await expect(address).toHaveText(own);
    }
    // oneSec's start on the IC
    await page.goto(`/wallet/receive?token=${USDC_LEDGER}`);
    await expect(address).toHaveText(own);
    await pick("Internet Computer", "Ethereum");
    await expect(address).toHaveText(evm);
});

test("BTC to a Bitcoin address asks for that address and amount, over the minter's minimum (withdrawal stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("bitcoin");
    const { page } = user;
    await stubMinters(user);
    const address = DEPOSIT_ADDRESSES.btc;
    await openWalletSend(user, "BTC");
    await sendToAddress(user, address);
    const amount = page.getByRole("textbox", { name: "Amount" });
    await amount.fill("0.0004");
    await expect(
        page.getByText(/(At least|least you can send is) 0\.0005 BTC/).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Send 0\.0004 / })).toBeHidden();

    await amount.fill("0.0123");
    // the minter's fee, and the ledger's two
    await expect(page.getByText(/\b0\.0000202 BTC/).first()).toBeVisible();
    await page.getByRole("button", { name: /^Send 0\.0123 BTC/ }).click();
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
    expect(await askedWithdrawals(page)).toEqual([
        { kind: "withdrawBtc", address, amount: 1_230_000n, pin: undefined },
    ]);
});

// The exchanges are stand-ins; the pairs, limits, warning, best quote and least accepted are the app's
test("a swap offers what exchanges swap, takes the best quote, and won't take less than 98% of it (swap stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("swapper");
    const { page, tree } = user;
    await fundIcp(user, 1);
    await fundChat(user, 5);
    await stubMinters(user);
    await locate(user, "CH");
    const mobile = tree === "mobile";
    // no exchange swaps ICP here, so its menu doesn't offer it
    const offersSwap = async (symbol: string, ledger: string, count: number) => {
        await page.goto(`/wallet/${ledger}`);
        // the page's own: on desktop each token listed beside it has one too
        await (mobile ? page : page.getByRole("main"))
            .getByRole("button", { name: "Token options" })
            .last()
            .click();
        const menu = page.getByRole("menu").last();
        await expect(menu.getByRole("menuitem", { name: `Send ${symbol}` })).toBeVisible();
        await expect(menu.getByRole("menuitem", { name: `Swap ${symbol}` })).toHaveCount(count);
    };
    await offersSwap("ICP", ICP_LEDGER, 0);
    await offersSwap("SOL", CKSOL_LEDGER, 1);
    await openWalletSend(user, "SOL", "Swap");

    // held, but no exchange swaps them: ICP and CHAT can't be paid with
    const picker = (pay: boolean) =>
        page.getByRole("dialog", {
            name: mobile
                ? pay
                    ? "You pay"
                    : "You get"
                : pay
                  ? "Pay with which token?"
                  : "Get which token?",
        });
    const openPicker = async (pay: boolean) => {
        if (mobile) {
            await page
                .getByRole("button", { name: pay ? "You pay" : "You get", exact: true })
                .click();
        } else {
            await page
                .getByRole("main")
                .getByRole("button", { name: "Change token" })
                .nth(pay ? 0 : 1)
                .click();
        }
        const dialog = picker(pay);
        await expect(dialog.getByRole("button", { name: /USDC/ })).toBeVisible();
        for (const unswappable of [/\bICP\b/, /\bCHAT\b/]) {
            await expect(dialog.getByRole("button", { name: unswappable })).toHaveCount(0);
        }
        return dialog;
    };
    await openPicker(true);
    await page.keyboard.press("Escape");
    await expect(picker(true)).toBeHidden();
    const get = await openPicker(false);
    // not for itself
    await expect(get.getByRole("button", { name: /\bSOL\b/ })).toHaveCount(0);
    const search = get.getByRole(mobile ? "searchbox" : "textbox");
    await search.fill("nothing by this name");
    await expect(get.getByRole("button", { name: /USDC/ })).toHaveCount(0);
    await search.fill("usdc");
    await get.getByRole("button", { name: /USDC/ }).click();

    // ten fees of 0.000005 at least, and no more than is held
    const amount = page.getByRole("textbox", { name: mobile ? "Amount to pay" : /you pay/i });
    const quote = page.getByRole("button", { name: "Get quote" });
    // v3 desktop doesn't hold back less than ten fees of a token it shows to 4 places
    if (mobile) {
        await amount.fill("0.00004");
        await expect(quote).toHaveCount(0);
    }
    await amount.fill("100.2");
    await expect(quote).toHaveCount(0);
    await amount.fill("1.5");
    await quote.click();
    await expect(page.getByText(/ICPSwap · of 2 checked/i).first()).toBeVisible();
    await expect(page.getByText(/^49(\.0+)? USDC$/).first()).toBeVisible();

    // no dollar price to judge it by: nothing goes until that's confirmed
    const swap = page
        .getByRole("button", { name: mobile ? /^Swap 1\.5/ : "Swap", exact: !mobile })
        .last();
    await expect(swap).toBeDisabled();
    expect(await askedWithdrawals(page)).toEqual([]);
    await page
        .getByRole(mobile ? "checkbox" : "switch", { name: "I understand, swap anyway" })
        .click();
    await swap.click();
    await expect(page.getByText(/^swap complete$/i)).toBeVisible();
    expect(await askedWithdrawals(page)).toEqual([
        {
            kind: "swapTokens",
            from: CKSOL_LEDGER,
            to: USDC_LEDGER,
            amount: 1_500_000_000n,
            dex: "icpswap",
            minAmountOut: 49_000_000n,
        },
    ]);
});

test("where swaps are restricted, the wallet says so and asks for no quote (swap stubbed)", async ({
    users,
}) => {
    const user = await users.signedIn("restricted");
    const { page, tree } = user;
    await stubMinters(user);
    await locate(user, "GB");
    await openWalletSend(user, "SOL", "Swap");
    await expect(page.getByText(/comply with local laws/)).toBeVisible();
    await page
        .getByRole("textbox", { name: tree === "mobile" ? "Amount to pay" : /you pay/i })
        .fill("1.5");
    await expect(
        page.getByRole("button", { name: /^(Get quote|Swaps aren't available here)$/ }),
    ).toBeDisabled();
});
