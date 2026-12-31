import { createPrivateGroup, openGroupDetails } from "../fixtures/groups";
import { messageRow, sendPhoto } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { followLink, openDirectChat } from "../fixtures/routes";
import { MOBILE_START } from "../fixtures/users";

// The browser's back on a phone (#11170): screens with no URL of their own, sheets and menus close
// one at a time, as Android's back closes them, before the page is left. The rest of its rules are
// backEntries.spec.ts's.

const tag = "@mobile-only";

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// #11170 invariant 1
test(
    "the browser's back closes a sheet, then the screen under it, then leaves the page",
    { tag },
    async ({ users }) => {
        // a basic member: changing the cover asks them to pay, in a sheet
        const { page } = await users.signedIn("backs-out");
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        const editProfile = page.getByRole("button", { name: "Edit profile" }).first();
        const url = page.url();
        await editProfile.click();
        const name = page.getByRole("textbox", { name: "Display name" });
        await page.getByRole("button", { name: "Change cover" }).click();
        const sheet = page.getByRole("dialog");
        await expect(sheet).toBeVisible();

        await page.goBack();
        await expect(sheet).toHaveCount(0);
        await expect(name).toBeVisible();
        await page.goBack();
        await expect(name).toHaveCount(0);
        await expect(editProfile).toBeVisible();
        expect(page.url()).toBe(url);

        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
        // and the tab is as it was left: Edit profile closed
        await page.getByRole("tab", { name: "You" }).click();
        await expect(editProfile).toBeVisible();
        await expect(name).toHaveCount(0);
    },
);

// #11170 invariants 3 and 4
test(
    "a tab returned to has its screens still open, and the browser's back closes the top one",
    { tag },
    async ({ users }) => {
        const user = await users.signedIn("switches");
        const { page } = user;
        await page.goto("/chats");
        const you = page.getByRole("tab", { name: "You" });
        await you.click();
        const url = page.url();
        await page.getByRole("button", { name: "Edit profile" }).first().click();
        const name = page.getByRole("textbox", { name: "Display name" });
        await expect(name).toBeVisible();

        await followLink(user, "/wallet");
        await expect(page).toHaveURL(/\/wallet$/);
        await you.click();
        await expect(page).toHaveURL(url);
        await expect(name).toBeVisible();
        // its entry follows it a moment later, as below
        await expect.poll(() => page.evaluate(() => history.state?.layer)).toBe(1);

        await page.goBack();
        await expect(name).toHaveCount(0);
        await expect(page).toHaveURL(url);
        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
    },
);

// #11170 invariant 5
test(
    "the browser's back asks before it drops a group's unsaved changes, every time",
    { tag },
    async ({ users }) => {
        const owner = await users.signedIn("changes-mind");
        const { page } = owner;
        const groupId = await createPrivateGroup(owner, "Unsaved changes", []);
        await page.goto("/chats");
        await page.getByRole("button", { name: /^Private Unsaved changes/ }).click();
        await openGroupDetails(owner);
        await page.getByRole("button", { name: "Edit group" }).click();
        const name = page.getByRole("textbox", { name: "Name" });
        await name.fill("Changed");

        const asks = page.getByText("Discard changes?");
        await page.goBack();
        await expect(asks).toBeVisible();
        // back again is Keep editing
        await page.goBack();
        await expect(asks).toHaveCount(0);
        await expect(name).toHaveValue("Changed");
        await page.goBack();
        await expect(asks).toBeVisible();
        await page.getByRole("button", { name: "Discard", exact: true }).click();
        await expect(name).toHaveCount(0);

        // nothing's left over from any of it: the details, then the conversation, then the chats
        await expect(page.getByRole("button", { name: "Edit group" })).toBeVisible();
        await page.goBack();
        await expect(page.getByRole("button", { name: "Edit group" })).toHaveCount(0);
        await expect(page).toHaveURL(new RegExp(groupId));
        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
    },
);

// #11170 invariant 7
test(
    "the browser's back goes to the page before after a reload with a screen open",
    { tag },
    async ({ users }) => {
        const { page } = await users.signedIn("reloads");
        await page.goto("/chats");
        await page.getByRole("tab", { name: "You" }).click();
        const editProfile = page.getByRole("button", { name: "Edit profile" }).first();
        await editProfile.click();
        await page.getByRole("button", { name: "Change cover" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        // its entry is in the history a moment after it shows: Chrome loses its place in the
        // history when one is pushed as a reload starts, sooner than anyone reloads
        await expect.poll(() => page.evaluate(() => history.state?.layer)).toBe(2);

        await page.reload();
        await expect(editProfile).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
    },
);

// #11170 invariant 8
test("the browser's back goes back a step before signing in", { tag }, async ({ users }) => {
    const { page } = await users.add("not-in-yet");
    await page.goto(MOBILE_START);
    await page.getByRole("button", { name: "Create account" }).click();
    const username = page.getByRole("textbox", { name: "Username" });
    await expect(username).toBeVisible();

    await page.goBack();
    await expect(username).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
});

// #11170 invariant 10
test(
    "the browser's back from a You tab screen at its own URL goes to the You tab",
    { tag },
    async ({ users }) => {
        const { page } = await users.signedIn("opens-rows");
        await page.goto("/chats");
        await page.getByRole("tab", { name: "You" }).click();
        const url = page.url();
        const back = page.getByRole("button", { name: "Back" });
        const diamond = page.getByRole("button", { name: /^Diamond membership/ });
        for (const [row, at] of [
            [diamond, /\?diamond$/],
            [page.getByRole("button", { name: "CHIT", exact: true }), /\?profile=chit$/],
        ] as const) {
            await row.click();
            await expect(page).toHaveURL(at);
            await page.goBack();
            await expect(page).toHaveURL(url);
            // the screen slides off after the URL has changed (motion.ts's POP_MS), with its arrow
            await expect(back).toHaveCount(0);
        }

        // closed by its own arrow, it leaves nothing for back to stop at
        await diamond.click();
        await expect(page).toHaveURL(/\?diamond$/);
        await back.click();
        await expect(page).toHaveURL(url);
        await page.goBack();
        await expect(page).toHaveURL(/\/chats$/);
    },
);

// #11170 invariant 11
test(
    "the browser's back closes a photo open full screen, and the conversation stays",
    { tag },
    async ({ pair }) => {
        const { a, idB } = pair;
        const { page } = a;
        const caption = unique("zooms");
        await openDirectChat(a, idB);
        await sendPhoto(a, caption);
        await messageRow(a, caption)
            .getByRole("button", { name: /^Open image/ })
            .click();
        const viewer = page.getByRole("dialog", { name: /^Image from/ });
        await expect(viewer).toBeVisible();
        // its entry follows it a moment later, as above
        await expect.poll(() => page.evaluate(() => history.state?.layer)).toBe(1);

        await page.goBack();
        await expect(viewer).toHaveCount(0);
        await expect(messageRow(a, caption)).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`${idB}$`));
    },
);
