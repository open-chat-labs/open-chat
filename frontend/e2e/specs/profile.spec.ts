import type { Locator } from "@playwright/test";
import jsQR from "jsqr-es6";
import { createChannel, createCommunity } from "../fixtures/communities";
import { createPrivateGroup, createPublicGroup, groupOfTwo } from "../fixtures/groups";
import {
    composer,
    composerText,
    expectConfirmed,
    expectMessage,
    messageRow,
    PHOTO as PHOTO_FILE,
    sendPhoto,
    sendText,
} from "../fixtures/messages";
import { chatBalance, fundChat } from "../fixtures/money";
import {
    declineNotifications,
    neverAskedAboutNotifications,
    notificationsOffer,
} from "../fixtures/notifications";
import { expect, test } from "../fixtures/pair";
import { poll, postPoll } from "../fixtures/polls";
import { askToDeleteAccount, openProfile } from "../fixtures/profile";
import { escapeSheet, followLink, openDirectChat, openGroup } from "../fixtures/routes";
import { addPlatformOperator, awardChit } from "../replica/replica.mjs";
import {
    freshUsername,
    passkeyOf,
    passkeysOf,
    signIn,
    userIdOf,
    type Credential,
    type User,
} from "../fixtures/users";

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
test("how calls start and ring is kept, with speaker view offered only where calls have it", async ({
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

    // how calls start and ring is kept the same way
    const camera = page.getByRole("switch", { name: /camera on$/ });
    const microphone = page.getByRole("switch", { name: /mic(rophone)? on$/ });
    await openCallSettings();
    const cameraWas = await camera.getAttribute("aria-checked");
    const microphoneWas = await microphone.getAttribute("aria-checked");
    await camera.click();
    await microphone.click();
    if (tree === "desktop") {
        await page.getByRole("button", { name: /^Siren/ }).click();
    } else {
        await page.getByRole("button", { name: /^Ringtone/ }).click();
        await page.getByRole("menuitemradio", { name: "Siren" }).click();
        await expect(page.getByRole("menuitemradio")).toHaveCount(0);
        await expect(page.getByRole("button", { name: /^Ringtone.*Siren/ })).toBeVisible();
    }
    await openCallSettings();
    await expect(camera).not.toHaveAttribute("aria-checked", cameraWas!);
    await expect(microphone).not.toHaveAttribute("aria-checked", microphoneWas!);
    expect(await page.evaluate(() => localStorage.getItem("openchat_ringtone"))).toBe("siren");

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

const ONE_METHOD = "You have only one way to sign in. Lose it and you lose the account.";

/** Signs `elsewhere` in with the passkey `user` linked since `original`, to the same account. */
async function signInWithLinkedPasskey(
    user: User,
    original: Credential,
    elsewhere: User,
): Promise<void> {
    const linked = (await passkeysOf(user)).filter(
        ({ credentialId }) => credentialId !== original.credentialId,
    );
    expect(linked).toHaveLength(1);
    await signIn(elsewhere, linked[0]);
    expect(await userIdOf(elsewhere)).toBe(await userIdOf(user));
}

// #10834 invariant 2: unlinking asks the user to sign in again first, and isn't offered for the
// way this session signed in. A linked passkey signs in to the account it was linked to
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
        const original = await passkeyOf(a);
        await openYouPage(a, "Account");
        await expect(a.page.getByText("This session")).toBeVisible();
        await expect(a.page.getByText(ONE_METHOD)).toBeVisible();
        await expect(a.page.getByRole("button", { name: "Add a recovery email" })).toBeVisible();
        await expect(a.page.getByRole("button", { name: /^Unlink/ })).toHaveCount(0);

        // a new passkey, confirmed with the one this session signed in with
        await a.page.getByRole("button", { name: "Add a passkey" }).click();
        await a.page.getByRole("button", { name: "Passkey", exact: true }).click();
        await expect(a.page.getByText("Passkey linked")).toBeVisible();
        await expect.poll(methods).toBe(before + 1);
        await expect(a.page.getByText(ONE_METHOD)).toHaveCount(0);
        await signInWithLinkedPasskey(a, original, await users.add("elsewhere"));

        await a.page.getByRole("button", { name: "Unlink Passkey" }).click();
        await expect(
            a.page.getByRole("dialog").getByText(/^This will unlink the .+ account/),
        ).toBeVisible();
        expect(await methods()).toBe(before + 1);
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
        await expect(page.getByText(ONE_METHOD)).toBeVisible();
        await expect(page.getByRole("button", { name: "Add an email" })).toBeVisible();
        const original = await passkeyOf(a);

        // a second passkey to unlink, confirmed with the one this session signed in with
        const signInAgain = page.getByRole("button", { name: "Sign in with Passkey" });
        await page.getByRole("button", { name: "Add a passkey" }).click();
        await page.getByRole("button", { name: "Create", exact: true }).click();
        await signInAgain.click();
        await expect(page.getByText("Passkey linked")).toBeVisible();
        await expect.poll(methods).toBe(before + 1);
        await expect(page.getByText(ONE_METHOD)).toHaveCount(0);
        await signInWithLinkedPasskey(a, original, await users.add("elsewhere"));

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

/** What a QR code's image says. */
async function qrText(code: Locator): Promise<string | undefined> {
    const image = await code.evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        const { naturalWidth: width, naturalHeight: height } = img;
        const context = new OffscreenCanvas(width, height).getContext("2d")!;
        context.drawImage(img, 0, 0);
        return { width, height, data: [...context.getImageData(0, 0, width, height).data] };
    });
    return jsQR(Uint8ClampedArray.from(image.data), image.width, image.height)?.data;
}

// #11239
test(
    "inviting friends copies, shares and draws your own link, and says what CHIT each referral earns",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const a = await users.signedIn("a");
        const { page } = a;
        await a.context.grantPermissions(["clipboard-read", "clipboard-write"]);
        await page.addInitScript(() => {
            Object.defineProperty(navigator, "share", {
                value: async ({ url }: ShareData) => {
                    document.documentElement.dataset.shared = url;
                },
            });
        });
        await page.goto("/chats?profile");
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: /^Invite friends/ }).click();
        await expect(dialog.getByText("Becomes a Diamond member").locator("..")).toContainText(
            "5,000",
        );
        await expect(dialog.getByText("Gets lifetime Diamond").locator("..")).toContainText(
            "15,000",
        );

        // the link is the user's own, however it's passed on
        const link = `${new URL(page.url()).origin}/?ref=${await userIdOf(a)}`;
        await dialog.getByRole("button", { name: "Copy", exact: true }).click();
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(link);
        await dialog.getByRole("button", { name: "Share", exact: true }).click();
        await expect(page.locator("html")).toHaveAttribute("data-shared", link);
        await expect
            .poll(() => qrText(dialog.getByRole("img", { name: "QR code for your invite link" })))
            .toBe(link);
    },
);

