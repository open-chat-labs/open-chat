import {
    test as base,
    expect,
    type Browser,
    type BrowserContext,
    type BrowserContextOptions,
    type CDPSession,
    type Locator,
    type Page,
    type TestInfo,
} from "@playwright/test";
import { lease } from "../replica/pool.mjs";
import { leasesDir, ownReplica, poolDir } from "../replica/replica.mjs";
import { standInForEmojiCdn } from "./emoji";

/** The new UI's two trees: src/web (desktop) and src/native (mobile: phones and the native apps). */
export type Tree = "desktop" | "mobile";

/** A passkey, as the virtual authenticator holds it. */
export type Credential = {
    credentialId: string;
    isResidentCredential: boolean;
    rpId?: string;
    privateKey: string;
    userHandle?: string;
    signCount: number;
};

/** One person: their own browser context (storage) and their own virtual passkey authenticator. */
export type User = {
    label: string;
    tree: Tree;
    context: BrowserContext;
    page: Page;
    cdp: CDPSession;
    authenticatorId: string;
    /** Once signed in by signInPooled */
    username?: string;
};

export type Users = {
    tree: Tree;
    /**
     * A new person with an empty authenticator, in this project's browser; `options` add to the
     * project's browser context options.
     */
    add(label: string, options?: BrowserContextOptions): Promise<User>;
    /** A new person, signed in (signInPooled); a Diamond member, or a platform moderator, if asked. */
    signedIn(label: string, options?: { diamond?: boolean; moderator?: boolean }): Promise<User>;
};

// a test's or a worker's info: both say which project it's running in
type ProjectInfo = Pick<TestInfo, "project">;

export function treeOf(info: ProjectInfo): Tree {
    // v3-store is v3 mobile, as an app store build runs it
    return /(mobile|store)$/.test(info.project.name) ? "mobile" : "desktop";
}

// the project's device, for a context the test makes itself
export function contextOptions(info: ProjectInfo): BrowserContextOptions {
    const { baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor } =
        info.project.use;
    return { baseURL, viewport, isMobile, hasTouch, userAgent, deviceScaleFactor };
}

export async function newUser(
    browser: Browser,
    options: BrowserContextOptions,
    label: string,
    tree: Tree,
): Promise<User> {
    const context = await browser.newContext(options);
    // "Achievement unlocked" shows over whatever is above the composer, and stays while the pointer
    // is on it, so a click aimed under it never lands
    await context.addInitScript((key) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, "false");
    }, "openchat_chit_popup");
    await standInForEmojiCdn(context);
    const page = await context.newPage();
    countViteReloads(page);
    // the passkey lives on this session: read it (passkeyOf) before the page closes
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
        options: {
            protocol: "ctap2",
            transport: "internal",
            hasResidentKey: true,
            hasUserVerification: true,
            isUserVerified: true,
            automaticPresenceSimulation: true,
        },
    });
    return { label, tree, context, page, cdp, authenticatorId };
}

// Vite reloads every open page when it bundles a dependency it found late, or when the worker or
// the source it's serving changes. A reload in the middle of a test shows up as a bug in the app
// (one in the middle of sign-up signs the user out, #10580), so the test that saw one fails saying so.
let viteReloads = 0;

function countViteReloads(page: Page): void {
    page.on("websocket", (ws) =>
        ws.on("framereceived", ({ payload }) => {
            if (typeof payload === "string" && payload.includes('"type":"full-reload"')) {
                viteReloads++;
            }
        }),
    );
}

/** A username no earlier run has taken: 5–20 letters, digits and underscores. */
export function freshUsername(prefix: string): string {
    const stamp = Date.now().toString(36);
    const salt = Math.floor(Math.random() * 36 ** 3)
        .toString(36)
        .padStart(3, "0");
    return `${prefix}_${stamp}${salt}`.slice(0, 20);
}

/** The sign-up form's username: the dialog's on desktop, Pick a username's on a phone. */
export const usernameBox = ({ page, tree }: User): Locator =>
    tree === "desktop"
        ? page
              .getByRole("dialog", { name: "Create your account" })
              .getByPlaceholder("Choose a username")
        : page.getByRole("textbox", { name: "Username" });

/**
 * Fills in the sign-up form, opened by "Create account" or by signing in with a method whose
 * identity has no account yet.
 */
