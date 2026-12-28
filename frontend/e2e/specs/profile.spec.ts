import jsQR from "jsqr-es6";
import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, sendText } from "../fixtures/messages";
import { chatBalance, fundChat } from "../fixtures/money";
import {
    declineNotifications,
    neverAskedAboutNotifications,
    notificationsOffer,
} from "../fixtures/notifications";
import { expect, test } from "../fixtures/pair";
import { poll, postPoll } from "../fixtures/polls";
import { followLink, openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Profile and CHIT (#10550 phase 3): what someone changes about themselves is what others see,
// and the daily CHIT claim.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

test("a new display name reaches the people you chat with", async ({ users }) => {
    // their own people: the pair's display names are what other specs see
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = (await Promise.all([userIdOf(a), userIdOf(b)])) as [string, string];
    const text = unique("hello");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await openDirectChat(b, idA);
    await expectMessage(b, text);
    const name = unique("Shown As").slice(0, 20);

    if (a.tree === "desktop") {
        // the rail's own-profile button, named by display name and @handle
        await a.page.getByRole("button", { name: new RegExp(`@${a.username}$`) }).click();
        await a.page.getByRole("button", { name: /^Display name/ }).click();
        await a.page.getByPlaceholder("Add a display name").fill(name);
        await a.page.getByRole("button", { name: "Save", exact: true }).click();
    } else {
        await a.page.goto("/");
        await a.page.getByRole("tab", { name: "You" }).click();
        await a.page.getByRole("button", { name: "Edit profile" }).first().click();
        await a.page.getByRole("textbox", { name: "Display name" }).fill(name);
        await a.page.getByRole("button", { name: "Save changes" }).click();
    }

    // other people's summaries are refreshed once a minute (USER_UPDATE_INTERVAL), the first a
    // minute after the page loads
    await expect(b.page.getByText(name).first()).toBeVisible({ timeout: 90_000 });
});

/** Claims today's CHIT from the app's root, leaving CHIT open (a dialog, or a pushed screen). */
async function claimChit({ page, tree }: User) {
    await page.goto("/");
    if (tree === "desktop") {
        await page.getByRole("button", { name: /^Claim today's CHIT/ }).click();
        await page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(
            page.getByRole("button", { name: /^Claimed today · 1 day streak/ }),
        ).toBeVisible();
    } else {
        await page.getByRole("button", { name: "CHIT: today's claim is ready" }).click();
        await page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(page.getByText(/1 day streak|1-day streak|Streak\s*1/i).first()).toBeVisible();
    }
}

test("claiming today's CHIT starts a streak", async ({ users }) => {
    // their own person: a claim can't be made twice in a day
    await claimChit(await users.signedIn("chit"));
});

// #11245 invariants 1 and 2
test("a partner achievement opens the partner's page, told who the user is", async ({ users }) => {
    const user = await users.signedIn("partner");
    const { page, tree } = user;
    const id = await userIdOf(user);
    await page.goto("/");
    // the CHIT button, which each tree shows once it's signed in
    const chit = page.getByRole("button", {
        name: tree === "desktop" ? /^Claim today's CHIT/ : /^CHIT/,
    });
    await expect(chit).toBeVisible();
    // only a platform operator can add one, so this client is given one before anything asks for them
    await page.evaluate(() => {
        window.__ocTest!.client.getExternalAchievements = async () => [
            {
                id: 1,
                url: "https://partner.example/quest",
                name: "Partner quest",
                chitReward: 5000,
                expires: BigInt(Date.now() + 24 * 60 * 60 * 1000),
                budgetExhausted: false,
            },
        ];
    });
    if (tree === "desktop") {
        await followLink(user, "/chats?chit=earn");
        await page.getByRole("button", { name: /From partners/ }).click();
    } else {
        await chit.click();
        await page.getByRole("button", { name: "View all", exact: true }).click();
    }
    // desktop's "next up" can offer it as well as the list
    const link = page.getByRole("link", { name: /Partner quest/ }).first();
    await expect(link).toHaveAttribute(
        "href",
        `https://partner.example/quest?oc_userid=${id}&oc_username=${user.username}`,
    );
    await expect(link).toHaveAttribute("target", "_blank");
});

/** Streak insurance, from the app's root. */
async function openInsurance({ page, tree }: User) {
    if (tree === "desktop") {
        await page.goto("/chats?chit=insurance");
        return;
    }
    await page.goto("/");
    await page.getByRole("button", { name: /^CHIT/ }).click();
    await page.getByRole("button", { name: /^No insurance/ }).click();
}

// #11049 invariant 1: insurance can't be bought with a streak of 0
test("with no streak, streak insurance can't be bought", async ({ users }) => {
    const a = await users.signedIn("no-streak");
    // enough for a day: no streak is the only reason it's off
    await fundChat(a, 5);
    await openInsurance(a);
    await expect(a.page.getByText(/Balance.*4\.999/)).toBeVisible();
    await expect(a.page.getByRole("button", { name: "Start a streak first" })).toBeDisabled();
});

// #11037 invariant 1: insurance is never bought without the PIN prompt's approval when a PIN is set
test("with a PIN set, streak insurance asks for it: closed buys nothing, given buys the day", async ({
    users,
}) => {
    // their own person: they have a PIN from here on
    const a = await users.signedIn("insured");
    const { page } = a;
    const mobile = a.tree === "mobile";
    await fundChat(a, 5);
    const set = await page.evaluate(
        async () =>
            (await window.__ocTest!.client.setPinNumber({ kind: "no_verification" }, "123456"))
                .kind,
    );
    expect(set).toBe("success");
    const before = await chatBalance(a);

    const buy = page.getByRole("button", {
        name: mobile ? "Buy 1 day · 1 CHAT" : "1 day · pay 1 CHAT",
    });
    const prompt = page.getByRole("dialog", {
        name: mobile ? "Enter your PIN" : /^Enter your pin/,
    });
    const typePin = async (pin: string) => {
        if (mobile) await page.keyboard.type(pin);
        else await prompt.getByLabel("Enter your pin number").pressSequentially(pin);
    };
    // only a streak can be insured; a day is picked to start with
    await claimChit(a);
    if (mobile) await page.getByRole("button", { name: /^No insurance/ }).click();
    else await page.goto("/chats?chit=insurance");

    await buy.click();
    await expect(prompt).toBeVisible();
    if (mobile) await expect(prompt).toContainText("Buy 1 day · 1 CHAT");
    await page.keyboard.press("Escape");
    await expect(prompt).toBeHidden();

    // #11037 invariant 2, #11048 invariant 1: a PIN that's refused says so, and buys nothing
    await buy.click();
    await expect(prompt).toBeVisible();
    await typePin("654321");
    await expect(page.getByText("Pin incorrect - please try again")).toBeVisible();

    await buy.click();
    await expect(prompt).toBeVisible();
    await typePin("123456");
    await expect(prompt).toBeHidden();

    if (mobile) {
        await expect(page.getByRole("button", { name: /^Insured for 1 day/ })).toBeVisible();
    } else {
        await expect(page.getByRole("dialog", { name: "Streak insurance" })).toBeHidden();
    }
    // one day's price and the approval's fee: nothing more for the prompt closed or the PIN refused
    await expect.poll(() => chatBalance(a)).toBe(before - 100_000_000n - 100_000n);
});

// a 1×1 PNG
const PHOTO =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// #11032 invariant 1
test("CHIT earned other than by the daily claim is on its day in the claim calendar", async ({
    users,
}) => {
    const a = await users.signedIn("achiever");
    const { page } = a;
    // a first photo is an achievement
    await page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([data], { type: "image/png" }));
        await window.__ocTest!.client.setUserAvatar(data, url);
    }, PHOTO);

    if (a.tree === "mobile") {
        await page.goto("/");
        // the calendar's at the foot of CHIT, with today picked
        await page.getByRole("button", { name: "CHIT: today's claim is ready" }).click();
    } else {
        await page.goto("/chats?chit=calendar");
        await page.getByRole("button", { name: "Claim today’s CHIT" }).hover();
    }
    const event = page.getByText(/^\d\d:\d\d\s*Upload your profile avatar\s*\+[\d,]+ CHIT$/);
    await expect(event).toBeVisible();
});

test("a new photo shows on your messages in a group and in your DM's header @mobile-only", async ({
    users,
}) => {
    // their own people: the photo would show in other specs
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = (await Promise.all([userIdOf(a), userIdOf(b)])) as [string, string];
    await a.page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([data], { type: "image/png" }));
        await window.__ocTest!.client.setUserAvatar(data, url);
    }, PHOTO);
    // the photo as others load it: its blob's URL, not an identicon or a swatch
    const photo = 'img[src*="avatar/"]';

    const groupId = await groupOfTwo(a, b, idB, unique("Photos"));
    const inGroup = unique("in the group");
    await openGroup(a, groupId);
    await sendText(a, inGroup);
    await openGroup(b, groupId);
    await expectMessage(b, inGroup);
    // other people's summaries are refreshed once a minute (USER_UPDATE_INTERVAL)
    await expect(b.page.locator(`[data-group-head][role="button"] ${photo}`).first()).toBeVisible({
        timeout: 90_000,
    });

    const inDm = unique("in the DM");
    await openDirectChat(a, idB);
    await sendText(a, inDm);
    await openDirectChat(b, idA);
    await expectMessage(b, inDm);
    await expect(
        b.page.getByRole("button", { name: "Contact details" }).locator(photo),
    ).toBeVisible({ timeout: 90_000 });
});

