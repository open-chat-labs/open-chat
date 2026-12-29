import { createChannel, createCommunity, joinCommunity } from "../fixtures/communities";
import { groupOfTwo } from "../fixtures/groups";
import {
    composer,
    confirmDelete,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    react,
    replyTo,
    sendTallText,
    sendText,
    submit,
} from "../fixtures/messages";
import { poll, pollAnswer, postPoll } from "../fixtures/polls";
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

test("a reply, a tip, crypto and a poll vote each reach the feed, saying where, what and when, or that the message is gone", async ({
    pair,
}) => {
    const { a, b, idB, nameA, nameB } = pair;
    await fundIcp(a, 1);
    const name = unique("busy group");
    const groupId = await groupOfTwo(a, b, idB, name);
    const [text, reply, gone, question] = [
        unique("say something"),
        unique("something"),
        unique("not for long"),
        unique("which one"),
    ];
    // b asks and says, a answers, tips, votes and pays: all of it lands in b's feed
    await openGroup(b, groupId);
    await sendText(b, text);
    await postPoll(b, groupId, question, ["This", "That"]);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    await replyTo(a, text, reply);
    await replyTo(a, text, gone);
    await pollAnswer(a, question, "This").click();
    await expect(poll(b, question)).toContainText("100%");
    // the replies can change places as they're confirmed, which closes a menu that's open
    await expectConfirmed(a, reply);
    await expectConfirmed(a, gone);

    await messageAction(a, text, "tip");
    const tip = a.page.getByRole("dialog", { name: "Tip" });
    await tip.getByRole("textbox", { name: "Amount" }).fill("0.1");
    await tip.getByRole("button", { name: "Send" }).click();
    await expect(tip).toBeHidden();
    // the feed shows a message as this device has it when it opens, so the tip has to be here first
    await expect(
        b.page
            .getByRole("group")
            .filter({ hasText: text })
            .filter({ hasText: /0\.10?\s*ICP/ })
            .first(),
    ).toBeVisible();

    await openSendCrypto(a);
    const to = sendCrypto(a);
    if (a.tree === "desktop") {
        await to.getByText("Choose a member").click();
        await to.getByRole("option", { name: new RegExp(nameB) }).click();
    } else {
        await to.getByRole("button", { name: "Choose a member", disabled: false }).click();
        await a.page
            .getByRole("dialog", { name: "Send to" })
            .getByRole("button", { name: new RegExp(`@${nameB}`) })
            .click();
    }
    await attachTransfer(a, "0.2");
    await a.page.getByRole("button", { name: "Send message" }).click();

    await b.page.goto("/notifications");
    // a phone says how long ago instead, "now" at first
    const time = b.tree === "desktop" ? /^\d{1,2}:\d\d$/ : /^(now|\d+ min)$/;
    for (const [event, what] of [
        [/quote replied to your message/, `${nameA}: ${reply}`],
        [/quote replied to your message/, `${nameA}: ${gone}`],
        [/left a tip on your message/, text],
        [/voted on your poll message/, question],
        [/sent you a crypto message/, "ICP"],
    ] as const) {
        const row = feedRow(b, event, what).filter({ hasText: name });
        await expect(row).toHaveCount(1);
        await expect(row).toContainText(nameA);
        await expect(row.getByText(time)).toBeVisible();
    }
    await expect(feedRow(b, /left a tip/, text).filter({ hasText: name })).toContainText(
        /0\.10?\s*ICP/,
    );
    await expect(b.page.getByText("Today", { exact: true }).first()).toBeVisible();

    // what someone said about it goes when they delete it; the event stays
    await messageAction(a, gone, "delete");
    await confirmDelete(a);
    await expect(async () => {
        // the feed reads its messages as it opens
        await b.page.goto("/notifications");
        await expect(
            feedRow(b, /quote replied to your message/, name).filter({ hasText: /deleted/i }),
        ).toHaveCount(1, { timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await expect(feedRow(b, /quote replied to your message/, reply)).toHaveCount(1);
    await expect(b.page.getByText(gone)).toHaveCount(0);
});

test("a quote reply in a community's channel reaches the feed, saying which channel", async ({
    pair,
}) => {
    const { a, b, nameA } = pair;
    const name = unique("replies here");
    const channel = unique("talk");
    const communityId = await createCommunity(a, name);
    const channelId = await createChannel(a, communityId, channel);
    // whoever joins is put in its public channels
    await joinCommunity(b, communityId, name);
    const [text, reply] = [unique("asked in a channel"), unique("answered in a channel")];
    for (const user of [a, b]) {
        await user.page.goto(`/community/${communityId}/channel/${channelId}`);
        await expect(composer(user)).toBeVisible();
    }
    await sendText(b, text);
    await expectMessage(a, text);
    await replyTo(a, text, reply);

    await b.page.goto("/notifications");
    const row = feedRow(b, /quote replied to your message/, reply);
    await expect(row).toContainText(channel);
    await expect(row).toContainText(nameA);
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

test("an unread mention marks its chat with an @ in the list, and the chat's @ button goes to it", async ({
    pair,
}) => {
    const { a, b, idB, nameB } = pair;
    const name = unique("over here");
    const groupId = await groupOfTwo(a, b, idB, name);
    await b.page.goto("/notifications");
    await openGroup(a, groupId);
    const mention = async (tail: string) => {
        await composer(a).fill(`@${nameB.slice(0, 8)}`);
        await a.page
            .getByRole("listbox", { name: "People to mention" })
            .getByRole("option", { name: new RegExp(nameB) })
            .click();
        await composer(a).pressSequentially(tail);
        await submit(a);
        await expectConfirmed(a, tail);
    };
    const top = unique("the top");
    await sendText(a, top);
    await expectConfirmed(a, top); // or the next can overtake it
    await sendTallText(a); // more than a screen
    const first = unique("are you there");
    await mention(first);

    await b.page.goto("/");
    const row = b.page.getByRole("button", { name: new RegExp(name) }).first();
    const at = row.getByRole("img", { name: "1 unread mention" });
    await expect(at).toBeVisible();
    await row.click();
    // a phone opens at the first unread message, the top
    await messageRow(b, first).scrollIntoViewIfNeeded();
    await expect(messageRow(b, first)).toBeInViewport();

    // Two more come while they're reading further up. Opening a chat at its latest message reads all
    // of it half a second later, and the button goes before it can be counted on
    const button = b.page.getByRole("button", { name: "Go to the first unread mention" });
    await expect(button).toHaveCount(0);
    await messageRow(b, first).hover();
    await expect(async () => {
        await b.page.mouse.wheel(0, -5_000);
        await expect(messageRow(b, top)).toBeInViewport({ timeout: 2_000 });
    }).toPass();
    await expect(messageRow(b, first)).not.toBeInViewport();
    const [second, third] = [unique("still there"), unique("last call")];
    await mention(second);
    await sendTallText(a); // or going to one shows the other
    await mention(third);
    await expect(button).toBeVisible();
    await expect(messageRow(b, second)).not.toBeInViewport();
    // the oldest first (#11505)
    await button.click();
    await expect(messageRow(b, second)).toBeInViewport();
    await expect(messageRow(b, third)).not.toBeInViewport();
    // it's read once it's been on screen a moment, and the button goes to the next
    await expect(async () => {
        if (await button.isVisible()) await button.click();
        await expect(messageRow(b, third)).toBeInViewport({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    // with none left the button goes
    await expect(button).toHaveCount(0);

    // desktop's list is beside the chat
    if (b.tree === "mobile") await b.page.getByRole("button", { name: "Back" }).last().click();
    await expect(row).toBeVisible();
    await expect(at).toHaveCount(0);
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
    // nobody has done anything to their messages yet
    await a.page.goto("/notifications");
    await expect(
        a.page.getByText(a.tree === "desktop" ? "No activity yet" : "Nothing here yet."),
    ).toBeVisible();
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
