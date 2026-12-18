import { groupOfTwo } from "../fixtures/groups";
import {
    composer,
    expectMessage,
    messageAction,
    react,
    sendText,
    submit,
} from "../fixtures/messages";
import { attachTransfer, fundIcp, openSendCrypto, sendCrypto } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// The activity feed (#10550 phase 3): what others do to someone's messages reaches their feed.
// Events reach it with the chats poll (every 5s), a few seconds after they happen.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The feed's row for an event whose message says `text`, by what the event was. */
function feedRow(user: User, event: RegExp, text: string) {
    return user.page.getByRole("button", { name: event }).filter({ hasText: text });
}

/** The nav's way to the feed, named with whether anything is unread. */
function feedNav(user: User) {
    return user.tree === "desktop"
        ? user.page.getByRole("button", { name: /^Notifications/ })
        : user.page.getByRole("tab", { name: /^Activity/ });
}

test("a reaction to someone's message reaches their feed, and opens the message", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const text = unique("react here");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await openDirectChat(b, idA);
    await expectMessage(b, text);
    await react(b, text, "👍");

    await a.page.goto("/notifications");
    const row = feedRow(a, /reacted to your message/, text);
    await expect(row).toBeVisible();
    await row.click();
    await expectMessage(a, text);
});

// #10845: a payment opens the message that carried it, not the token page, a thread's in its thread
test(
    "ICP sent in a thread reaches the recipient's feed, and opens the transfer in its thread",
    { tag: "@mobile-only" },
    async ({ pair }) => {
        const { a, b, idB } = pair;
        await fundIcp(a, 1);
        const name = unique("paid here");
        const groupId = await groupOfTwo(a, b, idB, name);
        const root = unique("pay in thread");
        await openGroup(a, groupId);
        await sendText(a, root);

        await messageAction(a, root, "thread");
        await openSendCrypto(a);
        await sendCrypto(a)
            .getByRole("button", { name: "Choose a member", disabled: false })
            .click();
        await a.page
            .getByRole("dialog", { name: "Send to" })
            .getByRole("button", { name: /@/ })
            .click();
        await attachTransfer(a, "0.2");
        await a.page.getByRole("button", { name: "Send message" }).click();

        await b.page.goto("/notifications");
        await b.page.getByRole("tab", { name: /^Payments/ }).click();
        const row = feedRow(b, /sent you a crypto message/, name);
        await expect(row).toBeVisible();
        await row.click();
        // the transfer's own message (root index / its index), in the thread, not the wallet
        await expect(b.page).toHaveURL(new RegExp(`/group/${groupId}/\\d+/\\d+\\?`));
        await expectMessage(b, root);
    },
);

test("a mention in a group reaches the mentioned person's feed, under Mentions", async ({
    pair,
}) => {
    const { a, b, idB, nameA } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("mentions"));
    const tail = unique("over to you");
    await openGroup(b, groupId);
    await composer(b).fill(`@${nameA.slice(0, 8)}`);
    await b.page
        .getByRole("listbox", { name: "People to mention" })
        .getByRole("option", { name: new RegExp(nameA) })
        .click();
    await composer(b).pressSequentially(tail);
    await submit(b);

    await a.page.goto("/notifications");
    await expect(feedRow(a, /mentioned you/, tail)).toBeVisible();
    await a.page.getByRole("tab", { name: /^Mentions/ }).click();
    await expect(feedRow(a, /mentioned you/, tail)).toBeVisible();
});

test(
    "an event's chat name opens the chat, and closes the feed",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b, idB } = pair;
        const name = unique("named here");
        const groupId = await groupOfTwo(a, b, idB, name);
        const text = unique("look at this");
        await openGroup(a, groupId);
        await sendText(a, text);
        await openGroup(b, groupId);
        await expectMessage(b, text);
        await react(b, text, "👍");

        await a.page.goto("/notifications");
        await feedRow(a, /reacted to your message/, text)
            .getByRole("button", { name, exact: true })
            .click();
        await expectMessage(a, text);
        // the chat itself, not the message, and the chat list is back where the feed was
        await expect(a.page).toHaveURL(new RegExp(`/group/${groupId}$`));
        await expect(a.page.getByRole("button", { name: "Mark all read" })).toHaveCount(0);
        await expect(a.page.getByPlaceholder("Search conversations")).toBeVisible();
    },
);

test("the feed's unread marker shows for a new event, and Mark all read clears it", async ({
    users,
}) => {
    // their own people, so nothing else is unread
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = (await Promise.all([userIdOf(a), userIdOf(b)])) as [string, string];
    const text = unique("unread");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await openDirectChat(b, idA);
    await expectMessage(b, text);
    await react(b, text, "👍");

    await a.page.goto("/notifications");
    await expect(feedRow(a, /reacted to your message/, text)).toBeVisible();
    await expect(feedNav(a)).toHaveAccessibleName(
        a.tree === "desktop" ? /^Notifications, 1 unread/ : /^Activity, new/,
    );

    await a.page.getByRole("button", { name: "Mark all read" }).click();
    await expect(feedNav(a)).toHaveAccessibleName(
        a.tree === "desktop" ? "Notifications" : "Activity",
    );

    // another reaction to the same message replaces its event in the feed: it's unread, though the
    // one before was marked read on this screen (the marker used to stay until a reload, with
    // nothing unread in the feed to clear it)
    await react(b, text, "😂");
    await expect(feedNav(a)).toHaveAccessibleName(
        a.tree === "desktop" ? /^Notifications, 1 unread/ : /^Activity, new/,
    );
    await a.page.getByRole("button", { name: "Mark all read" }).click();
    await expect(feedNav(a)).toHaveAccessibleName(
        a.tree === "desktop" ? "Notifications" : "Activity",
    );
});