test("your own profile card leads to your settings, where the language picked is kept", async ({
    users,
}) => {
    // their own person: the language would change every label other specs look for
    const a = await users.signedIn("a");
    const id = (await userIdOf(a)) as string;
    await openGroup(a, await createPrivateGroup(a, unique("Language"), []));
    // a mention is sent as the user's id
    await sendText(a, `@UserId(${id}) it's me`);
    await a.page.locator(`profile-link[user-id="${id}"]`).last().click();

    if (a.tree === "desktop") {
        await a.page.getByRole("button", { name: "Edit profile" }).click();
        // the Profile section's Language row, under Account
        await a.page.getByRole("button", { name: /^Language/ }).click();
        await a.page.getByRole("option", { name: /Français/ }).click();
        await expect(a.page.getByRole("button", { name: /^Langue.*Français/ })).toBeVisible();
    } else {
        await a.page.getByRole("button", { name: "Profile", exact: true }).click();
        await expect(a.page).toHaveURL(/\/profile_summary$/);
        await a.page.getByRole("button", { name: /^Appearance/ }).click();
        await a.page.getByRole("button", { name: /^Language/ }).click();
        await a.page.getByRole("radio", { name: /Français/ }).click();
        await expect(a.page.getByRole("button", { name: /^Langue.*Français/ })).toBeVisible();
    }

    await a.page.goto("/");
    await expect(
        a.tree === "desktop"
            ? a.page.getByRole("button", { name: "Portefeuille" })
            : a.page.getByRole("tab", { name: "Vous" }),
    ).toBeVisible();
});

