import type { Browser, BrowserContext, Locator, Page, TestInfo } from "@playwright/test";
import {
    contextOptions,
    expect,
    freshUsername,
    MOBILE_START,
    signUp,
    test,
    treeOf,
    userIdOf,
    type User,
} from "../fixtures/users";
import { closeSheet } from "../fixtures/routes";

// The recovery phrase (#11407), on both trees. Invariants 1, 5 and the order in 6 have unit tests:
// openchat-client/src/utils/recoveryPhrase.spec.ts and app/src/logic/auth/recoveryPhrase.spec.ts.

declare global {
    interface Window {
        /** How often a barePhone's page has used the credential API. */
        __passkeyCalls?: number;
    }
}

/** Everything a page sent or logged. */
function watch(page: Page) {
    const seen: { where: string; data: Buffer }[] = [];
    page.context().on("request", (r) => {
        seen.push({ where: `url ${r.url().slice(0, 80)}`, data: Buffer.from(r.url()) });
        const body = r.postDataBuffer();
        if (body) seen.push({ where: `body ${r.url().slice(0, 80)}`, data: body });
    });
    page.on("console", (m) => seen.push({ where: "console", data: Buffer.from(m.text()) }));
    return seen;
}

/** All of the page's storage, bytes kept as bytes, and whether any private key in it can be read out. */
async function storage(page: Page) {
    const { items, extractable } = await page.evaluate(async () => {
        const items: { where: string; hex: string }[] = [];
        let extractable = 0;
        const hex = (b: Uint8Array) =>
            Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
        const text = (s: string) => hex(new TextEncoder().encode(s));
        const walk = (v: unknown, where: string, depth = 0): void => {
            if (depth > 14 || v === null || v === undefined) return;
            if (typeof v === "string") items.push({ where, hex: text(v) });
            else if (v instanceof CryptoKey)
                extractable += v.type === "private" && v.extractable ? 1 : 0;
            else if (v instanceof ArrayBuffer) items.push({ where, hex: hex(new Uint8Array(v)) });
            else if (ArrayBuffer.isView(v))
                items.push({
                    where,
                    hex: hex(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)),
                });
            else if (v instanceof Map)
                v.forEach((x, k) => {
                    walk(k, where, depth + 1);
                    walk(x, where, depth + 1);
                });
            else if (typeof v === "object")
                for (const [k, x] of Object.entries(v)) {
                    items.push({ where, hex: text(k) });
                    walk(x, `${where}.${k}`, depth + 1);
                }
        };
        for (const s of [localStorage, sessionStorage])
            for (let i = 0; i < s.length; i++) walk(s.getItem(s.key(i)!), `webstorage ${s.key(i)}`);
        walk(document.cookie, "cookie");
        walk(location.href, "url");
        walk(history.state, "history");
        walk(document.documentElement.outerHTML, "page");
        for (const { name } of await indexedDB.databases()) {
            const db = await new Promise<IDBDatabase>((ok, no) => {
                const r = indexedDB.open(name!);
                r.onsuccess = () => ok(r.result);
                r.onerror = () => no(r.error);
            });
            for (const store of db.objectStoreNames) {
                const all = await new Promise<unknown[]>((ok, no) => {
                    const r = db.transaction(store).objectStore(store).getAll();
                    r.onsuccess = () => ok(r.result);
                    r.onerror = () => no(r.error);
                });
                all.forEach((v) => walk(v, `idb ${name}/${store}`));
            }
            db.close();
        }
        return { items, extractable };
    });
    return {
        items: items.map((i) => ({ where: i.where, data: Buffer.from(i.hex, "hex") })),
        extractable,
    };
}

/** Where three of the words turn up in a row, however they're separated. */
function leaks(words: string, places: { where: string; data: Buffer }[]): string[] {
    const list = words.split(" ");
    const runs = [" ", ",", '","', "+", "%20", "\n"].flatMap((separator) =>
        Array.from({ length: 10 }, (_, i) => list.slice(i, i + 3).join(separator)),
    );
    return places.filter((p) => runs.some((run) => p.data.includes(run))).map((p) => p.where);
}

/** A device with no passkeys at all: every use of the credential API is counted, and refused. */
async function barePhone(
    browser: Browser,
    info: TestInfo,
): Promise<User & { context: BrowserContext }> {
    const context = await browser.newContext(contextOptions(info));
    await context.addInitScript(() => {
        localStorage.setItem("openchat_chit_popup", "false");
        window.__passkeyCalls = 0;
        for (const m of ["get", "create"] as const)
            navigator.credentials[m] = () => {
                window.__passkeyCalls!++;
                return Promise.reject(new DOMException("none", "NotAllowedError"));
            };
    });
    return {
        label: "bare",
        tree: treeOf(info),
        context,
        page: await context.newPage(),
        cdp: undefined as never,
        authenticatorId: "",
    };
}

const firstBox = (scope: Page | Locator) =>
    scope.getByRole("textbox", { name: "Recovery phrase 1", exact: true });