// Invariant: whoever reads the card gets their own link from it, not the sender's
test("a referral card copies and draws its reader's own link", async ({ pair }) => {
    const { a: sender, b: reader, idA, idB } = pair;
    await openDirectChat(sender, idB);
    await expect(composer(sender)).toBeVisible();
    // only the OpenChat bot sends one, but anyone can forward it
    const forward = async () => {
        const outcome = await sender.page.evaluate(
            (userId) =>
                window.__ocTest!.client.forwardMessageToChats(
                    [{ kind: "direct_chat", userId }],
                    {
                        content: { kind: "user_referral_card" },
                        blockLevelMarkdown: false,
                        ogPreviews: [],
                    },
                    "",
                ),
            idB,
        );
        return outcome.kind;
    };
    // the client refuses it while it hasn't a new chat yet
    await expect.poll(forward).toBe("forwarded");

    await openDirectChat(reader, idA);
    const { page, context } = reader;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const link = `${new URL(page.url()).origin}/?ref=${idB}`;
    await page.getByRole("button", { name: "Copy link" }).last().click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(link);
    await expect.poll(() => qrText(page.getByRole("img", { name: /^QR code/i }).last())).toBe(link);
});

// #11239: the link only, as the page is another site's
test(
    "the profile's About has the version, OpenChat's pages and its metrics, and leads to Privacy",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("a");
        await page.goto("/chats?profile");
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: "About", exact: true }).click();
        const metrics = dialog.getByRole("link", { name: "Metrics" });
        await expect(metrics).toHaveAttribute("href", /tokenterminal\.com\/.*openchat/);
        await expect(metrics).toHaveAttribute("target", "_blank");
        await expect(dialog.getByText(/v\d+\.\d+\.\d+/)).toBeVisible();

        // Features is the home page, whose footer has Privacy
        const opened = page.waitForEvent("popup");
        await dialog.getByRole("link", { name: "Features" }).click();
        const home = await opened;
        await home
            .getByRole("link", { name: /^Privacy/ })
            .first()
            .click();
        await expect(home).toHaveURL(/\/privacy/);
        await expect(home.getByRole("heading", { name: /privacy/i }).first()).toBeVisible();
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
        expect(await qrText(code)).toBe(shared);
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
        // and on the profile their name opens, with when they were last online
        await page.keyboard.press("Escape");
        const card = await openCardFrom(other, diamond.username!);
        await expect(card.getByText("Lifetime", { exact: true })).toBeVisible();
        await expect(card.getByText(/online/i).first()).toBeVisible();
        await page.keyboard.press("Escape");
    } else {
        await page.getByRole("button", { name: "Group details" }).click();
        await page.getByRole("button", { name: /^Members/ }).click();
        const member = page.getByRole("button", { name: new RegExp(`@${diamond.username}$`) });
        await expect(member.getByRole("img", { name: badge })).toBeVisible();
        // and on the profile it opens
        await member.click();
        await expect(page.getByRole("dialog").getByTitle(badge)).toBeVisible();
        await expect(page.getByRole("dialog").getByText(/online/i)).toBeVisible();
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

/** Opens someone's profile card from their avatar by what they said in the open group. */
async function openCardFrom({ page, tree }: User, name: string): Promise<Locator> {
    // the avatar's button, then the name's: put away while they're blocked or suspended
    const person = page.getByRole("button", { name, exact: true }).first();
    const hidden = page.getByRole("button", { name: /^\d+ messages? hidden$/ });
    await expect(person.or(hidden).first()).toBeVisible();
    if (await hidden.isVisible()) await hidden.click();
    await person.click();
    const card = page.getByRole("dialog");
    const handle = tree === "desktop" ? name : `@${name}`;
    await expect(card.getByText(handle, { exact: true }).first()).toBeVisible();
    return card;
}

/** Opens the profile's fields, where what others see is changed. */
async function openOwnFields({ page, tree }: User): Promise<void> {
    if (tree === "desktop") {
        await page.goto("/chats?profile");
        await expect(
            page.getByRole("dialog").getByRole("button", { name: /^Username/ }),
        ).toBeVisible();
    } else {
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        await page.getByRole("button", { name: "Edit profile" }).first().click();
        await expect(page.getByRole("textbox", { name: "Username" })).toBeVisible();
    }
}

test("a new username, bio and photo are on the card others open from messages, mentions and a DM", async ({
    pair,
    users,
}) => {
    const { b: viewer, idB, nameB } = pair;
    // their own person: what they're called changes
    const person = await users.signedIn("person");
    const id = (await userIdOf(person))!;
    const { page, tree } = person;
    const username = freshUsername("e2enew");

    await openOwnFields(person);
    if (tree === "desktop") {
        const dialog = page.getByRole("dialog");
        const save = dialog.getByRole("button", { name: "Save", exact: true });
        await dialog.getByRole("button", { name: /^Username/ }).click();
        await dialog.getByRole("textbox").fill(nameB);
        await save.click();
        await expect(dialog.getByText("That username is taken")).toBeVisible();
        await dialog.getByRole("textbox").fill(username);
        await save.click();
        await expect(dialog.getByRole("button", { name: `Username @${username}` })).toBeVisible();
        await dialog.getByRole("button", { name: /^About Tell/ }).click();
        await dialog.getByRole("textbox").fill("I keep **ducks**");
        await save.click();
        await expect(dialog.getByRole("button", { name: /^About I keep/ })).toBeVisible();
    } else {
        await page.getByRole("textbox", { name: "Username" }).fill(nameB);
        await expect(page.getByText(/taken/i)).toBeVisible();
        await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
        await page.getByRole("textbox", { name: "Username" }).fill(username);
        await page.getByRole("textbox", { name: "Bio" }).fill("I keep **ducks**");
    }
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Change photo" }).click();
    await (await chooser).setFiles(PHOTO_FILE);
    if (tree === "desktop") {
        await page.getByRole("button", { name: "Apply" }).click();
        await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);
    } else {
        await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: "Save changes" }).click();
        await expect(page.getByText("Profile updated")).toBeVisible();
    }

    const groupId = await groupOfTwo(person, viewer, idB, unique("cards"));
    await openGroup(person, groupId);
    // a mention is sent as the user's id
    await sendText(person, `ask @UserId(${id})`);
    await expect(page.locator(`profile-link[user-id="${id}"]`).last()).toBeVisible();

    // on the viewer's device, by their message. The viewer first meets them now: a name changed
    // later reaches people too, which the display name's test waits for
    const theirs = viewer.page;
    await openGroup(viewer, groupId);
    const name = theirs.getByRole("button", { name: username, exact: true });
    await expect(name.first()).toBeVisible();
    await expect(name.first().locator('img[src*="avatar/"]')).toBeVisible();
    const card = await openCardFrom(viewer, username);
    await expect(card.getByRole("strong")).toHaveText("ducks");
    await expect(card.getByText(/^(Joined|Member since)$/i)).toBeVisible();
    await expect(card.getByText(/CHIT/).first()).toBeVisible();
    await escapeSheet(viewer);
    await expect(card).toHaveCount(0);

    await name.nth(1).click();
    await expect(card.getByRole("strong")).toHaveText("ducks");
    await escapeSheet(viewer);
    await expect(card).toHaveCount(0);

    await theirs.locator(`profile-link[user-id="${id}"]`).last().click();
    await expect(card.getByRole("strong")).toHaveText("ducks");

    // on to the DM with them, whose header opens the card too
    await card.getByRole("button", { name: "Message", exact: true }).click();
    await expect(theirs).toHaveURL(new RegExp(`/user/${id}`));
    await expect(composer(viewer)).toBeVisible();
    if (viewer.tree === "desktop") {
        // docked beside the chat, open from the start at this width
        await theirs.getByRole("button", { name: "Hide side panel" }).click();
        await expect(theirs.getByRole("strong")).toHaveCount(0);
        await theirs.getByRole("button", { name: "View profile" }).click();
        await expect(theirs.getByRole("strong")).toHaveText("ducks");
    } else {
        await theirs.getByRole("button", { name: "Contact details" }).click();
        await expect(theirs.getByRole("strong")).toHaveText("ducks");
        await expect(theirs.getByText(`@${username}`).first()).toBeVisible();
    }
});

