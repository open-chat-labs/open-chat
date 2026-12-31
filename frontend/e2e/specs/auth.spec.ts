import { devices } from "@playwright/test";
import { expect, test } from "../fixtures/pair";
import {
    createAccount,
    freshUsername,
    MOBILE_START,
    passkeyOf,
    signIn,
    signUp,
    userIdOf,
    usernameBox,
    type User,
} from "../fixtures/users";
import { internetIdentityContext, signInWithInternetIdentity } from "../fixtures/internetIdentity";
import { followLink } from "../fixtures/routes";
import { ethereumWallet, signInWithWallet, solanaWallet } from "../fixtures/wallets";
import { askToDeleteAccount, openSignInMethods, signOut } from "../fixtures/profile";
import { ownReplica, seedMeta } from "../replica/replica.mjs";

test("a new user signs up with a passkey and signs back in with it on another device", async ({
    users,
}) => {
    const first = await users.add("first");
    await signUp(first, freshUsername("e2eauth"));
    const userId = await userIdOf(first);

    const again = await users.add("again");
    await signIn(again, await passkeyOf(first));
    expect(await userIdOf(again)).toBe(userId);
});

/** Whoever is signed out is offered both ways in. */
async function expectSignedOut(user: User) {
    const { page, tree } = user;
    await expect(
        page
            .getByRole("button", { name: tree === "desktop" ? "Sign in" : "Create account" })
            .first(),
    ).toBeVisible({ timeout: 60_000 });
    expect(await userIdOf(user).catch(() => undefined)).toBeUndefined();
}