// #10797: the library's strings load in the user's language, as the app's own do
test("a user whose locale is German sees the library's strings in German after a reload", async ({
    users,
}) => {
    // their own person: the language would change every label other specs look for
    const a = await users.signedIn("a");
    await openGroup(a, await createPrivateGroup(a, unique("Sprache"), []));
    await a.page.evaluate(() => localStorage.setItem("openchat_locale", "de"));
    await a.page.reload();
    // the composer's ui.messageComposer.addToMessage, which the app's de.json doesn't have
    await expect(a.page.getByRole("button", { name: "Zur Nachricht hinzufügen" })).toBeVisible();
});

// #11203 invariant 1: the app starts web push for a signed-in browser (core/RouteEffects), and that
// start is the only thing in the new trees that registers the service worker. The push
// subscription, a clicked notification's route and the unsubscribe (invariants 4 and 5) all need it
test("a signed-in browser registers the service worker", async ({ users }) => {
    const a = await users.signedIn("a");
    await expect
        .poll(() =>
            a.page.evaluate(
                async () => (await navigator.serviceWorker.getRegistration()) !== undefined,
            ),
        )
        .toBe(true);
});

// #11203 invariant 2: a browser that has never been asked is asked once, and a no is remembered
test("a browser that hasn't been asked is offered notifications, and a no is remembered", async ({
    users,
}) => {
    const a = await users.signedIn("a");
    const chats = a.page.getByRole("button", { name: /^OpenChatBot \S/ });
    await neverAskedAboutNotifications(a);
    await a.page.reload();
    await expect(notificationsOffer(a)).toBeVisible();

    await declineNotifications(a);
    await a.page.reload();
    // the offer comes before the chats do, so once they're in it isn't coming
    await expect(chats).toBeVisible({ timeout: 60_000 });
    await expect(notificationsOffer(a)).toBeHidden();
});