// Invariant: a background is paid for once, before the first, and changed for nothing after that
test("a profile background is paid for once in CHIT, and is what others see on your card or DM", async ({
    users,
}) => {
    // their own people: one spends CHIT, and the other sets the price, which the seed doesn't
    const [a, viewer] = await Promise.all([users.signedIn("a"), users.signedIn("viewer")]);
    const [id, viewerId] = (await Promise.all([userIdOf(a), userIdOf(viewer)])) as [string, string];
    const { page, tree } = a;
    const [BACKGROUND, PRICE] = [2, 50_000];
    addPlatformOperator(viewerId);
    await viewer.page.evaluate(
        ([item, price]) => window.__ocTest!.client.setPremiumItemCost(item, price),
        [BACKGROUND, PRICE],
    );
    // enough for one, and not for two
    awardChit(id, PRICE + 10_000, unique("quest"));

    const change = page.getByRole("button", { name: "Change cover" });
    const pay = page.getByRole("button", { name: "Pay", exact: true });
    /** The saved background on `user`'s screen, by its id. */
    const shown = async (user: User) => {
        const cover = user.page.locator('[style*="profile_background/"]').last();
        return /profile_background\/\d+/.exec((await cover.getAttribute("style"))!)![0];
    };
    /** Picks a photo, from the chooser `open` opens. */
    const choose = async (open: () => Promise<void>) => {
        const chooser = page.waitForEvent("filechooser");
        await open();
        await (await chooser).setFiles(PHOTO_FILE);
        await page.getByRole("button", { name: tree === "desktop" ? "Apply" : "Done" }).click();
    };

    // the CHIT reaches their device in its own time
    await expect(async () => {
        await openOwnFields(a);
        await change.click();
        await expect(pay).toBeEnabled({ timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    await expect(page.getByText(/use 50,000 of your current CHIT/)).toBeVisible();
    await pay.click();
    await choose(() => page.getByRole("button", { name: "Choose image" }).click());
    const first = await shown(a);

    const groupId = await groupOfTwo(a, viewer, viewerId, unique("background"));
    await openGroup(a, groupId);
    await sendText(a, unique("hello"));
    /** What the other person sees: on the card on desktop, and in the DM's details on a phone. */
    const seen = async () => {
        if (viewer.tree === "desktop") {
            await openGroup(viewer, groupId);
            await openCardFrom(viewer, a.username!);
        } else {
            await openDirectChat(viewer, id);
            await viewer.page.getByRole("button", { name: "Contact details" }).click();
        }
        return shown(viewer);
    };
    expect(await seen()).toBe(first);

    // another, once the app has started again: straight to choosing it
    await openOwnFields(a);
    expect(await shown(a)).toBe(first);
    await choose(() => change.click());
    await expect.poll(() => shown(a)).not.toBe(first);
    const second = await shown(a);
    await expect.poll(seen, { timeout: 60_000 }).toBe(second);
});

// Invariant: blocking from a card in a group puts them out of it, and unblocking lets them back
test("a group's owner blocks someone from their card, and unblocks them again", async ({
    pair,
}) => {
    const { a: owner, b: member, nameB } = pair;
    const groupId = await createPublicGroup(owner, unique("blocking card"));
    const join = member.page.getByRole("button", { name: "Join group", exact: true });
    await openGroup(member, groupId);
    await join.click();
    await sendText(member, unique("hello"));

    await openGroup(owner, groupId);
    const block = async (blocking: boolean) => {
        const card = await openCardFrom(owner, nameB);
        const action = card.getByRole("button", { name: blocking ? /^Block / : /^Unblock/ });
        await action.click();
        // desktop asks first, in the card
        if (owner.tree === "desktop") await action.click();
        // unblocked there, the card stays and offers Block again
        if (owner.tree === "desktop" && !blocking) {
            await expect(card.getByRole("button", { name: /^Block / })).toBeVisible();
        } else {
            await expect(card).toHaveCount(0);
        }
    };
    await block(true);
    await expect(member.page).not.toHaveURL(new RegExp(groupId), { timeout: 60_000 });
    await openGroup(member, groupId);
    await join.click();
    await expect(
        member.page.getByText("Sorry - you have been blocked from this group").first(),
    ).toBeVisible();
    await expect(composer(member)).toHaveCount(0);

    await block(false);
    await expect(async () => {
        await openGroup(member, groupId);
        // the button's gone if an earlier try joined
        await expect(join.or(composer(member))).toBeVisible();
        if (await join.isVisible()) await join.click();
        await expect(composer(member)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("a moderator suspends someone from their profile and lifts it again, and meanwhile they can still link a passkey @mobile-only", async ({
    users,
    moderator,
}) => {
    const person = await users.signedIn("person");
    const id = (await userIdOf(person))!;
    const { page } = person;
    const groupId = await groupOfTwo(
        person,
        moderator,
        (await userIdOf(moderator))!,
        unique("spam"),
    );
    await openGroup(person, groupId);
    await sendText(person, unique("buy my coin"));
    await openGroup(moderator, groupId);
    const restarted = page.waitForEvent("load", { timeout: 120_000 });
    await (await openCardFrom(moderator, person.username!))
        .getByRole("button", { name: "Suspend user" })
        .click();
    const sheet = moderator.page.getByRole("dialog", { name: "Suspend user" });
    await sheet.getByRole("textbox").fill("e2e: spam");
    await sheet.getByRole("button", { name: "Suspend", exact: true }).click();
    await expect(sheet).toHaveCount(0, { timeout: 60_000 });
    await restarted;
    await openDirectChat(person, (await userIdOf(moderator))!);
    await expect(page.getByText("Account suspended").first()).toBeVisible({ timeout: 60_000 });

    // a way to sign in can still be added, and the account's deletion begun
    const methods = () =>
        page.evaluate(
            async () => (await window.__ocTest!.client.getAuthenticationPrincipals()).length,
        );
    const before = await methods();
    await openYouPage(person, "Account");
    await page.getByRole("button", { name: "Add a passkey" }).click();
    await page.getByRole("button", { name: "Passkey", exact: true }).click();
    await expect.poll(methods, { timeout: 60_000 }).toBe(before + 1);

    // lifted: they can write again
    await openGroup(moderator, groupId);
    await (await openCardFrom(moderator, person.username!))
        .getByRole("button", { name: "Un-suspend user" })
        .click();
    await expect(async () => {
        await openGroup(person, groupId);
        await expect(composer(person)).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 90_000 });

    // deleting is offered to a suspended account too, so do it as one
    expect(
        await moderator.page.evaluate(
            (id) => window.__ocTest!.client.suspendUser(id, "e2e: again"),
            id,
        ),
    ).toBe(true);
    await page.reload();
    await openDirectChat(person, (await userIdOf(moderator))!);
    await expect(page.getByText("Account suspended").first()).toBeVisible({ timeout: 60_000 });
    await askToDeleteAccount(person, person.username!);
    await page.getByRole("button", { name: "Passkey", exact: true }).click();
    await expect
        .poll(() => userIdOf(person).catch(() => undefined), { timeout: 90_000 })
        .toBeUndefined();
});

// Invariant: nobody copies their user id thinking it takes tokens
test("a user id is copied only after the warning that it isn't a wallet address", async ({
    pair,
}) => {
    const { b, idB } = pair;
    const { page, tree, context } = b;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openOwnFields(b);
    if (tree === "mobile") await openYou(b);
    const copied = () => page.evaluate(() => navigator.clipboard.readText());
    await page.evaluate(() => navigator.clipboard.writeText("nothing yet"));
    await page.getByRole("button", { name: /^Copy user ID/i }).click();
    await expect(page.getByText("This is not a wallet address")).toBeVisible();
    expect(await copied()).toBe("nothing yet");
    await page.getByRole("button", { name: "I understand, copy" }).click();
    await expect.poll(copied).toBe(idB);
});

/** Opens a phone's You tab. */
async function openYou({ page }: User): Promise<void> {
    await page.goto("/");
    await page.getByRole("tab", { name: "You" }).click();
}

test("storage says what's used of a Diamond member's allowance, and Bots copies the connection details", async ({
    pair,
}) => {
    const { a } = pair;
    const { page, tree, context } = a;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openProfile(a, { desktop: "Storage & cache", mobile: "Storage" });
    if (tree === "desktop") {
        await expect(page.getByText("of 1 GB used")).toBeVisible();
    } else {
        await expect(page.getByRole("meter", { name: "Used" })).toHaveAttribute(
            "aria-valuetext",
            / of 1(\.0+)? ?GB$/i,
        );
    }

    await openProfile(a, { desktop: "Bot configuration", mobile: "Bots" });
    for (const [label, value] of [
        ["IC host URL", /^https?:\/\//],
        ["OpenStorage index canister", /^[a-z0-9]{5}(-[a-z0-9]{3,5})+$/],
        ["OpenChat public key", /^-----BEGIN PUBLIC KEY-----/],
    ] as const) {
        await page.getByRole("button", { name: `Copy ${label}` }).click();
        await expect
            .poll(() => page.evaluate(() => navigator.clipboard.readText()), label)
            .toMatch(value);
    }
    if (tree === "desktop") {
        await expect(page.getByRole("link", { name: "bot development docs" })).toHaveAttribute(
            "href",
            /^https:\/\//,
        );
        await openProfile(a, { desktop: "Your stats", mobile: "" });
        for (const stat of ["Online this month", "Messages sent", "Reported messages"]) {
            await expect(page.getByText(stat).first()).toBeVisible();
        }
    }
});

test("clearing the cache empties it and starts the app again, with the chats loaded afresh", async ({
    pair,
    users,
}) => {
    const { a, idA, b, idB } = pair;
    const text = unique("still here");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await expectConfirmed(a, text);
    // the same person on a device of their own, whose cache this is
    const device = await users.add("device");
    await signIn(device, await passkeyOf(b));
    await openDirectChat(device, idA);
    await expectMessage(device, text);

    const { page, tree } = device;
    await openProfile(device, { desktop: "Storage & cache", mobile: "Storage" });
    // it's filled again by the time the app is back, so leave a mark in it that only emptying takes.
    // A guest's, under the anonymous principal, holds nothing of theirs and is left alone.
    const guests = "openchat_db_2vxsx-fae";
    const mark = "left by the e2e test";
    const markCache = (write: boolean) =>
        page.evaluate(
            async ({ mark, write, guests }) => {
                const done = <T>(request: IDBRequest<T>) =>
                    new Promise<T>((resolve, reject) => {
                        request.onsuccess = () => resolve(request.result);
                        request.onerror = () => reject(request.error);
                    });
                const all = await indexedDB.databases();
                const marked: string[] = [];
                for (const { name } of all) {
                    if (!name?.startsWith("openchat_db_") || name === guests) continue;
                    const db = await done(indexedDB.open(name));
                    const store = db
                        .transaction("externalAchievements", write ? "readwrite" : "readonly")
                        .objectStore("externalAchievements");
                    if (write) await done(store.put(mark, mark));
                    if ((await done(store.get(mark))) === mark) marked.push(name);
                    db.close();
                }
                return marked;
            },
            { mark, write, guests },
        );
    await markCache(true);
    expect(await markCache(false)).toHaveLength(1);
    const restarted = page.waitForEvent("load", { timeout: 60_000 });
    await page
        .getByRole("button", { name: tree === "desktop" ? "Clear cache" : "Clear cached data" })
        .click();
    await restarted;
    await openDirectChat(device, idA);
    await expectMessage(device, text);
    expect(await markCache(false)).toEqual([]);
});

// The settings a browser keeps, and the restricted content choice, which the account does
test("the theme and restricted content picked are kept, and the searches show the content picked", async ({
    users,
    pair,
    moderator,
}) => {
    // their own person: the settings are the account's
    const a = await users.signedIn("a");
    const { page, tree } = a;
    const html = page.locator("html");
    await page.emulateMedia({ colorScheme: "light" });
    const pick = async (theme: "Dark" | "Light" | "System") => {
        await openProfile(a, { desktop: "Appearance", mobile: "Appearance" });
        await page
            .getByRole(tree === "desktop" ? "button" : "tab", { name: theme })
            .first()
            .click();
    };
    await pick("Dark");
    await expect(html).toHaveAttribute("data-mode", "dark");
    await page.reload();
    await expect(html).toHaveAttribute("data-mode", "dark");
    await pick("Light");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect(html).toHaveAttribute("data-mode", "light");
    await pick("System");
    await expect(html).toHaveAttribute("data-mode", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await expect(html).toHaveAttribute("data-mode", "light");

    // two communities to look for, one of them for adults, and two groups, one of them under review
    const term = unique("x").split(" ").pop()!;
    await createCommunity(pair.a, `Fine ${term}`);
    const adult = await createCommunity(pair.a, `Adult ${term}`);
    const underReview = await createPublicGroup(pair.a, `doubtful g${term}`);
    await createPublicGroup(pair.a, `fine g${term}`);
    const [ADULT, UNDER_REVIEW] = [2, 4];
    const flagged = await moderator.page.evaluate(
        async ({ community, communityFlags, group, groupFlags }) => {
            const client = window.__ocTest!.client;
            return [
                await client.setCommunityModerationFlags(community, communityFlags),
                await client.setGroupModerationFlags(group, groupFlags),
            ];
        },
        {
            community: adult,
            communityFlags: ADULT,
            group: underReview,
            groupFlags: UNDER_REVIEW,
        },
    );
    expect(flagged).toEqual([true, true]);
    /** Looks for them in Explore, and gives the adult one's name there. */
    const explore = async ({ page }: User) => {
        await page.goto("/communities");
        await page
            .getByPlaceholder(
                tree === "desktop" ? "Search by name or description" : "Search communities",
            )
            .fill(term);
        await expect(page.getByText(`Fine ${term}`, { exact: true }).first()).toBeVisible();
        return page.getByText(`Adult ${term}`, { exact: true });
    };
    /** Looks for the groups in the chat list's search, and gives the flagged one there. */
    const searchGroups = async ({ page }: User) => {
        await page.goto("/");
        if (tree === "desktop") {
            await page.getByPlaceholder("Search conversations").fill(term);
        } else {
            await page.getByRole("button", { name: "Search chats, people and groups" }).click();
            await page.getByPlaceholder("Search chats, people and groups").fill(term);
        }
        await expect(
            page.getByRole("button", { name: new RegExp(`fine g${term}`) }).first(),
        ).toBeVisible();
        return page.getByRole("button", { name: new RegExp(`doubtful g${term}`) });
    };
    await expect(await explore(a)).toHaveCount(0);
    await expect(await searchGroups(a)).toHaveCount(0);

    const chats = { desktop: "Chats & calls", mobile: "Chats$" };
    // The app starts from what it cached, then the server's copy of the user replaces it, along with
    // anything picked meanwhile. So wait for that copy, and for another answer to come after it.
    const started = a.context.waitForEvent("response", (r) =>
        Boolean(r.request().postDataBuffer()?.includes("current_user")),
    );
    await openProfile(a, chats);
    await started;
    await page.evaluate(() => window.__ocTest!.client.getAuthenticationPrincipals());
    const flag = (user: User, name: string) => user.page.getByRole("switch", { name });
    await expect(flag(a, "Adult")).toHaveAttribute("aria-checked", "false");
    // each save sends them all, so one waits for the one before
    for (const name of ["Adult", "Under review"]) {
        const saved = a.context.waitForEvent("response", (r) =>
            Boolean(r.request().postDataBuffer()?.includes("set_moderation_flags")),
        );
        await flag(a, name).click();
        await expect(flag(a, name)).toHaveAttribute("aria-checked", "true");
        await saved;
    }

    const device = await users.add("device");
    await signIn(device, await passkeyOf(a));
    await expect(async () => {
        await openProfile(device, chats);
        await expect(flag(device, "Adult")).toHaveAttribute("aria-checked", "true", {
            timeout: 5_000,
        });
        await expect(flag(device, "Under review")).toHaveAttribute("aria-checked", "true");
    }).toPass({ timeout: 60_000 });
    await expect(flag(device, "Offensive")).toHaveAttribute("aria-checked", "false");
    await expect((await explore(device)).first()).toBeVisible();
    await expect((await searchGroups(device)).first()).toBeVisible();
});

test("low bandwidth loads a photo only when it's opened, and hiding blocked users hides them in channels", async ({
    pair,
    users,
}) => {
    // the owner has Diamond: someone new without it can't send photos in public for a day
    const { a: sender, idA } = pair;
    // their own person: their settings, and someone they block
    const reader = await users.signedIn("reader");
    const { page } = reader;
    const communityId = await createCommunity(sender, unique("media"));
    const channelId = await createChannel(sender, communityId, unique("photos"));
    const open = (user: User) => user.page.goto(`/community/${communityId}/channel/${channelId}`);
    await open(reader);
    // on a phone the community's own preview is under it
    await page.getByRole("button", { name: "Join community", exact: true }).last().click();
    await expect(composer(reader)).toBeVisible({ timeout: 60_000 });

    const chats = { desktop: "Chats & calls", mobile: "Chats$" };
    await openProfile(reader, chats);
    const slow = page.getByRole("switch", { name: "Low bandwidth" });
    await slow.click();
    await openProfile(reader, chats);
    await expect(slow).toHaveAttribute("aria-checked", "true");

    const caption = unique("a photo");
    await open(sender);
    await sendPhoto(sender, caption);
    await expectConfirmed(sender, caption);
    let loaded = 0;
    page.on("request", (r) => {
        if (/\/(blobs|files)\//.test(r.url())) loaded++;
    });
    await open(reader);
    await expectMessage(reader, caption);
    const load = page.getByRole("button", { name: "Load image" });
    await expect(load).toBeVisible();
    expect(loaded).toBe(0);
    await load.click();
    await expect(load).toHaveCount(0);
    await expect.poll(() => loaded).toBeGreaterThan(0);

    // blocked, their messages stay in a channel until hiding them is asked for
    await page.evaluate((id) => window.__ocTest!.client.setBlockedInDirectChat(id, true), idA);
    await page.reload();
    await expectMessage(reader, caption);
    await openProfile(reader, chats);
    await page.getByRole("switch", { name: "Hide messages from blocked users" }).click();
    await open(reader);
    await expect(page.getByRole("button", { name: /message hidden$/ })).toBeVisible();
    await expect(page.getByText(caption)).toHaveCount(0);
});

test(
    "Enter sends or starts a line, and a double-click replies or doesn't, as the settings say",
    { tag: "@desktop-only" },
    async ({ pair, users }) => {
        const { a, idA, b } = pair;
        // b on a device of its own: its settings change
        const device = await users.add("device");
        await signIn(device, await passkeyOf(b));
        const { page } = device;
        const text = unique("double");
        await openDirectChat(a, pair.idB);
        await sendText(a, text);
        const replying = page.getByRole("status", { name: /^Replying to/ });
        const toggle = async (name: string) => {
            await openProfile(device, { desktop: "Chats & calls", mobile: "" });
            const setting = page.getByRole("switch", { name });
            const was = await setting.getAttribute("aria-checked");
            await setting.click();
            await expect(setting).not.toHaveAttribute("aria-checked", was!);
            await openDirectChat(device, idA);
            await expectMessage(device, text);
        };

        await openDirectChat(device, idA);
        await messageRow(device, text).getByText(text).dblclick();
        await expect(replying).toBeVisible();
        await toggle("Double-click to reply or edit");
        await expect(replying).toHaveCount(0);
        await messageRow(device, text).getByText(text).dblclick();
        await expect(composer(device)).toBeVisible();
        await expect(replying).toHaveCount(0);

        await toggle("Enter key sends message");
        const [one, two] = [unique("one"), unique("two")];
        await composer(device).fill(one);
        await composer(device).press("Enter");
        await page.keyboard.type(two);
        await expect.poll(() => composerText(device)).toMatch(new RegExp(`${one}\\s*${two}`));
        await composer(device).fill("");
        await toggle("Enter key sends message");
        await sendText(device, two);
        await expectMessage(device, two);
    },
);

// Invariant: turned off here, notifications stay off here
test("this device's notifications are turned off and on again, and stay as they're set", async ({
    users,
    pair,
}) => {
    const device = await users.add("device");
    // a browser that has allowed them, with no push service to reach
    await device.context.addInitScript(() => {
        Object.defineProperty(Notification, "permission", { get: () => "granted" });
        Notification.requestPermission = async () => "granted";
        PushManager.prototype.subscribe = async () => {
            throw new DOMException("no push service in the suite", "AbortError");
        };
    });
    await signIn(device, await passkeyOf(pair.b));
    const row = { desktop: "Chats & calls", mobile: "Notifications" };
    const toggle = device.page.getByRole("switch", { name: "Notifications" });
    await openProfile(device, row);
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await openProfile(device, row);
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await openProfile(device, row);
    await expect(toggle).toHaveAttribute("aria-checked", "true");
});