/** Signed in to the app, and not asked to make an account. */
async function expectInApp(user: User, username: string) {
    await expect(
        user.tree === "desktop"
            ? user.page.getByRole("button", { name: new RegExp(`@${username}$`) })
            : user.page.getByRole("tab", { name: "You" }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(usernameBox(user)).toHaveCount(0);
}

/** OpenChatBot tells a referrer that the person they referred has joined. */
async function expectToldOfReferral(referrer: User, username: string) {
    await referrer.page.goto(referrer.tree === "desktop" ? "/chats" : "/");
    await referrer.page.getByRole("button", { name: /^OpenChatBot \S/ }).click();
    await expect(
        referrer.page
            .getByText(new RegExp(`${username} has just registered with your referral code`))
            .last(),
    ).toBeVisible({ timeout: 90_000 });
}

// Invariant: a recovery email that isn't an address stops the sign-up, and a good one is kept for its
// owner to confirm
test("someone who gives a recovery email when signing up is asked to confirm it afterwards", async ({
    users,
}) => {
    const joining = await users.add("joining");
    const { page, tree } = joining;
    const desktop = tree === "desktop";
    const username = freshUsername("e2email");
    const email = `${username}@example.com`;

    await page.goto(desktop ? "/" : MOBILE_START);
    await page.getByRole("button", { name: "Create account" }).first().click();
    const form = desktop ? page.getByRole("dialog", { name: "Create your account" }) : page;
    const emailBox = form.getByRole("textbox", {
        name: desktop ? /^Email/ : "Recovery email, optional",
    });
    const go = form.getByRole("button", { name: "Continue", exact: true });
    await form.getByRole("textbox", { name: desktop ? /^Username/ : "Username" }).fill(username);
    await expect(
        form.getByText(desktop ? /^\s*Available\s*$/ : `@${username} is available`),
    ).toBeVisible();
    await emailBox.fill("not an address");
    await expect(go).toBeDisabled();
    await emailBox.fill(email);
    await go.click();
    await expect.poll(() => userIdOf(joining), { timeout: 90_000 }).not.toBeUndefined();

    if (desktop) {
        // asked straight away, and from the profile for whoever leaves it for later
        const ask = page.getByRole("dialog", { name: "Confirm your recovery email" });
        await expect(ask.getByText(email)).toBeVisible();
        await ask.getByRole("button", { name: "Later" }).click();
        // which says it isn't saved until then
        await ask.getByRole("button", { name: "Close" }).last().click();
        await page.getByRole("button", { name: new RegExp(`@${username}$`) }).click();
        await page.getByRole("button", { name: /^Sign-in providers/ }).click();
        await page.getByRole("button", { name: "Add an email" }).click();
        await expect(page.getByRole("dialog").getByRole("textbox")).toHaveValue(email);
    } else {
        await openSignInMethods(joining);
        await page.getByRole("button", { name: "Add a recovery email" }).click();
        await expect(page.getByRole("dialog").getByText(email)).toBeVisible();
    }
});

// Invariants: a sign-up walked away from leaves nobody signed in; a passkey without an account goes
// on to make one, and never signs in to nothing
test("a sign-up left part way signs nobody in, and its passkey goes on to make the account later", async ({
    pair,
    users,
}) => {
    const { a: referrer } = pair;
    const newcomer = await users.add("newcomer");
    const { page, context, tree } = newcomer;
    const desktop = tree === "desktop";
    const username = freshUsername("e2elater");
    const form = desktop ? page.getByRole("dialog", { name: "Create your account" }) : page;
    const nameBox = form.getByRole("textbox", { name: desktop ? /^Username/ : "Username" });
    const go = form.getByRole("button", { name: "Continue", exact: true });
    const register = async (name: string) => {
        await nameBox.fill(name);
        await expect(
            form.getByText(desktop ? /^\s*Available\s*$/ : `@${name} is available`),
        ).toBeVisible();
        await go.click();
    };

    // the passkey is made, then the account can't be
    let asked = 0;
    await context.route(/\/api\/v\d\/.*\/call$/, async (route) => {
        if (route.request().postDataBuffer()?.includes("register_user")) {
            asked++;
            await route.abort();
        } else {
            await route.continue();
        }
    });
    // on desktop, in the marketing page's own dialog
    await page.goto(desktop ? "/home" : MOBILE_START);
    await page.getByRole("button", { name: "Create account" }).first().click();
    await register(freshUsername("e2efirst"));
    await expect(form.getByRole("alert")).toBeVisible({ timeout: 90_000 });
    expect(asked).toBeGreaterThan(0);
    const passkey = await passkeyOf(newcomer);

    // walking away signs the passkey's identity out, which starts the app again
    const left = page.waitForEvent("load");
    await form.getByRole("button", { name: desktop ? "Close" : "Back", exact: true }).click();
    await left;
    await expect(nameBox).toHaveCount(0);
    await expectSignedOut(newcomer);
    await page.reload();
    await expectSignedOut(newcomer);
    await expect(nameBox).toHaveCount(0);
    await context.unroute(/\/api\/v\d\/.*\/call$/);

    // signing in with that passkey asks for the account it hasn't got, from the front page too (#11452)
    await page.goto(desktop ? "/" : MOBILE_START);
    await page
        .getByRole("button", { name: desktop ? "Sign in" : /have an account/ })
        .first()
        .click();
    await page.getByRole("button", { name: /^Sign in with passkey/i }).click();
    await expect(nameBox).toBeVisible({ timeout: 60_000 });
    if (desktop) {
        await form.getByRole("textbox", { name: "Referrer" }).fill(referrer.username!);
        await form.getByRole("option", { name: new RegExp(`@${referrer.username}$`) }).click();
    } else {
        await page.getByRole("button", { name: /^Did someone refer you/ }).click();
        const sheet = page.getByRole("dialog");
        await sheet.getByPlaceholder("Search name or @username").fill(referrer.username!);
        await sheet.getByRole("button", { name: "Select" }).first().click();
        await sheet.getByRole("button", { name: "That's them" }).click();
    }
    await register(username);
    await expect.poll(() => userIdOf(newcomer), { timeout: 90_000 }).not.toBeUndefined();
    // the same passkey, not a second one
    expect((await passkeyOf(newcomer)).credentialId).toBe(passkey.credentialId);
    await expectToldOfReferral(referrer, username);
});

// #11471 invariant 1
test(
    "leaving the front page while waiting for an emailed link signs out a sign-up that failed",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const leaving = await users.add("leaving");
        const { page, context } = leaving;
        const signUpForm = page.getByRole("dialog", { name: "Create your account" });
        // the passkey is made, then the account can't be
        await context.route(/\/api\/v\d\/.*\/call$/, (route) =>
            route.request().postDataBuffer()?.includes("register_user")
                ? route.abort()
                : route.continue(),
        );
        await page.goto("/home");
        await page.getByRole("button", { name: "Create account" }).first().click();
        const username = freshUsername("e2eleave");
        await signUpForm.getByRole("textbox", { name: /^Username/ }).fill(username);
        await expect(signUpForm.getByText(/^\s*Available\s*$/)).toBeVisible();
        await signUpForm.getByRole("button", { name: "Continue", exact: true }).click();
        await expect(signUpForm.getByRole("alert")).toBeVisible({ timeout: 90_000 });

        // the local backend can't send emails
        await page.evaluate(() => {
            window.__ocTest!.client.generateMagicLink = async () => ({
                kind: "success",
                userKey: new Uint8Array(32),
                code: "123",
                expiration: BigInt(Date.now() + 300_000) * 1_000_000n,
            });
        });
        await signUpForm.getByRole("button", { name: "Sign in", exact: true }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("textbox", { name: /email/i }).fill(`${username}@example.com`);
        await dialog.getByRole("button", { name: "Send sign-in link" }).click();
        await expect(dialog.getByText("Check your inbox")).toBeVisible();

        // signing out starts the app again at the front page
        const startedAgain = page.waitForEvent("load");
        await followLink(leaving, "/communities");
        await startedAgain;
        await expect(page).toHaveURL("/");
        await expectSignedOut(leaving);
        await expect(signUpForm).toHaveCount(0);
    },
);

// #11451 invariants 1 to 3
test("someone who signs up from a referral link sees who invited them, and counts as theirs", async ({
    pair,
    users,
}) => {
    const { a: referrer, idA } = pair;
    const invited = await users.add("invited");
    const { page, tree } = invited;
    const desktop = tree === "desktop";
    const username = freshUsername("e2eref");
    await page.goto(`/?ref=${idA}`);
    // kept, and taken out of the URL: they can come back later without it
    await expect(page).not.toHaveURL(/ref=/);
    await page.goto(desktop ? "/" : MOBILE_START);
    await page.getByRole("button", { name: "Create account" }).first().click();
    if (desktop) {
        const form = page.getByRole("dialog", { name: "Create your account" });
        await expect(form.getByText("Invited by")).toBeVisible();
        await expect(form.getByText(`@${referrer.username}`)).toBeVisible();
        await createAccount(invited, username);
    } else {
        await expect(page.getByText(`${referrer.username} invited you`)).toBeVisible();
        await page.getByRole("textbox", { name: "Username" }).fill(username);
        await expect(page.getByText(`@${username} is available`)).toBeVisible();
        await page.getByRole("button", { name: "Continue", exact: true }).click();
    }
    await expect.poll(() => userIdOf(invited), { timeout: 90_000 }).not.toBeUndefined();
    await expectToldOfReferral(referrer, username);
});

// #11461 invariants 1 to 3
test(
    "Upgrade on /diamond, pressed before the session has loaded, waits for it",
    { tag: "@desktop-only" },
    async ({ pair, users }) => {
        const early = await users.add("early");
        const { page, context } = early;
        const dialog = page.getByRole("dialog");
        const passkey = dialog.getByRole("button", { name: "Sign in with Passkey" });
        // on /diamond the client's messages to its worker, which loads the session, wait until the
        // test lets them go (holding the network back isn't enough: the user is cached)
        await context.addInitScript(() => {
            if (location.pathname !== "/diamond") return;
            const post = Worker.prototype.postMessage;
            const held: (() => void)[] = [];
            Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
                held.push(() => Reflect.apply(post, this, args));
            };
            window.addEventListener("e2e-let-go", () => {
                Worker.prototype.postMessage = post;
                held.forEach((send) => send());
            });
        });
        const letGo = () => page.evaluate(() => window.dispatchEvent(new Event("e2e-let-go")));
        const pressEarly = async () => {
            await page.goto("/diamond");
            await page.getByRole("button", { name: "Upgrade to Diamond" }).click();
        };

        // signed out, which the page knows without its worker
        await pressEarly();
        await expect(passkey).toBeVisible();

        // signed in
        await signIn(early, await passkeyOf(pair.b)); // not a Diamond member
        await pressEarly();
        // the press has been taken in by the time the page next paints
        await page.evaluate(() => new Promise(requestAnimationFrame));
        await expect(dialog).toHaveCount(0);
        await letGo();
        await expect(page).toHaveURL(/\?diamond/, { timeout: 60_000 });
        await expect(dialog.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
        await expect(passkey).toHaveCount(0);

        // gone to another page by then: nothing opens over it
        await pressEarly();
        await page.getByRole("link", { name: "FAQs" }).click();
        await expect(page).toHaveURL(/\/faq$/);
        await letGo();
        await expect(page.getByRole("link", { name: "Open OpenChat" })).toBeVisible();
        await expect.poll(() => userIdOf(early), { timeout: 60_000 }).toBe(pair.idB);
        await expect(page).toHaveURL(/\/faq$/);
        await expect(dialog).toHaveCount(0);
    },
);

// Invariant: a linking code signs a device in to the account that asked for it, with a passkey of
// the device's own that signs in anywhere
test("a code from a signed-in account links a phone to it, whose own passkey then signs in", async ({
    pair,
    users,
}) => {
    const { b: owner, idB: ownerId } = pair;
    let code: string;
    if (owner.tree === "desktop") {
        await owner.page.goto("/chats?profile");
        await owner.page.getByRole("button", { name: "Link new device" }).click();
        await owner.page.getByRole("button", { name: "Show code" }).click();
        const shown = owner.page.getByRole("dialog").getByText(/^[A-Z0-9]{3} [A-Z0-9]{3}$/);
        code = (await shown.textContent())!.replace(" ", "");
    } else {
        // the phone app takes a code but doesn't show one (#11013)
        code = await owner.page.evaluate(
            async () => (await window.__ocTest!.client.createAccountLinkingCode())!.value,
        );
    }

    const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
    const phone = await users.add("phone", {
        viewport,
        userAgent,
        deviceScaleFactor,
        isMobile,
        hasTouch,
    });
    await phone.page.goto(MOBILE_START);
    await phone.page.getByRole("button", { name: "I already have an account" }).click();
    await phone.page.getByRole("button", { name: /^Link with existing account/ }).click();
    const box = phone.page.getByRole("textbox", { name: "Linking code" });
    const link = phone.page.getByRole("button", { name: "Link this phone" });

    await box.fill(code === "AAAAAA" ? "BBBBBB" : "AAAAAA");
    await link.click();
    await expect(phone.page.getByRole("alert")).toBeVisible({ timeout: 60_000 });
    expect(await userIdOf(phone)).toBeUndefined();

    await box.fill(code);
    await link.click();
    await expect.poll(() => userIdOf(phone), { timeout: 90_000 }).toBe(ownerId);

    const elsewhere = await users.add("elsewhere");
    await signIn(elsewhere, await passkeyOf(phone));
    expect(await userIdOf(elsewhere)).toBe(ownerId);
});

test("signing out leaves nobody signed in on this device", async ({ pair, users }) => {
    const device = await users.add("device");
    await signIn(device, await passkeyOf(pair.b));
    await signOut(device);
    await expectSignedOut(device);
    await device.page.reload();
    await expectSignedOut(device);
});

// #11247 invariants 1, 2 and 6
test(
    "a phone at / with nobody signed in gets the home page, with the downloads and the Learn pages",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const { page } = await users.add("visitor");
        const downloads = [
            page.getByRole("link", { name: /^Play Store version/ }),
            page.getByRole("link", { name: /^Full version/ }),
        ];
        await page.goto("/");
        for (const download of downloads) await expect(download).toBeVisible();

        // a session that has expired leaves the record that someone's signed in
        await page.evaluate(() => localStorage.setItem("openchat_signed_in", "true"));
        await page.goto("/");
        for (const download of downloads) await expect(download).toBeVisible();

        await page
            .getByRole("link", { name: /^FAQs?$/ })
            .first()
            .click();
        await expect(page).toHaveURL(/\/faq/);
    },
);

// #11247 invariants 3 and 4
test(
    "someone who signs up on the home page on a phone goes on in the app, which / then opens at once",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const joining = await users.add("joining");
        const { page } = joining;
        const you = page.getByRole("tab", { name: "You" });
        await page.goto("/");
        await page.getByRole("button", { name: "Create account" }).first().click();
        // the home page is the desktop site's, and so is its sign-up form
        await createAccount({ ...joining, tree: "desktop" }, freshUsername("e2ehome"));
        await expect(you).toBeVisible({ timeout: 90_000 });

        let loads = 0;
        page.on("load", () => loads++);
        await page.goto("/");
        await expect(you).toBeVisible();
        expect(loads).toBe(1);
    },
);

