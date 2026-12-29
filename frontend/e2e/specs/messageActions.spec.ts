import { createPublicGroup, groupOfTwo, renameGroup } from "../fixtures/groups";
import {
    composer,
    confirmDelete,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    openMessage,
    pickFrom,
    quickReaction,
    sendText,
    submit,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { closeSheet, openDirectChat, openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// What a message's menu does besides messaging.spec.ts's basics (#10550): copy, share, translate,
// reveal, retry and the rest. The two people are the worker's pair.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const clipboard = (user: User) => user.page.evaluate(() => navigator.clipboard.readText());

test("a deleted message can be revealed and undeleted by its author, and a run of them expanded by others", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("undelete"));
    const texts = [unique("first gone"), unique("second gone")];
    await openGroup(a, groupId);
    for (const text of texts) {
        await sendText(a, text);
        await expectMessage(b, text);
        await messageAction(a, text, "delete");
        await confirmDelete(a);
        await expect(b.page.getByText(text, { exact: true })).toHaveCount(0);
    }

    // b sees one line for the two, which opens into each of them, without what they said
    const placeholders = b.page.getByRole("group").filter({ hasText: /deleted/i });
    const run = b.page.getByRole("button", { name: "2 messages deleted" });
    await run.click();
    await expect(run).toHaveCount(0);
    await expect(placeholders).toHaveCount(2);
    for (const text of texts) await expect(b.page.getByText(text, { exact: true })).toHaveCount(0);

    // a reveals their newer one (the newest message comes first), which nobody else sees, then takes the deletion back
    const mine = a.page.getByRole("group").filter({ hasText: /deleted/i });
    await expect(mine).toHaveCount(2);
    await pickFrom(a, mine.first(), "Reveal message");
    await expectMessage(a, texts[1]);
    await expect(b.page.getByText(texts[1], { exact: true })).toHaveCount(0);
    await pickFrom(a, messageRow(a, texts[1]), "Undelete");
    await expect(messageRow(a, texts[1]).getByRole("button", { name: /deleted/i })).toHaveCount(0);
    await expectConfirmed(a, texts[1]);
    // b opens the chat again: with it open, the message stays deleted for up to a minute (#11463)
    await openGroup(b, groupId);
    await expectMessage(b, texts[1]);
    await expect(b.page.getByText(texts[0], { exact: true })).toHaveCount(0);
});

test("Reply privately answers a group's message in a direct chat with its sender, quoting it", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("in public"));
    const [said, answer, later] = [
        unique("said to all"),
        unique("just to you"),
        unique("to all again"),
    ];
    await openGroup(a, groupId);
    await sendText(a, said);
    await openGroup(b, groupId);
    await expectMessage(b, said);

    await messageAction(b, said, "replyPrivately");
    await expect(b.page).toHaveURL(new RegExp(`/user/${idA}`));
    await expect(b.page.getByRole("status", { name: /^Replying to/ })).toBeVisible();
    await composer(b).fill(answer);
    await submit(b);

    // the group doesn't get it, a's direct chat with b does
    await openDirectChat(a, idB);
    await expect(messageRow(a, answer)).toContainText(said);
    await openGroup(b, groupId);
    await sendText(b, later);
    await openGroup(a, groupId);
    await expectMessage(a, later);
    await expect(a.page.getByRole("group").filter({ hasText: answer })).toHaveCount(0);
});

test(
    "a double-click edits your own message and replies to someone else's",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idA, idB } = pair;
        const [mine, theirs] = [unique("my words"), unique("their words")];
        await openDirectChat(a, idB);
        await sendText(a, mine);
        await openDirectChat(b, idA);
        await sendText(b, theirs);
        await expectConfirmed(a, theirs);
        await expectConfirmed(a, mine);

        await messageRow(a, theirs).getByText(theirs).dblclick();
        await expect(a.page.getByRole("status", { name: /^Replying to/ })).toContainText(theirs);
        await a.page.getByRole("button", { name: "Cancel reply" }).click();

        await messageRow(a, mine).getByText(mine).dblclick();
        await expect(a.page.getByRole("status", { name: "Editing message" })).toBeVisible();
        await expect(composer(a)).toContainText(mine);
        await a.page.getByRole("button", { name: "Cancel edit" }).click();
    },
);

test("any emoji can be picked to react with, past the menu's quick reactions", async ({ pair }) => {
    const { a, b, idB } = pair;
    const text = unique("pick one");
    const groupId = await groupOfTwo(a, b, idB, unique("picking"));
    // loaded again as a member, as b would never see a reaction made before the join has synced (#11522)
    await openGroup(b, groupId);
    await expect(composer(b)).toBeVisible();
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);

    // the menu has at least the four quick reactions the old hover bar had, and a thread's start
    const menu = await openMessage(a, text);
    await expect(menu.getByRole("menuitem", { name: "Reply in thread" })).toBeVisible();
    for (const n of [0, 1, 2, 3]) await expect(quickReaction(a).nth(n)).toBeVisible();

    await a.page
        .getByRole(a.tree === "desktop" ? "menuitem" : "button", {
            name: "More reactions",
        })
        .click();
    await a.page.getByPlaceholder("Search emoji").fill("rocket");
    await a.page.getByRole("button", { name: /^rocket$/i }).click();

    await expect(messageRow(b, text).getByRole("button", { name: /\u{1F680}/u })).toBeVisible();
});

