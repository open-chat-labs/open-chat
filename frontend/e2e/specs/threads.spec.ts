import { groupOfTwo } from "../fixtures/groups";
import {
    composer,
    confirmDelete,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    sendText,
} from "../fixtures/messages";
import type { Route } from "@playwright/test";
import { expect, test } from "../fixtures/pair";
import { followLink, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Threads (#10550 phase 3): a reply in a thread reaches the other members, and the message it
// hangs off says so.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The open thread's composer, named "Reply to …" by the thread's first sender. */
function threadComposer(user: User) {
    return user.page.getByRole("textbox", { name: /^Reply to/ });
}

async function sendInThread(user: User, text: string) {
    await threadComposer(user).fill(text);
    if (user.tree === "desktop") {
        await threadComposer(user).press("Enter");
    } else {
        const send = user.page.getByRole("button", { name: "Send message" });
        // the chat's own is there too until the thread has slid in over it
        await expect(send).toHaveCount(1);
        await send.click();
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
    await expect
        .poll(() =>
            b.page.evaluate(
                (groupId) =>
                    window.__ocTest?.client
                        .lookupChatSummary({ kind: "group_chat", groupId })
                        ?.membership?.latestThreads?.some((t) => t.readUpTo !== undefined) ?? false,
                groupId,
            ),
        )
        .toBe(true);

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