// #11386 invariant 2: speaker view is offered where the call screen has it (v3 desktop), and not in
// v3 mobile, whose call screen doesn't
test("speaker view for calls is offered only where calls have it, and is kept", async ({
    users,
}) => {
    // their own person: the setting is kept in their browser
    const { page, tree, username } = await users.signedIn("a");
    const openCallSettings = async () => {
        await page.goto("/");
        if (tree === "desktop") {
            await page.getByRole("button", { name: new RegExp(`@${username}$`) }).click();
            await page.getByRole("button", { name: "Chats & calls", exact: true }).click();
        } else {
            await page.getByRole("tab", { name: "You" }).click();
            await page.getByRole("button", { name: "Chats", exact: true }).click();
        }
        await expect(page.getByRole("switch", { name: /camera on$/ })).toBeVisible();
    };
    const speakerView = page.getByRole("switch", { name: /speaker view$/i });

    await openCallSettings();
    if (tree === "mobile") {
        await expect(speakerView).toHaveCount(0);
        return;
    }
    await expect(speakerView).toHaveAttribute("aria-checked", "false");
    await speakerView.click();
    await expect(speakerView).toHaveAttribute("aria-checked", "true");
    await openCallSettings();
    await expect(speakerView).toHaveAttribute("aria-checked", "true");
});

/** Sets the largest font size in Appearance. */
async function largestFontSize({ page, tree, username }: User): Promise<void> {
    await page.goto("/");
    if (tree === "desktop") {
        await page.getByRole("button", { name: new RegExp(`@${username}$`) }).click();
        await page.getByRole("button", { name: "Appearance", exact: true }).click();
        await page.getByRole("button", { name: /Larger$/ }).click();
    } else {
        await page.getByRole("tab", { name: "You" }).click();
        await page.getByRole("button", { name: /^Appearance/ }).click();
        await page.getByRole("tab", { name: "Larger" }).click();
    }
}

// #10794 invariant 2: the library's text follows the font size setting
test("a larger font size makes a poll's question larger", async ({ users }) => {
    // their own person: the setting is kept in their browser
    const a = await users.signedIn("a");
    const groupId = await createPrivateGroup(a, unique("Font size"), []);
    const question = unique("Can you read this?");
    await postPoll(a, groupId, question, ["Yes", "No"]);
    const fontSize = async () => {
        await openGroup(a, groupId);
        return poll(a, question)
            .getByText(question, { exact: true })
            .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    };
    const before = await fontSize();

    await largestFontSize(a);

    expect(await fontSize()).toBeGreaterThan(before);
});

// #10956: at the largest font size the composer's lines don't overlap and its first isn't clipped,
// in the rich-text editor and in the plain text box shown until the editor's code has loaded
test("the composer's lines are spaced for a larger font size", async ({ users }) => {
    // their own person: the setting is kept in their browser
    const a = await users.signedIn("a");
    const groupId = await createPrivateGroup(a, unique("Composer font size"), []);
    const editorCode = /\/RichTextEditor(-[\w-]+\.js|\.svelte)(\?.*)?$/;
    // a draft of several lines, in the text box of this tag
    const measure = async (tag: "TEXTAREA" | "DIV") => {
        await openGroup(a, groupId);
        const box = composer(a);
        await expect(box).toHaveJSProperty("tagName", tag);
        await box.fill("several words to wrap ".repeat(7));
        return box.evaluate((el) => {
            const { fontSize, lineHeight } = getComputedStyle(el);
            return {
                font: parseFloat(fontSize),
                line: parseFloat(lineHeight),
                height: el.clientHeight,
                textHeight: el.scrollHeight,
            };
        });
    };
    await a.context.route(editorCode, (route) => route.abort());
    const before = await measure("TEXTAREA");

    await largestFontSize(a);

    const plain = await measure("TEXTAREA");
    await a.context.unroute(editorCode);
    const rich = await measure("DIV");
    for (const larger of [plain, rich]) {
        expect(larger.font).toBeGreaterThan(before.font);
        expect(larger.line / larger.font).toBeCloseTo(before.line / before.font, 1);
        expect(larger.height).toBeGreaterThan(2 * larger.line);
        expect(larger.textHeight).toBeLessThanOrEqual(larger.height);
    }
});

