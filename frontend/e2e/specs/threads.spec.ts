import { groupOfTwo } from "../fixtures/groups";
import { expectMessage, messageAction, messageRow, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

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
        await user.page.getByRole("button", { name: "Send message" }).click();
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