/** All 12 words into the first box, which shares them out. */
async function fillPhrase(scope: Page | Locator, words: string) {
    await firstBox(scope).fill(words);
    await expect(
        scope.getByRole("textbox", { name: "Recovery phrase 12", exact: true }),
    ).toHaveValue(words.split(" ")[11]);
}

const DESKTOP = (user: User) => user.tree === "desktop";

/** Where the account's ways to sign in are. */
async function openAccount(user: User) {
    const { page } = user;
    if (DESKTOP(user)) {
        await page.goto("/chats");
        await page
            .getByRole("button", { name: /@e2erp\w+$/ })
            .first()
            .click();
        await page.getByRole("button", { name: /^Sign-in providers/ }).click();
        return;
    }
    await page.goto("/");
    await page.getByRole("tab", { name: "You" }).click();
    await page.getByRole("button", { name: /^Account/ }).click();
}

/** The passkey, in what asks the user to sign in again. */
const passkeyAgain = (user: User) =>
    DESKTOP(user)
        ? user.page.getByRole("button", { name: "Sign in with Passkey" })
        : user.page.getByRole("dialog").getByRole("button", { name: /passkey/i });

/** Signs in again with the phrase, picked from the ways offered or, with `only`, the one way there is. */
async function confirmWithPhrase(user: User, words: string, only = false) {
    const { page } = user;
    if (DESKTOP(user)) {
        const use = page.getByRole("button", { name: "Use a recovery phrase" });
        if (only) await expect(firstBox(page)).toBeVisible();
        if (only)
            await expect(page.getByRole("button", { name: "Sign in with Passkey" })).toHaveCount(0);
        else await use.click();
        await fillPhrase(page, words);
        await page.getByRole("button", { name: "Continue", exact: true }).click();
        return;
    }
    const sheet = page.getByRole("dialog");
    if (!only) await sheet.getByRole("button", { name: "Use a recovery phrase" }).click();
    await fillPhrase(sheet, words);
    if (only)
        await expect(sheet.getByRole("button", { name: "Passkey", exact: true })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Continue", exact: true }).click();
}

async function addPhrase(user: User, action = "Add a recovery phrase"): Promise<string> {
    const { page } = user;
    const word = page.locator(".phrase-word .word");
    await openAccount(user);
    await page.getByRole("button", { name: action }).click();
    await expect(word).toHaveCount(0);
    await expect(page.getByText(/sign in with the old one/)).toHaveCount(
        action.startsWith("Replace") ? 1 : 0,
    );
    await page.getByRole("button", { name: "Generate recovery phrase" }).click();
    // invariant 9: no words until they're linked, so words that were copied always work
    await expect(passkeyAgain(user)).toBeVisible();
    await expect(
        page.getByText(/^Sign in again and we'll create your recovery phrase/),
    ).toBeVisible();
    await expect(word).toHaveCount(0);
    await passkeyAgain(user).click();
    await expect(page.getByText("Recovery phrase linked", { exact: true }).first()).toBeVisible({
        timeout: 60_000,
    });
    await expect(word).toHaveCount(12);
    const words = (await word.allTextContents()).join(" ");
    expect(words.split(" ")).toHaveLength(12);
    await expect(page.getByText(/won't be able to see this phrase again/)).toBeVisible();
    await user.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy phrase" }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(words);
    await closeSheet(user, () =>
        page.getByRole("button", { name: "I've saved my phrase" }).click(),
    );
    await expect(word).toHaveCount(0);
    return words;
}

/**
 * Waits until a recovered `user` is signed in as `userId`, ready for a page.goto() or reload. On v3
 * mobile the signed-out start's steps are still being gone back over then, which aborts a load
 * (see closeSheet).
 */
async function expectRecovered(user: User, userId: string | undefined) {
    await expect
        .poll(() => userIdOf(user).catch((e) => String(e)), { timeout: 60_000 })
        .toBe(userId);
    if (DESKTOP(user)) return;
    await expect.poll(() => user.page.evaluate((): number => history.state?.layer ?? 0)).toBe(0);
}

async function recover(user: User, words: string, from = "/home") {
    const { page } = user;
    if (DESKTOP(user)) {
        await page.goto(from);
        await page.getByRole("button", { name: "Sign in" }).first().click();
        await page.getByRole("button", { name: "Use a recovery phrase" }).click();
        await fillPhrase(page, words);
        await page.getByRole("button", { name: "Continue", exact: true }).click();
        return;
    }
    await page.goto(MOBILE_START);
    await page.getByRole("button", { name: "I already have an account" }).click();
    await page.getByRole("button", { name: /^Recover account/ }).click();
    await fillPhrase(page, words);
    await page.getByRole("button", { name: "Recover account" }).last().click();
}

// invariants 2, 4 and 7
test("words alone recover the account on a device with no passkey, and are kept nowhere", async ({
    users,
    browser,
}, info) => {
    const me = await users.add("me");
    const sentByMe = watch(me.page);
    const username = freshUsername("e2erp");
    await signUp(me, username);
    const userId = await userIdOf(me);
    const words = await addPhrase(me);

    const phone = await barePhone(browser, info);
    const sentByPhone = watch(phone.page);
    await recover(phone, words);
    await expectRecovered(phone, userId);
    expect(await phone.page.evaluate(() => window.__passkeyCalls)).toBe(0);
    await phone.page.reload();
    await expect
        .poll(() => userIdOf(phone).catch((e) => String(e)), { timeout: 60_000 })
        .toBe(userId);

    // the scan finds things when they're there
    expect(
        leaks(words, [{ where: "control", data: Buffer.from(`x${words}x`) }]).length,
    ).toBeGreaterThan(0);
    for (const [who, page, sent] of [
        ["owner", me.page, sentByMe],
        ["phone", phone.page, sentByPhone],
    ] as const) {
        const kept = await storage(page);
        expect(kept.items.some((i) => i.where.startsWith("idb"))).toBe(true);
        expect(leaks(words, [...sent, ...kept.items]), who).toEqual([]);
        expect(kept.extractable, `${who}: private keys that can be read out`).toBe(0);
    }

    // a reviewer can delete the account with nothing but the words
    await openAccount(phone);
    await phone.page.getByRole("button", { name: "Delete account", exact: true }).click();
    if (DESKTOP(phone)) await phone.page.getByRole("button", { name: "Delete account…" }).click();
    for (const next of ["Continue anyway", "Still want to continue", "Keep going"]) {
        await phone.page.getByRole("button", { name: next }).click();
    }
    await phone.page.getByPlaceholder(`@${username}`).fill(username);
    if (DESKTOP(phone))
        await phone.page.getByRole("button", { name: "Re-authenticate & delete" }).click();
    else await phone.page.locator(".footer").getByRole("button").first().click();
    await confirmWithPhrase(phone, words);
    await expect
        .poll(() => userIdOf(phone).catch(() => undefined), { timeout: 60_000 })
        .toBeUndefined();
    expect(await phone.page.evaluate(() => window.__passkeyCalls)).toBe(0);
    // gone, not only signed out
    await recover(phone, words, "/communities");
    await expect(phone.page.getByText("No account uses that recovery phrase.")).toBeVisible({
        timeout: 60_000,
    });
    await phone.context.close();
});

// invariant 3
test("a valid phrase nobody linked makes no session and no account", async ({ browser }, info) => {
    const phone = await barePhone(browser, info);
    await recover(
        phone,
        "legal winner thank year wave sausage worth useful legal winner thank yellow",
    );
    await expect(phone.page.getByText("No account uses that recovery phrase.")).toBeVisible({
        timeout: 60_000,
    });
    await phone.page.reload();
    await expect(
        phone.page
            .getByRole("button", { name: DESKTOP(phone) ? "Sign in" : "I already have an account" })
            .first(),
    ).toBeVisible();
    expect(await userIdOf(phone)).toBeUndefined();

    await recover(phone, "abandon ".repeat(12).trim(), "/communities");
    await expect(phone.page.getByText(/That isn't a recovery phrase/)).toBeVisible();
    await phone.context.close();
});

// invariant 6
test("replacing the phrase stops the old one working", async ({ users, browser }, info) => {
    const me = await users.add("me");
    await signUp(me, freshUsername("e2erp"));
    const userId = await userIdOf(me);
    const old = await addPhrase(me);
    const next = await addPhrase(me, "Replace recovery phrase");
    expect(next).not.toBe(old);
    const [a, b] = await Promise.all([barePhone(browser, info), barePhone(browser, info)]);
    await Promise.all([recover(a, old), recover(b, next)]);
    await expect(a.page.getByText("No account uses that recovery phrase.")).toBeVisible({
        timeout: 60_000,
    });
    await expect.poll(() => userIdOf(b), { timeout: 60_000 }).toBe(userId);
    await a.context.close();
    await b.context.close();
});

// invariant 8, and 4 for signing in again with the phrase
test("someone who recovered with the phrase can add a passkey, confirming with the phrase and nothing else", async ({
    users,
}) => {
    const [me, other] = [await users.add("me"), await users.add("other")];
    await signUp(me, freshUsername("e2erp"));
    const userId = await userIdOf(me);
    const words = await addPhrase(me);
    const sentByOther = watch(other.page);
    // from a guest's dialog in the app, where the test above starts from Landing's
    await recover(other, words, "/communities");
    await expectRecovered(other, userId);
    const { page } = other;
    const methods = () =>
        page.evaluate(
            async () => (await window.__ocTest!.client.getAuthenticationPrincipals()).length,
        );
    await openAccount(other);
    // the phrase this session signed in with can't be unlinked, so it can't be replaced here
    await expect(page.getByRole("button", { name: "Add a passkey" })).toBeVisible();
    await expect(page.getByRole("button", { name: /(Add a|Replace) recovery phrase/ })).toHaveCount(
        0,
    );
    await page.getByRole("button", { name: "Add a passkey" }).click();
    if (DESKTOP(other)) await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByText(/^To approve your new sign-in method/)).toBeVisible();
    await confirmWithPhrase(other, words, true);
    await expect.poll(methods, { timeout: 60_000 }).toBe(3);
    expect(leaks(words, [...sentByOther, ...(await storage(page)).items])).toEqual([]);
});