/**
 * Opens a You tab settings page from the app's root (v3 mobile), by the start of its row's name (a
 * regular expression): the row's label, then its value.
 */
async function openYouPage({ page }: User, row: string): Promise<void> {
    await page.goto("/");
    await page.getByRole("tab", { name: "You" }).click();
    await page.getByRole("button", { name: new RegExp(`^${row}`) }).click();
}

// #10834 invariant 2: unlinking asks the user to sign in again first, and isn't offered for the
// way this session signed in
test(
    "a passkey linked in Account can be unlinked again, signing in again first",
    { tag: "@mobile-only" },
    async ({ users }) => {
        // their own person: their sign-in methods change
        const a = await users.signedIn("a");
        const methods = () =>
            a.page.evaluate(
                async () => (await window.__ocTest!.client.getAuthenticationPrincipals()).length,
            );
        const before = await methods();
        await openYouPage(a, "Account");
        await expect(a.page.getByText("This session")).toBeVisible();
        await expect(a.page.getByRole("button", { name: /^Unlink/ })).toHaveCount(0);

        // a new passkey, confirmed with the one this session signed in with
        await a.page.getByRole("button", { name: "Add a passkey" }).click();
        await a.page.getByRole("button", { name: "Passkey", exact: true }).click();
        await expect(a.page.getByText("Passkey linked")).toBeVisible();
        await expect.poll(methods).toBe(before + 1);

        await a.page.getByRole("button", { name: "Unlink Passkey" }).click();
        await a.page.getByRole("button", { name: "Passkey", exact: true }).click();
        await expect(a.page.getByText("Passkey unlinked")).toBeVisible();
        await expect.poll(methods).toBe(before);
        await expect(a.page.getByRole("button", { name: /^Unlink/ })).toHaveCount(0);
    },
);

// #11229 invariants 1 and 2. A suspended user can still add a way to sign in and delete the
// account, which is how they ask for their data to be erased.
test(
    "a suspended user can still link a passkey and delete their account from the profile",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const [moderator, suspended] = await Promise.all([
            users.signedIn("moderator", { moderator: true }),
            // their own person: they're suspended, then deleted
            users.signedIn("suspended"),
        ]);
        const idSuspended = (await userIdOf(suspended))!;
        expect(
            await moderator.page.evaluate(
                (id) => window.__ocTest!.client.suspendUser(id, "e2e: spam"),
                idSuspended,
            ),
        ).toBe(true);
        // the app knows they're suspended before the profile is opened
        const { page } = suspended;
        await page.reload();
        await openDirectChat(suspended, (await userIdOf(moderator))!);
        await expect(page.getByText("Account suspended").first()).toBeVisible({ timeout: 60_000 });

        // the rail's own-profile button, named by display name and @handle
        await page.getByRole("button", { name: new RegExp(`@${suspended.username}$`) }).click();
        const methods = () =>
            page.evaluate(
                async () => (await window.__ocTest!.client.getAuthenticationPrincipals()).length,
            );
        const before = await methods();

        // a new passkey, confirmed with the one this session signed in with
        await page.getByRole("button", { name: "Sign-in providers" }).click();
        await page.getByRole("button", { name: "Add a passkey" }).click();
        await page.getByRole("button", { name: "Create", exact: true }).click();
        await page.getByRole("button", { name: "Sign in with Passkey" }).click();
        await expect.poll(methods, { timeout: 60_000 }).toBe(before + 1);

        // the steps that offer to stay, then the username typed and signing in again
        await page.getByRole("button", { name: "Delete account", exact: true }).click();
        await page.getByRole("button", { name: "Delete account…" }).click();
        for (const next of ["Continue anyway", "Still want to continue", "Keep going"]) {
            await page.getByRole("button", { name: next }).click();
        }
        await page.getByPlaceholder(`@${suspended.username}`).fill(suspended.username!);
        await page.getByRole("button", { name: "Re-authenticate & delete" }).click();
        await page.getByRole("button", { name: "Sign in with Passkey" }).click();
        // the client signs out only once the account is gone, and stops answering as it does
        await expect
            .poll(() => userIdOf(suspended).catch(() => undefined), { timeout: 90_000 })
            .toBeUndefined();
    },
);