export async function createAccount(user: User, username: string): Promise<void> {
    await usernameBox(user).fill(username);
    if (user.tree === "mobile") {
        await expect(user.page.getByText(`@${username} is available`)).toBeVisible();
        await user.page.getByRole("button", { name: "Continue", exact: true }).click();
        return;
    }
    const dialog = user.page.getByRole("dialog", { name: "Create your account" });
    // the dialog has another status, which announces that the account is being created
    await expect(dialog.getByRole("status").filter({ hasText: /^\s*Available\s*$/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Continue" }).click();
}

/**
 * v3 mobile's start screen, signed out: at any of the app's URLs but "/", which is the website's home
 * page in a browser (#11247).
 */
export const MOBILE_START = "/chats";

/** Signs a new user up with a passkey, through the tree's own sign-up, and waits for the app. */
export async function signUp(
    user: User,
    username: string,
    mobilePath = MOBILE_START,
): Promise<void> {
    const page = user.page;
    if (user.tree === "desktop") {
        await page.goto("/home");
        await page.getByRole("button", { name: "Create account" }).first().click();
        await createAccount(user, username);
        await page.waitForURL("**/chats**", { timeout: 90_000 });
    } else {
        await page.goto(mobilePath);
        await page.getByRole("button", { name: "Create account" }).click();
        await createAccount(user, username);
    }
    await expect.poll(() => userIdOf(user), { timeout: 90_000 }).not.toBeUndefined();
}

/**
 * Opens the ways to sign in that aren't a passkey: the dialog, which has them all, or on a phone the
 * screen behind Welcome back. There the one last used is on Welcome back itself, as well.
 */
export async function openOtherWays({ page, tree }: User): Promise<void> {
    if (tree === "desktop") {
        await page.goto("/home");
        await page.getByRole("button", { name: "Sign in" }).first().click();
    } else {
        await page.goto(MOBILE_START);
        await page.getByRole("button", { name: "I already have an account" }).click();
        await page.getByRole("button", { name: "Show more sign in options" }).click();
    }
}

/** Signs in with a passkey this user's authenticator was given (passkeyOf another user). */
export async function signIn(user: User, passkey: Credential): Promise<void> {
    await user.cdp.send("WebAuthn.addCredential", {
        authenticatorId: user.authenticatorId,
        credential: passkey,
    });
    const page = user.page;
    if (user.tree === "desktop") {
        await page.goto("/home");
        await page.getByRole("button", { name: "Sign in" }).first().click();
        await page.getByRole("button", { name: "Sign in with Passkey" }).click();
    } else {
        await page.goto(MOBILE_START);
        await page.getByRole("button", { name: "I already have an account" }).click();
        await page
            .getByRole("button", { name: /passkey/i })
            .first()
            .click();
    }
    await expect.poll(() => userIdOf(user), { timeout: 90_000 }).not.toBeUndefined();
    // and the app has loaded their chats: a call through the client before then can fail (a group
    // created within 200ms of signing in sometimes was), which no person could make that soon.
    // Every user has OpenChatBot's chat. Its row's name goes on with the last message's time, or
    // "Yesterday" or a date once the seed is older, which tells it from other OpenChatBot buttons
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible({
        timeout: 60_000,
    });
}

/** A user from the e2e replica's pool (replica/pool.mjs). */
type PoolUser = {
    username: string;
    userId: string;
    passkey: Credential;
    diamond?: boolean;
    moderator?: boolean;
};

/**
 * Signs `user` in as a pool user no other test in this run has, which is much cheaper than a
 * sign-up: the pool's user canisters already exist. Once the pool is used up, or when the suite
 * isn't on its own replica, signs them up instead. `diamond` asks for one of the pool's Diamond
 * members (public groups, communities), which only the suite's replica has.
 */
export async function signInPooled(
    user: User,
    { diamond = false, moderator = false } = {},
): Promise<void> {
    const pooled: PoolUser | undefined = ownReplica
        ? lease(poolDir, leasesDir, { diamond, moderator })
        : undefined;
    if (pooled === undefined) {
        if (diamond || moderator) {
            throw new Error(
                `No ${diamond ? "Diamond member" : "platform moderator"} left in the pool: the ` +
                    "suite's replica has them (npm run seed), a developer's own replica doesn't",
            );
        }
        user.username = freshUsername(`e2e${user.label.replace(/\W/g, "")}`);
        await signUp(user, user.username);
        return;
    }
    await signIn(user, pooled.passkey);
    expect(await userIdOf(user), "the pool user's id").toBe(pooled.userId);
    user.username = pooled.username;
}

/** Every passkey a user's authenticator holds. */
export async function passkeysOf(user: User): Promise<Credential[]> {
    const { credentials } = await user.cdp.send("WebAuthn.getCredentials", {
        authenticatorId: user.authenticatorId,
    });
    return credentials;
}

/** The passkey a user signed up with. */
export async function passkeyOf(user: User): Promise<Credential> {
    const credentials = await passkeysOf(user);
    expect(credentials).toHaveLength(1);
    return credentials[0];
}

/** The signed-in user's id, from their own client (the OC_E2E hook); undefined until signed in. */
export async function userIdOf(user: User): Promise<string | undefined> {
    try {
        return await user.page.evaluate(async () => {
            const client = window.__ocTest?.client;
            if (client === undefined) return undefined;
            const current = await client.getCurrentUser();
            return current.kind === "created_user" ? current.userId : undefined;
        });
    } catch (err) {
        // the app reloads itself after signing in; ask the page that follows
        if (err instanceof Error && /context was destroyed|navigation/i.test(err.message)) {
            return undefined;
        }
        throw err;
    }
}

/** The suite's `test`: `users.add(label)` makes each person a test needs, closed after it. */
export const test = base.extend<{ users: Users; noViteReload: void }>({
    noViteReload: [
        // Playwright reads a fixture's dependencies from this pattern, and this one has none
        // eslint-disable-next-line no-empty-pattern
        async ({}, use) => {
            const before = viteReloads;
            await use();
            expect(
                viteReloads - before,
                "the dev server reloaded the page during this test: a dependency it hadn't bundled " +
                    "(optimizeDeps in app/vite.config.ts), or source edited while the suite ran",
            ).toBe(0);
        },
        { auto: true },
    ],
    users: async ({ browser }, use, testInfo) => {
        const made: User[] = [];
        const tree = treeOf(testInfo);
        const add = async (label: string, options?: BrowserContextOptions) => {
            const user = await newUser(
                browser,
                { ...contextOptions(testInfo), ...options },
                label,
                tree,
            );
            made.push(user);
            return user;
        };
        await use({
            tree,
            add,
            async signedIn(label, options) {
                const user = await add(label);
                await signInPooled(user, options);
                return user;
            },
        });
        for (const user of made) await user.context.close();
    },
});

export { expect };