// Invariant: a guest who opens a page that needs an account signs in and goes on to that page
test(
    "a guest looks around, is offered only the way in a link names, and signs in for a page that needs it",
    { tag: "@desktop-only" },
    async ({ pair, users }) => {
        const guest = await users.add("guest");
        const { page } = guest;
        const dialog = page.getByRole("dialog");
        const passkey = dialog.getByRole("button", { name: "Sign in with Passkey" });
        const others = dialog.getByRole("button", { name: /Internet ID|Ethereum|Solana|NFID/ });
        const signIn = page.getByRole("button", { name: "Sign in" }).first();
        await page.goto("/communities?auth=PASSKEY");
        await expect(signIn).toBeVisible();
        await expect(dialog).toHaveCount(0);
        await signIn.click();
        await expect(passkey).toBeVisible();
        await expect(others).toHaveCount(0);
        await page.goto("/communities?auth=II&auth=ETH");
        await signIn.click();
        await expect(others).toHaveCount(2);
        await expect(passkey).toHaveCount(0);

        await guest.cdp.send("WebAuthn.addCredential", {
            authenticatorId: guest.authenticatorId,
            credential: await passkeyOf(pair.b),
        });
        await page.goto("/wallet");
        await passkey.click();
        await expect.poll(() => userIdOf(guest), { timeout: 90_000 }).toBe(pair.idB);
        await expect(page).toHaveURL(/\/wallet/);
        await expect(dialog).toHaveCount(0);
    },
);

