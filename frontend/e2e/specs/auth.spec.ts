import {
    createAccount,
    freshUsername,
    passkeyOf,
    signIn,
    signUp,
    test,
    userIdOf,
    expect,
} from "../fixtures/users";
import { internetIdentityContext, signInWithInternetIdentity } from "../fixtures/internetIdentity";
import { ethereumWallet, signInWithWallet, solanaWallet } from "../fixtures/wallets";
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
        await page.goto("/");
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

test("someone new signs up with Internet Identity, and signs back in with it on another device @desktop-only", async ({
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
    await expect(
        second.page.getByRole("button", { name: new RegExp(`@${username}$`) }),
    ).toBeVisible();
    await expect(second.page.getByRole("dialog", { name: "Create your account" })).toHaveCount(0);
});

for (const [chain, wallet, a] of [
    ["Ethereum", ethereumWallet, "an"],
    ["Solana", solanaWallet, "a"],
] as const) {
    test(`someone new signs up with ${a} ${chain} wallet, and signs back in with it on another device @desktop-only`, async ({
        users,
    }) => {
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
        await expect(
            second.page.getByRole("button", { name: new RegExp(`@${username}$`) }),
        ).toBeVisible();
        await expect(second.page.getByRole("dialog", { name: "Create your account" })).toHaveCount(
            0,
        );
    });
}