// #11228 invariants 1 and 2: on v3 desktop, Unlink warns and asks the user to sign in again before
// anything is removed, and closing that leaves the method linked and listed
test(
    "unlinking a sign-in method warns and asks you to sign in again, and closing that leaves it linked",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own person: their sign-in methods change
        const a = await users.signedIn("a");
        const { page } = a;
        const methods = () =>
            page.evaluate(
                async () => (await window.__ocTest!.client.getAuthenticationPrincipals()).length,
            );
        const before = await methods();
        // the rail's own-profile button, named by display name and @handle
        await page.getByRole("button", { name: new RegExp(`@${a.username}$`) }).click();
        await page.getByRole("button", { name: /^Sign-in providers/ }).click();
        const unlink = page.getByRole("button", { name: "Unlink", exact: true });
        await expect(unlink).toHaveCount(0);

        // a second passkey to unlink, confirmed with the one this session signed in with
        const signInAgain = page.getByRole("button", { name: "Sign in with Passkey" });
        await page.getByRole("button", { name: "Add a passkey" }).click();
        await page.getByRole("button", { name: "Create", exact: true }).click();
        await signInAgain.click();
        await expect(page.getByText("Passkey linked")).toBeVisible();
        await expect.poll(methods).toBe(before + 1);

        // Unlink warns, in the dialog that asks to sign in again, and removes nothing yet
        const warning = page
            .getByRole("dialog")
            .filter({ hasText: /This will unlink the .+ account you had linked previously/ });
        await unlink.click();
        await expect(warning).toBeVisible();
        expect(await methods()).toBe(before + 1);

        // closed without signing in: still linked, still listed, and nothing said
        await warning.getByRole("button", { name: "Close" }).click();
        await expect(warning).toHaveCount(0);
        await expect(unlink).toBeVisible();
        // counted once, two frames on: a toast is drawn a frame after the row, and goes again well
        // within the time an expect would wait for it
        await page.evaluate(
            () => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))),
        );
        expect(await page.getByText(/unlinked|Couldn’t unlink/).count()).toBe(0);
        expect(await methods()).toBe(before + 1);

        // signed in again: unlinked
        await unlink.click();
        await expect(warning).toBeVisible();
        await signInAgain.click();
        await expect(page.getByText("Passkey unlinked")).toBeVisible();
        await expect.poll(methods).toBe(before);
        await expect(unlink).toHaveCount(0);
    },
);

// #10834: what v2 mobile's profile had that the You tab didn't
test(
    "your stats, the app's version and its About pages are on the You tab",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const a = await users.signedIn("a");
        await openYouPage(a, "User stats");
        await expect(a.page.getByText("Online this month")).toBeVisible();
        await expect(a.page.getByText("Messages sent").first()).toBeVisible();
        await expect(a.page.getByText("Reported messages")).toBeVisible();

        // the version, on the You tab's row and on the page's row for where it runs
        await openYouPage(a, "About OpenChat v\\d");
        await expect(a.page.getByText("Web", { exact: true })).toBeVisible();
        // in a browser the page loads in the tab, as Learn's
        await a.page.getByRole("button", { name: "Whitepaper" }).click();
        await expect(a.page).toHaveURL(/\/whitepaper$/);
    },
);

// #11239
test(
    "inviting friends says what CHIT each referral earns",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("a");
        await page.goto("/chats?profile");
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: /^Invite friends/ }).click();
        await expect(dialog.getByText("Becomes a Diamond member").locator("..")).toContainText(
            "5,000",
        );
        await expect(dialog.getByText("Gets lifetime Diamond").locator("..")).toContainText(
            "15,000",
        );
    },
);