// #11015: ?auth= narrows a phone browser's ways in, as it does the sign-in dialog's
test(
    "a link that names ways to sign in has a phone's browser offer only those",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const { page } = await users.add("restricted");
        const others = page.getByRole("button", {
            name: /^Sign in with (Internet Identity|NFID|Ethereum|Solana)|options$/,
        });
        const passkey = page.getByRole("button", { name: /^Sign in with passkey/i });
        const open = page.getByRole("button", { name: "I already have an account" });
        await page.goto(`${MOBILE_START}?auth=PASSKEY`);
        await open.click();
        await expect(passkey).toBeVisible();
        await expect(others).toHaveCount(0);
        await page.goto(`${MOBILE_START}?auth=II&auth=ETH`);
        await open.click();
        await expect(others).toHaveText([/Internet Identity/, /Ethereum/]);
        await expect(passkey).toHaveCount(0);
        // nor is there a way round it: a new account would be made with a passkey
        await expect(page.getByRole("button", { name: "Create an account" })).toHaveCount(0);
    },
);

// #11036 invariants 1 and 2: a guest's Sign in, opened in the app and not on Landing. The username
// goes in before the language is picked: the app mustn't start over while a slow language loads,
// and a language picked meanwhile is the one it ends up in
test(
    "a language picked in the sign-in dialog keeps what was typed, and is the app's once signed up",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page, context } = await users.add("a");
        // French arrives when the test lets it
        let letFrenchLoad = () => {};
        const french = new Promise<void>((resolve) => (letFrenchLoad = resolve));
        let frenchAsked = false;
        await context.route(/\/fr(-[\w-]+\.js|\.json)(\?.*)?$/, async (route) => {
            frenchAsked = true;
            await french;
            await route.continue();
        });
        await page.goto("/communities");
        await page.getByRole("button", { name: "Sign in" }).first().click();
        await page.getByRole("button", { name: "Create an account" }).click();
        const dialog = page.getByRole("dialog");
        const username = dialog.getByRole("textbox").first();
        const name = freshUsername("langue");
        await username.fill(name);
        await expect(
            dialog.getByRole("status").filter({ hasText: /^\s*Available\s*$/ }),
        ).toBeVisible();

        const language = dialog.getByRole("combobox");
        const html = page.locator("html");
        await language.selectOption({ label: "Français" });
        await expect.poll(() => frenchAsked).toBe(true);
        // past the 200ms after which svelte-i18n calls itself loading
        await page.waitForTimeout(1_000);
        await expect(username).toHaveValue(name);
        await language.selectOption({ label: "Deutsch" });
        await expect(html).toHaveAttribute("lang", "de");
        letFrenchLoad();
        await page.waitForTimeout(1_000);
        await expect(html).toHaveAttribute("lang", "de");

        await language.selectOption({ label: "Français" });
        await expect(html).toHaveAttribute("lang", "fr");
        await expect(language).toHaveValue("fr");
        await expect(username).toHaveValue(name);

        await username.press("Enter");
        await expect(page.getByRole("button", { name: "Portefeuille" })).toBeVisible({
            timeout: 90_000,
        });
    },
);

