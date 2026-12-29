import { chatMenuItem } from "../fixtures/chatMenu";
import { createCommunity, joinCommunity } from "../fixtures/communities";
import { groupOfTwo } from "../fixtures/groups";
import {
    composer,
    confirmDelete,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    openMessage,
    sendText,
} from "../fixtures/messages";
import type { Route, WebSocketRoute } from "@playwright/test";
import { expect, test } from "../fixtures/pair";
import { closeSheet, followLink, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Threads (#10550 phase 3): a reply in a thread reaches the other members, and the message it
// hangs off says so.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

type ThreadChat =
    | { kind: "group_chat"; groupId: string }
    | { kind: "channel"; communityId: string; channelId: number };

/** The open thread's composer, named "Reply to …" by the thread's first sender. */
function threadComposer(user: User) {
    return user.page.getByRole("textbox", { name: /^Reply to/ });
}

async function sendInThread(user: User, text: string) {
    await threadComposer(user).fill(text);
    if (user.tree === "desktop") {
        await threadComposer(user).press("Enter");
    } else {
        // the chat under the thread can still have its own
        await user.page.getByRole("button", { name: "Send message" }).last().click();
    }
}

test("a reply in a thread reaches the message's author, counted on its replies link", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const root = unique("start a thread");
    const reply = unique("in the thread");
    const groupId = await groupOfTwo(a, b, idB, unique("threads"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await expectMessage(b, root);

    await messageAction(b, root, "thread");
    await sendInThread(b, reply);

    const link = messageRow(a, root).getByRole("button", { name: /^Open thread, 1 repl/ });
    await expect(link).toBeVisible();
    await link.click();
    await expect(a.page.getByText(reply)).toBeVisible();
});

/** A thread's row in the list of threads, not its chat's, whose last message can be the root too. */
function threadRow(user: User, root: string) {
    return user.page
        .getByRole("button")
        .filter({ hasText: root })
        .filter({ hasText: /\d repl(y|ies)/ });
}

/**
 * Opens the list of threads once it has `row`: until a thread just followed has synced, a page with
 * no others goes back to the chats.
 */
async function openThreadList(user: User, row: ReturnType<typeof threadRow>) {
    await expect(async () => {
        await user.page.goto("/chats?threads");
        await expect(row).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
}

/** Whether `user`'s chats say that their canister has a read, up to `reply`, of a thread in the chat. */
function threadReadSaved(user: User, chatId: ThreadChat, reply = 0): Promise<boolean> {
    return user.page.evaluate(
        ({ chatId, reply }) =>
            window.__ocTest?.client
                .lookupChatSummary(chatId)
                ?.membership?.latestThreads?.some((t) => (t.readUpTo ?? -1) >= reply) ?? false,
        { chatId, reply },
    );
}

test("a thread is marked read, then unfollowed, from its row in the list of threads", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const root = unique("a thread to unfollow");
    const groupId = await groupOfTwo(a, b, idB, unique("followed threads"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await expectMessage(b, root);

    // replying follows the thread
    const mine = unique("my reply");
    await messageAction(b, root, "thread");
    await sendInThread(b, mine);
    const link = messageRow(a, root).getByRole("button", { name: /^Open thread, 1 repl/ });
    await link.click();
    await expect(a.page.getByText(mine)).toBeVisible();
    // b's read of their own reply goes to their canister a moment after it's confirmed, and the
    // reload below would cut it off: wait until b's chats say the canister has it
    await expect.poll(() => threadReadSaved(b, { kind: "group_chat", groupId })).toBe(true);

    // an answer arrives while the list is showing
    const row = threadRow(b, root);
    await openThreadList(b, row);
    await sendInThread(a, unique("an answer"));
    await expect(row).toContainText("1 new");

    await row.click({ button: "right" });
    await b.page.getByRole("menuitem", { name: "Mark as read" }).click();
    await expect(row).toBeVisible();
    await expect(row).not.toContainText("new");

    // nothing left to mark read
    await row.click({ button: "right" });
    const unfollow = b.page.getByRole("menuitem", { name: "Unfollow this thread" });
    await expect(unfollow).toBeVisible();
    await expect(b.page.getByRole("menuitem", { name: "Mark as read" })).toHaveCount(0);
    await unfollow.click();
    await expect(row).toHaveCount(0);
});

// #11045 invariant 1
test("a thread whose unfollow doesn't get through stays in the list of threads, until one does", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const roots = [unique("a thread to keep"), unique("a thread to drop")];
    const groupId = await groupOfTwo(a, b, idB, unique("failed unfollow"));
    await openGroup(a, groupId);
    for (const root of roots) {
        await sendText(a, root);
        // replying follows the thread
        await openGroup(b, groupId);
        await expectMessage(b, root);
        await messageAction(b, root, "thread");
        await sendInThread(b, unique("a reply"));
        await expect(
            messageRow(a, root).getByRole("button", { name: /^Open thread, 1 repl/ }),
        ).toBeVisible();
    }

    const [kept, dropped] = roots.map((root) => threadRow(b, root));
    await openThreadList(b, kept);
    await expect(dropped).toBeVisible();
    const unfollow = async () => {
        await dropped.click({ button: "right" });
        await b.page.getByRole("menuitem", { name: "Unfollow this thread" }).click();
    };

    const groupCalls = `**/canister/${groupId}/**`;
    await b.context.route(groupCalls, (route) =>
        route.request().postDataBuffer()?.includes("unfollow_thread")
            ? route.abort()
            : route.continue(),
    );
    await unfollow();
    await expect(b.page.getByText("Unfollow thread failed")).toBeVisible();
    await expect(dropped).toBeVisible();

    await b.context.unroute(groupCalls);
    await unfollow();
    await expect(dropped).toHaveCount(0);
    await expect(kept).toBeVisible();
});

/**
 * The "Thread replies" row over the chat list, with how many followed threads have unread
 * replies. Only desktop has it beside a group; on mobile only a community's home does.
 */
function threadRepliesRow(user: User) {
    return user.tree === "desktop"
        ? user.page.getByRole("button", { name: /^Thread replies/ })
        : undefined;
}

// #11127 invariants 1 and 2: the read of the user's own reply never reaches their canister (the
// page closed first, or the send's answer was lost), yet their own reply isn't unread; someone
// else's later reply still is
test("my own thread reply isn't unread after a reload though its read never got through, someone else's is", async ({
    users,
}) => {
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const idB = (await userIdOf(b))!;
    const root = unique("a thread to reply in");
    const groupId = await groupOfTwo(a, b, idB, unique("own reply read"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await openGroup(b, groupId);
    await expectMessage(b, root);

    // b's reads go to their own canister in `mark_read`, and none gets there
    const markRead = (route: Route) =>
        route.request().postDataBuffer()?.includes("mark_read") ? route.abort() : route.continue();
    await b.context.route("**/canister/**", markRead);

    // replying follows the thread; a sees it once the group has it
    await messageAction(b, root, "thread");
    await sendInThread(b, unique("my reply"));
    const aLink = messageRow(a, root).getByRole("button", { name: /^Open thread, 1 repl/ });
    await expect(aLink).toBeVisible();

    // a reload, with the thread closed: only what b's canister and the group say is left
    await openGroup(b, groupId);
    await expect
        .poll(() =>
            b.page.evaluate(
                // the app puts its client on the window once it has started
                (groupId) =>
                    window.__ocTest?.client.lookupChatSummary({ kind: "group_chat", groupId })
                        ?.membership?.latestThreads?.length ?? 0,
                groupId,
            ),
        )
        .toBe(1);
    const bLink = messageRow(b, root).getByRole("button", { name: /^Open thread/ });
    await expect(bLink).toHaveAccessibleName("Open thread, 1 reply");
    const badge = threadRepliesRow(b);
    if (badge !== undefined) {
        await expect(badge).toBeVisible();
        await expect(badge).not.toContainText(/\d/);
    }

    await aLink.click();
    await sendInThread(a, unique("an answer"));
    await expect(bLink).toHaveAccessibleName(/^Open thread, 2 replies, \d+ new$/);
    if (badge !== undefined) await expect(badge).toContainText("1");
});

// #11362 invariant 1: there's nothing to show in the thread, so it closes on the chat
test(
    "a link to the thread of a deleted message with no replies ends up in the chat",
    {
        tag: "@mobile-only",
    },
    async ({ pair }) => {
        const { a, b, idB } = pair;
        const root = unique("deleted before a reply");
        const after = unique("still here");
        const groupId = await groupOfTwo(a, b, idB, unique("deleted root"));
        await openGroup(a, groupId);
        await sendText(a, root);
        await expectConfirmed(a, root);
        await openGroup(b, groupId);
        await expectMessage(b, root);
        const rootIndex = await b.page.evaluate(
            (groupId) =>
                window.__ocTest?.client.lookupChatSummary({ kind: "group_chat", groupId })
                    ?.latestMessage?.event.messageIndex,
            groupId,
        );
        expect(rootIndex).toBeDefined();
        await messageAction(a, root, "delete");
        await confirmDelete(a);
        await sendText(a, after);
        await expectMessage(b, after);
        await expect(b.page.getByText(root)).toHaveCount(0);

        await followLink(b, `/group/${groupId}/${rootIndex}?open=true`);
        await expect(b.page).toHaveURL(new RegExp(`/group/${groupId}$`));
        await expect(threadComposer(b)).toHaveCount(0);
        await expectMessage(b, after);
        await expect(composer(b)).toBeVisible();
    },
);

/**
 * Does `act` and waits for the backend's answer to the `method` it calls: a follow sent while the
 * unfollow before it is on its way can get there first, and is refused.
 */
async function settled(user: User, method: string, act: () => Promise<void>): Promise<void> {
    const answered = user.context.waitForEvent("response", (response) => {
        const body = response.request().postDataBuffer()?.toString("latin1") ?? "";
        return new RegExp(`(?<!un)${method}`).test(body);
    });
    await act();
    await (await answered).finished();
}

test("a thread is unfollowed and followed again from its messages' menu, and a link to it or to a reply opens it", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const [root, reply] = [unique("a thread to follow"), unique("the reply linked to")];
    const groupId = await groupOfTwo(a, b, idB, unique("follow"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await messageAction(a, root, "thread");
    await sendInThread(a, reply);

    await openGroup(b, groupId);
    const replies = messageRow(b, root).getByRole("button", { name: /^Open thread, 1 repl/ });
    await replies.click();
    await expectMessage(b, reply);
    await settled(b, "follow_thread", () => messageAction(b, reply, "followThread"));
    await settled(b, "unfollow_thread", () => messageAction(b, reply, "unfollowThread"));
    // the menu offers it again, and following puts the thread in the list, which opens it
    const again = (await openMessage(b, reply)).getByRole("menuitem", {
        name: "Follow this thread",
        exact: true,
    });
    await settled(b, "follow_thread", () => closeSheet(b, () => again.click()));
    if (b.tree === "desktop") {
        await threadRepliesRow(b)!.click();
        await threadRow(b, root).click();
        await expect(threadComposer(b)).toBeVisible();
        await expectMessage(b, reply);
    }

    // the group's first message is its first thread, whose first reply is 0
    for (const link of [`/group/${groupId}/0?open=true`, `/group/${groupId}/0/0?open=true`]) {
        await openGroup(b, groupId);
        await expect(replies).toBeVisible();
        await expect(threadComposer(b)).toHaveCount(0);
        await followLink(b, link);
        await expect(threadComposer(b)).toBeVisible();
        await expectMessage(b, reply);
    }
});

test("a community's threads are listed with what's unread, which opening one clears", async ({
    pair,
    users,
}) => {
    const { b } = pair;
    const owner = await users.signedIn("owner", { diamond: true });
    const name = unique("threaded");
    const root = unique("channel thread");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    const openChannel = async (user: User) => {
        await user.page.goto(`/community/${communityId}`);
        await user.page
            .getByRole("button", { name: /^#?\s*general\b/ })
            .first()
            .click();
        await expect(composer(user)).toBeVisible();
    };
    await openChannel(b);
    const channelId = Number(/\/channel\/(\d+)/.exec(b.page.url())?.[1]);
    // a community's channels start muted, and a phone counts only the ones that aren't
    await chatMenuItem(b, b.tree === "desktop" ? "Unmute notifications" : "Unmute");
    await sendText(b, root);
    // replying follows the thread
    await messageAction(b, root, "thread");
    await sendInThread(b, unique("my own reply"));
    await openChannel(owner);
    await messageRow(owner, root)
        .getByRole("button", { name: /^Open thread, 1 repl/ })
        .click();

    // b's read of their own reply has to reach their canister before the page goes, or it's counted
    await expect
        .poll(() => threadReadSaved(b, { kind: "channel", communityId, channelId }))
        .toBe(true);

    // b looks elsewhere in the community while an answer arrives
    await b.page.goto(`/community/${communityId}`);
    const entry = b.page.getByRole("button", {
        name: b.tree === "desktop" ? /^Thread replies/ : /^Threads/,
    });
    await expect(entry).toBeVisible();
    await expect(entry).not.toContainText(/\d/);
    const answer = unique("an answer");
    await sendInThread(owner, answer);
    await expect(entry).toContainText("1");

    // in the channel, the message's replies link counts it too
    await openChannel(b);
    await expect(
        messageRow(b, root).getByRole("button", { name: /^Open thread/ }),
    ).toHaveAccessibleName("Open thread, 2 replies, 1 new");
    await b.page.goto(`/community/${communityId}`);

    await entry.click();
    const row = threadRow(b, root);
    await expect(row).toContainText("1 new");
    await row.click();
    await expectMessage(b, answer);

    await expect
        .poll(() => threadReadSaved(b, { kind: "channel", communityId, channelId }, 1))
        .toBe(true);
    await b.page.goto(`/community/${communityId}`);
    await expect(entry).toBeVisible();
    await expect(entry).not.toContainText(/\d/);
});

/**
 * Stands in for the PeerJS signalling server, through which two devices find each other: opens each
 * one's connection and passes on what it sends the other. Returns how many times one device has
 * answered another's offer to connect.
 */
async function standInForSignalling(...users: User[]): Promise<() => number> {
    const sockets = new Map<string, WebSocketRoute>();
    let answers = 0;
    for (const { context } of users) {
        await context.routeWebSocket(/^wss:\/\/0\.peerjs\.com/, (socket) => {
            const src = new URL(socket.url()).searchParams.get("id")!;
            sockets.set(src, socket);
            socket.onMessage((data) => {
                const message = JSON.parse(String(data));
                if (message.dst === undefined) return;
                if (message.type === "ANSWER") answers++;
                sockets.get(message.dst)?.send(JSON.stringify({ ...message, src }));
            });
            socket.send(JSON.stringify({ type: "OPEN" }));
        });
    }
    return () => answers;
}

test("someone typing in a thread shows to whoever has it open", async ({ users }) => {
    // their own people: the stand-in stays on them
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const idB = (await userIdOf(b))!;
    const answers = await standInForSignalling(a, b);
    const [root, reply] = [unique("a thread to type in"), unique("a reply")];
    const groupId = await groupOfTwo(a, b, idB, unique("typing"));
    // the devices connect as the group opens while it has no messages yet: once it has some and
    // they've all been read, opening it doesn't connect them (#11497)
    await openGroup(a, groupId);
    await expect(composer(a)).toBeVisible();
    const before = answers();
    await openGroup(b, groupId);
    await expect.poll(answers).toBeGreaterThan(before);
    await sendText(a, root);
    await messageAction(a, root, "thread");
    await sendInThread(a, reply);
    await messageRow(b, root)
        .getByRole("button", { name: /^Open thread, 1 repl/ })
        .click();
    await expectMessage(b, reply);

    await expect(async () => {
        await threadComposer(a).pressSequentially("thinking ", { delay: 50 });
        await expect(b.page.getByText(`${a.username} is typing`).last()).toBeVisible({
            timeout: 3_000,
        });
    }).toPass({ timeout: 60_000 });
});

/** Whether `user`'s chats say that their canister has the group's latest message as read. */
function groupReadSaved(user: User, groupId: string): Promise<boolean> {
    return user.page.evaluate((groupId) => {
        const chat = window.__ocTest?.client.lookupChatSummary({ kind: "group_chat", groupId });
        const latest = chat?.latestMessage?.event.messageIndex;
        return latest !== undefined && (chat?.membership?.readByMeUpTo ?? -1) >= latest;
    }, groupId);
}

// #11497 invariant 1: with nothing unread the group's events are loaded newest first
test("someone typing in a group shows to whoever opened it with nothing unread", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const [fromA, fromB] = [unique("from a"), unique("from b")];
    const groupId = await groupOfTwo(a, b, idB, unique("typing, all read"));
    await openGroup(a, groupId);
    await sendText(a, fromA);
    await expectMessage(b, fromA);
    await sendText(b, fromB);
    await expectMessage(a, fromB);
    await expectConfirmed(b, fromB);
    for (const user of [a, b]) {
        await expect.poll(() => groupReadSaved(user, groupId), { timeout: 60_000 }).toBe(true);
    }

    // from here the devices can find each other, and only reopening the group connects them
    await standInForSignalling(a, b);
    await Promise.all(
        [a, b].map(async (user) => {
            await openGroup(user, groupId);
            await expectMessage(user, fromB);
        }),
    );

    await expect(async () => {
        await composer(a).pressSequentially("thinking ", { delay: 50 });
        await expect(b.page.getByText(`${a.username} is typing`).last()).toBeVisible({
            timeout: 3_000,
        });
    }).toPass({ timeout: 60_000 });
});
