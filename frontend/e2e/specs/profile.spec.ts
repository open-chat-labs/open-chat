import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { expectMessage, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf } from "../fixtures/users";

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

test("claiming today's CHIT starts a streak", async ({ users }) => {
    // their own person: a claim can't be made twice in a day
    const a = await users.signedIn("chit");
    await a.page.goto("/");

    if (a.tree === "desktop") {
        await a.page.getByRole("button", { name: /^Claim today's CHIT/ }).click();
        await a.page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(
            a.page.getByRole("button", { name: /^Claimed today · 1 day streak/ }),
        ).toBeVisible();
    } else {
        await a.page.getByRole("button", { name: "CHIT: today's claim is ready" }).click();
        await a.page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(
            a.page.getByText(/1 day streak|1-day streak|Streak\s*1/i).first(),
        ).toBeVisible();
    }
});

// a 1×1 PNG
const PHOTO =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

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
        await a.page.getByRole("button", { name: "Appearance", exact: true }).click();
        await a.page.getByRole("combobox", { name: "Language" }).selectOption("fr");
        await expect(a.page.getByRole("combobox", { name: "Langue" })).toHaveValue("fr");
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