// #11063 invariants 1 and 2, in the sign-in dialog's menu and Welcome's
test("a language that fails to load says so, and can be picked again", async ({ users }) => {
    const { page, context, tree } = await users.add("a");
    const french = /\/fr(-[\w-]+\.js|\.json)(\?.*)?$/;
    await context.route(french, (route) => route.abort());
    const html = page.locator("html");
    const menu = page.getByRole("dialog").getByRole("combobox");

    if (tree === "desktop") {
        await page.goto("/communities");
        await page.getByRole("button", { name: "Sign in" }).first().click();
        await page.getByRole("button", { name: "Create an account" }).click();
    } else {
        await page.goto(MOBILE_START);
    }
    const pickFrench = async () => {
        if (tree === "desktop") {
            await menu.selectOption("fr");
        } else {
            await page.getByRole("button", { name: /^Language/ }).click();
            await page.getByRole("radio", { name: /Français/ }).click();
        }
    };

    await pickFrench();
    await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(html).toHaveAttribute("lang", /^en/);
    // back on English: picking French again is a change
    if (tree === "desktop") await expect(menu).toHaveValue("en");

    await context.unroute(french);
    await pickFrench();
    await expect(html).toHaveAttribute("lang", "fr");
});

test("someone new signs up with Internet Identity, and signs back in with it on another device", async ({
    users,
}) => {
    test.skip(
        !ownReplica || !seedMeta()?.internetIdentity,
        "needs the seed's Internet Identity build: see the README",
    );
    const first = await users.add("first", internetIdentityContext);
    const passkey = await signInWithInternetIdentity(first);
    expect(passkey).toBeDefined();

    // a new identity has no account yet
    const username = freshUsername("ii");
    await createAccount(first, username);
    await expect.poll(() => userIdOf(first), { timeout: 90_000 }).not.toBeUndefined();
    const userId = await userIdOf(first);

    // a browser that has never seen them, with the identity's passkey: their account, not a new one
    const second = await users.add("second", internetIdentityContext);
    await signInWithInternetIdentity(second, passkey);
    await expect.poll(() => userIdOf(second), { timeout: 90_000 }).toBe(userId);
    await expectInApp(second, username);
});