test("a message's text and its link can be copied, and only a public group's message shared", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    await a.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const [open, closed] = [unique("for anyone"), unique("for us")];
    const publicId = await createPublicGroup(a, unique("shareable"));
    const privateId = await groupOfTwo(a, b, idB, unique("not shareable"));

    // the device's share sheet, which a headless browser has none of. It's there before the message
    // is, as on a device: what a message offers isn't worked out again when only this changes
    const deviceShare = () =>
        a.page.evaluate(() => {
            const w = window as Window & { __shared?: ShareData[] };
            w.__shared = [];
            Object.defineProperty(navigator, "share", {
                configurable: true,
                value: async (data: ShareData) => void w.__shared!.push(data),
            });
        });

    await openGroup(a, publicId);
    await deviceShare();
    await sendText(a, open);
    await expectConfirmed(a, open);
    await messageAction(a, open, "copy");
    await expect.poll(() => clipboard(a)).toBe(open);
    await messageAction(a, open, "copyLink");
    await expect.poll(() => clipboard(a)).toMatch(new RegExp(`/group/${publicId}/0(\\?|$)`));
    const share = (await openMessage(a, open)).getByRole("menuitem", {
        name: "Share",
        exact: true,
    });
    await closeSheet(a, () => share.click());
    await expect
        .poll(() =>
            a.page.evaluate(() =>
                (window as Window & { __shared?: ShareData[] }).__shared!.map((s) => s.text),
            ),
        )
        .toEqual([open]);

    await openGroup(a, privateId);
    await deviceShare();
    await sendText(a, closed);
    await expectConfirmed(a, closed);
    const menu = await openMessage(a, closed);
    await expect(menu.getByRole("menuitem", { name: "Copy", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Share", exact: true })).toHaveCount(0);
});

// The translation service is another site, so the suite stands in for it
test("a Diamond member can translate someone's message and back, and anyone else is offered Diamond", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const [french, english] = [unique("bonjour"), unique("hello there")];
    const asked: unknown[] = [];
    for (const user of [a, b]) {
        await user.context.route("**/translate", (route) => {
            const cors = {
                "access-control-allow-origin": "*",
                "access-control-allow-headers": "*",
            };
            if (route.request().method() === "OPTIONS") {
                return route.fulfill({ status: 204, headers: cors });
            }
            asked.push(route.request().postDataJSON());
            return route.fulfill({ json: { translations: [english] }, headers: cors });
        });
    }
    await openDirectChat(b, idA);
    await sendText(b, french);
    await openDirectChat(a, idB);
    await expectMessage(a, french);

    await messageAction(a, french, "translate");
    await expectMessage(a, english);
    await expect(a.page.getByRole("group").filter({ hasText: french })).toHaveCount(0);
    expect(asked).toEqual([{ texts: [french], target: "en" }]);
    await messageAction(a, english, "untranslate");
    await expectMessage(a, french);

    const forB = unique("salut");
    await sendText(a, forB);
    await expectMessage(b, forB);
    await messageAction(b, forB, "translate");
    await expect(b.page.getByRole(b.tree === "desktop" ? "dialog" : "alertdialog")).toContainText(
        /Diamond/,
    );
    await expectMessage(b, forB);
    expect(asked).toHaveLength(1);
    for (const user of [a, b]) await user.context.unroute("**/translate");
});

test("a message that couldn't be sent says so, and Retry sends it once", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("retry"));
    const text = unique("try again");
    await openGroup(a, groupId);
    const calls = `**/canister/${groupId}/**`;
    await a.context.route(calls, (route) =>
        route.request().postDataBuffer()?.includes(text)
            ? route.fulfill({ status: 400, body: "failed by the test" })
            : route.continue(),
    );
    await sendText(a, text);
    const retry = messageRow(a, text).getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible({ timeout: 60_000 });
    await expect(b.page.getByRole("group").filter({ hasText: text })).toHaveCount(0);

    await a.context.unroute(calls);
    await retry.click();
    await expectConfirmed(a, text);
    await expect(retry).toHaveCount(0);
    await openGroup(b, groupId);
    await expect(b.page.getByRole("group").filter({ hasText: text })).toHaveCount(1);
});

// #11500 invariant 1: the ticks say so to a screen reader; a phone's Message info says it in words
test("a message is marked sent, then read once the other person has seen it", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const text = unique("seen yet");
    // b is somewhere else
    await b.page.goto("/notifications");
    await openDirectChat(a, idB);
    await sendText(a, text);
    const tick = (name: string) => messageRow(a, text).getByRole("img", { name, exact: true });
    await expect(tick("Sent")).toBeVisible();
    const status = a.page.getByText("Status", { exact: true }).locator("..");
    if (a.tree === "mobile") {
        await messageAction(a, text, "info");
        await expect(status).toContainText("Sent");
    }

    await openDirectChat(b, idA);
    await expectMessage(b, text);
    if (a.tree === "mobile") {
        await expect(status).toContainText("Read", { timeout: 60_000 });
    } else {
        await expect(tick("Read")).toBeVisible({ timeout: 60_000 });
    }
});

test(
    "a line in the chat saying what changed says when",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idB } = pair;
        const groupId = await groupOfTwo(a, b, idB, unique("to rename"));
        await openGroup(a, groupId);
        await expect(composer(a)).toBeVisible();
        // "Monday 28th Dec 2026 @ 11:22", under each of the lines there are already
        const times = b.page.getByText(/ \d{4} @ \d\d:\d\d/);
        await expect(b.page.getByText(/created the group/)).toBeVisible();
        const before = await times.count();
        expect(before).toBeGreaterThan(0);
        await renameGroup(a, groupId, unique("renamed"));

        const changed = b.page.getByText(/changed the (group )?name/);
        await expect(changed).toBeVisible();
        await expect(times).toHaveCount(before + 1);
    },
);