// #11239: the link only, as the page is another site's
test(
    "the profile's About links to OpenChat's metrics, in a new tab",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("a");
        await page.goto("/chats?profile");
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: "About", exact: true }).click();
        const metrics = dialog.getByRole("link", { name: "Metrics" });
        await expect(metrics).toHaveAttribute("href", /tokenterminal\.com\/.*openchat/);
        await expect(metrics).toHaveAttribute("target", "_blank");
    },
);

// #11218: scanning the code brings someone in as invited by you, as opening the shared link does
test(
    "your invite link's QR code on the You tab says the link Share sends",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const a = await users.signedIn("a");
        const { page } = a;
        await page.addInitScript(() => {
            Object.defineProperty(navigator, "share", {
                value: async ({ url }: ShareData) => {
                    document.documentElement.dataset.shared = url;
                },
            });
        });
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        await page.getByRole("button", { name: "Share profile" }).click();
        const root = page.locator("html");
        await expect(root).toHaveAttribute("data-shared", /./);
        const shared = (await root.getAttribute("data-shared")) ?? "";
        expect(shared).toContain(await userIdOf(a));

        await page.getByRole("button", { name: "QR code for your invite link" }).click();
        const code = page
            .getByRole("dialog", { name: "Your invite link" })
            .getByRole("img", { name: "QR Code" });
        await expect(code).toBeVisible();
        const image = await code.evaluate(async (img: HTMLImageElement) => {
            await img.decode();
            const { naturalWidth: width, naturalHeight: height } = img;
            const context = new OffscreenCanvas(width, height).getContext("2d")!;
            context.drawImage(img, 0, 0);
            return { width, height, data: [...context.getImageData(0, 0, width, height).data] };
        });
        const scanned = jsQR(Uint8ClampedArray.from(image.data), image.width, image.height);
        expect(scanned?.data).toBe(shared);
    },
);

// #11031
test("others see a Diamond member's badge by their name in messages, members and chats", async ({
    users,
}) => {
    const [diamond, other] = await Promise.all([
        users.signedIn("diamond", { diamond: true }),
        users.signedIn("other"),
    ]);
    const [diamondId, otherId] = (await Promise.all([userIdOf(diamond), userIdOf(other)])) as [
        string,
        string,
    ];
    const { page, tree } = other;
    const badge = "Lifetime Diamond member";
    const membership = "Lifetime Diamond";

    // messages: by their name over what they send to a group, opening what it's for
    const groupId = await groupOfTwo(diamond, other, otherId, unique("e2e badges"));
    await openGroup(diamond, groupId);
    const text = unique("hello");
    await sendText(diamond, text);
    await openGroup(other, groupId);
    await expectMessage(other, text);
    await page.getByRole("button", { name: badge, exact: true }).first().click();
    const tooltip = page.getByRole("tooltip").filter({ hasText: membership });
    await expect(tooltip).toBeInViewport({ ratio: 1 });

    // members: by their name in the group's members
    if (tree === "desktop") {
        // the side panel, docked at this width: a second badge, beside the message's
        await expect(page.getByRole("button", { name: badge, exact: true })).toHaveCount(2);
    } else {
        await page.getByRole("button", { name: "Group details" }).click();
        await page.getByRole("button", { name: /^Members/ }).click();
        const member = page.getByRole("button", { name: new RegExp(`@${diamond.username}$`) });
        await expect(member.getByRole("img", { name: badge })).toBeVisible();
        // and on the profile it opens
        await member.click();
        await expect(page.getByRole("dialog").getByTitle(badge)).toBeVisible();
    }

    // chats: by their name in the chat list's row for a DM with them
    const dm = unique("hi");
    await openDirectChat(diamond, otherId);
    await sendText(diamond, dm);
    await openDirectChat(other, diamondId);
    await expectMessage(other, dm);
    if (tree === "desktop") {
        const row = page.getByRole("button", { name: new RegExp(`^${diamond.username} `) });
        await expect(row.getByRole("button", { name: badge, exact: true })).toBeVisible();
    } else {
        // the header's, then the row's, where a tap on the badge opens the chat as the row does
        await expect(
            page.getByRole("button", { name: "Contact details" }).getByRole("img", { name: badge }),
        ).toBeVisible();
        await page.goto("/");
        await page.getByRole("img", { name: badge }).click();
        await expect(page).toHaveURL(new RegExp(diamondId));
        await expectMessage(other, dm);
    }
});