for (const [chain, wallet, a] of [
    ["Ethereum", ethereumWallet, "an"],
    ["Solana", solanaWallet, "a"],
] as const) {
    test(`someone new signs up with ${a} ${chain} wallet, signs back in with it on another device, and deletes the account with it`, async ({
        users,
    }) => {
        const desktop = users.tree === "desktop";
        // a throwaway key, in both browsers
        const key = wallet();
        const first = await users.add("first");
        await key.install(first);
        await signInWithWallet(first, chain, key);

        // a new wallet has no account yet
        const username = freshUsername(chain.slice(0, 3).toLowerCase());
        await createAccount(first, username);
        await expect.poll(() => userIdOf(first), { timeout: 90_000 }).not.toBeUndefined();
        const userId = await userIdOf(first);

        const second = await users.add("second");
        await key.install(second);
        await signInWithWallet(second, chain, key);
        await expect.poll(() => userIdOf(second), { timeout: 90_000 }).toBe(userId);
        await expectInApp(second, username);

        // signed out, the wallet is the first of the other ways offered: it's the way last used
        await signOut(second);
        await expectSignedOut(second);
        if (desktop) {
            await second.page.goto("/communities");
            await second.page.getByRole("button", { name: "Sign in" }).first().click();
            await expect(
                second.page
                    .getByRole("dialog")
                    .getByRole("button", { name: /^(Internet ID|Ethereum|Solana|NFID)$/ })
                    .first(),
            ).toHaveText(chain);
        } else {
            // above the passkey. Signing out went to the home page
            await second.page.goto(MOBILE_START);
            await second.page.getByRole("button", { name: "I already have an account" }).click();
            await expect(
                second.page.getByRole("button", { name: /^Sign in with/ }).first(),
            ).toHaveAccessibleName(`Sign in with ${chain}`);
        }

        // and it's what deleting the account asks for
        await signInWithWallet(second, chain, key);
        await expect.poll(() => userIdOf(second), { timeout: 90_000 }).toBe(userId);
        await askToDeleteAccount(second, username);
        const again = second.page.getByRole("button", {
            name: desktop ? chain : `${chain} wallet`,
            exact: true,
        });
        await expect(again).toBeVisible();
        const passkey = desktop ? "Sign in with Passkey" : "Passkey";
        await expect(second.page.getByRole("button", { name: passkey, exact: true })).toHaveCount(
            0,
        );
        await again.click();
        await second.page.getByRole("button", { name: key.name, exact: true }).click();
        await expect
            .poll(() => userIdOf(second).catch(() => undefined), { timeout: 90_000 })
            .toBeUndefined();
        // gone, not only signed out: the wallet is offered a new account
        await expectSignedOut(second);
        await signInWithWallet(second, chain, key);
        await expect(usernameBox(second)).toBeVisible({ timeout: 60_000 });
    });
}
