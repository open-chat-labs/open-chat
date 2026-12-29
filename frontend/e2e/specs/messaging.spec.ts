import {
    composer,
    composerText,
    confirmDelete,
    editMessage,
    expectConfirmed,
    expectMessage,
    forwardTo,
    messageAction,
    messageRow,
    react,
    replyTo,
    sendPhoto,
    sendText,
    submit,
} from "../fixtures/messages";
import { groupOfTwo, setGroupDisappearing, setGroupRules } from "../fixtures/groups";
import { expect, test } from "../fixtures/pair";
import { userIdOf, type User, type Users } from "../fixtures/users";
import { goToDirectChat, openDirectChat, openGroup } from "../fixtures/routes";

// Messaging basics (#10550 phase 3): what one person does to a message is what the other sees.
// The two people are the worker's pair, in their DM; each test works on its own messages.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// #10568 invariant 1: the edit goes in as soon as Edit is offered, without waiting, and is kept
test("an edited message reaches the other person, marked as edited", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const before = unique("before");
    const after = unique("after");
    await openDirectChat(a, idB);
    await sendText(a, before);

    await editMessage(a, before, after);

    await openDirectChat(b, idA);
    await expect(messageRow(b, after)).toContainText("edited");
    await expect(b.page.getByText(before, { exact: true })).toHaveCount(0);
});

test("a deleted message is gone for the other person", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const text = unique("doomed");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await openDirectChat(b, idA);
    await expectMessage(b, text);

    await messageAction(a, text, "delete");
    await confirmDelete(a);

    // each tree says so in its own way (desktop folds deleted messages into "1 message deleted")
    await expect(b.page.getByText(text, { exact: true })).toHaveCount(0);
});

test("a reply reaches the other person quoting the message it replies to", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const original = unique("question");
    const reply = unique("answer");
    await openDirectChat(b, idA);
    await sendText(b, original);
    await openDirectChat(a, idB);
    await expectMessage(a, original);

    await replyTo(a, original, reply);

    await expect(messageRow(b, reply)).toContainText(original);
});

// Its own two people rather than the pair, so that the message is a new DM's first: a client holds
// its own first message before it hears of the chat, and a reaction that lands before it does is
// easily missed (#10670)
test("a reaction to a new DM's first message reaches the other person, and so does taking it back", async ({
    users,
}) => {
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = (await Promise.all([userIdOf(a), userIdOf(b)])) as [string, string];
    const text = unique("react to me");
    await openDirectChat(b, idA);
    await sendText(b, text);
    await openDirectChat(a, idB);
    await expectMessage(a, text);

    await react(a, text, "👍");
    await expect(messageRow(b, text).getByRole("button", { name: /👍/ })).toBeVisible();

    await react(a, text, "👍", true);
    await expect(messageRow(b, text).getByRole("button", { name: /👍/ })).toHaveCount(0);
});

test("markdown in a message reaches the other person formatted", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const word = unique("bold");
    await openDirectChat(a, idB);
    await sendText(a, `this is **${word}**`);

    await openDirectChat(b, idA);
    // in the conversation: the chat list's preview is formatted too
    await expect(
        b.page.getByRole("group").getByRole("strong").filter({ hasText: word }),
    ).toBeVisible();
});

test("a forwarded message reaches the chat it was forwarded to, marked as forwarded", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const text = unique("pass it on");
    const groupName = unique("forwarded to");
    const groupId = await groupOfTwo(a, b, idB, groupName);
    await openDirectChat(a, idB);
    await sendText(a, text);

    await messageAction(a, text, "forward");
    await forwardTo(a, groupName);

    await openGroup(b, groupId);
    await expect(messageRow(b, text)).toContainText("Forwarded");
});

test("someone mentioned in a group sees the mention by their name", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("mentions"));
    const tail = unique("see this");
    await openGroup(a, groupId);

    await composer(a).fill(`@${nameB.slice(0, 8)}`);
    await a.page
        .getByRole("listbox", { name: "People to mention" })
        .getByRole("option", { name: new RegExp(nameB) })
        .click();
    await composer(a).pressSequentially(tail);
    await submit(a);

    await openGroup(b, groupId);
    // a mention is sent as the user's id, so seeing the name means it was recognised as one
    const message = b.page.getByRole("group").filter({ hasText: tail }).last();
    await expect(message).toContainText(`@${nameB}`);
    await expect(message).not.toContainText(idB);
});

test("a linked OpenChat message goes to the message when it's pressed", async ({
    pair,
    baseURL,
}) => {
    const { a, b, idA, idB } = pair;
    const original = unique("over here");
    const linking = unique("see");
    const groupId = await groupOfTwo(a, b, idB, unique("linked"));
    await openGroup(a, groupId);
    await sendText(a, original);
    await expectConfirmed(a, original);
    await openDirectChat(a, idB);
    // the group's first message
    await sendText(a, `${linking} ${baseURL}/chats/group/${groupId}/0`);

    await openDirectChat(b, idA);
    await messageRow(b, linking).getByRole("button").filter({ hasText: original }).click();

    await expect(b.page).toHaveURL(new RegExp(`/group/${groupId}`));
    await expectMessage(b, original);
});

test("a photo reaches the other person with its caption", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const caption = unique("look");
    await openDirectChat(a, idB);
    await sendPhoto(a, caption);

    await openDirectChat(b, idA);
    // the photo is the tile's background; the tile opens it
    await expect(messageRow(b, caption).getByRole("button", { name: /^Open image/ })).toBeVisible();
});

// #11208 and #11302 invariant 1
test("a photo's caption shows its links, in the chat and full screen", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const caption = unique("read");
    const link = `https://example.com/${Date.now().toString(36)}`;
    await openDirectChat(a, idB);
    await sendPhoto(a, `${caption} ${link}`);

    await openDirectChat(b, idA);
    const row = messageRow(b, caption);
    await expect(row.getByRole("link", { name: link })).toHaveAttribute("href", link);

    await row.getByRole("button", { name: /^Open image/ }).click();
    const viewer = b.page.getByRole("dialog", { name: /^Image from/ });
    await expect(viewer.getByRole("link", { name: link })).toHaveAttribute("href", link);
});

// #11208: v3 mobile's cashtag did nothing
test("a cashtag opens the token's price card", async ({ pair }) => {
    const { a, idB } = pair;
    const text = unique("holding");
    await openDirectChat(a, idB);
    await sendText(a, `${text} $ICP`);

    await messageRow(a, text)
        .getByRole("button", { name: /^\$ICP/ })
        .click();

    await expect(a.page.getByRole("dialog", { name: "Internet Computer" })).toBeVisible();
});

test("an emoji suggested for the name being typed goes in the message", async ({ pair }) => {
    const { a, b, idA, idB } = pair;
    const tail = unique("thanks");
    await openDirectChat(a, idB);
    await composer(a).fill("");
    await composer(a).pressSequentially(`${tail} :thumbsu`);
    await a.page
        .getByRole("listbox", { name: "Emoji" })
        .getByRole("option", { name: /thumbs ?up/i })
        .first()
        .click();
    await submit(a);

    await openDirectChat(b, idA);
    await expect(messageRow(b, tail)).toContainText("\u{1F44D}");
    await expect(messageRow(b, tail)).not.toContainText(":thumbsu");
});

/** Answers the prompt to accept the chat's rules, `rules`, which a send opened. */
async function answerRules(user: User, rules: string, answer: "accept" | "reject"): Promise<void> {
    const prompt = user.page.getByRole("dialog", { name: "Chat rules" });
    await expect(prompt).toContainText(rules);
    const reject = user.tree === "desktop" ? "Reject" : "Cancel";
    await prompt
        .getByRole("button", { name: answer === "accept" ? "Accept" : reject, exact: true })
        .click();
    await expect(prompt).toHaveCount(0);
}

/** A group whose owner has set rules, which its member accepted by sending `first`. */
async function groupWithRulesAccepted(users: Users, first: string) {
    const [owner, member] = await Promise.all([users.signedIn("owner"), users.signedIn("member")]);
    const groupId = await groupOfTwo(owner, member, (await userIdOf(member))!, unique("rules"));
    await openGroup(owner, groupId);
    await expect(composer(owner)).toBeVisible();
    await setGroupRules(owner, groupId, "Be kind.", true);

    await sendText(member, first);
    await answerRules(member, "Be kind.", "accept");
    // the owner can see it before it's delivered, and new rules saved then would have it refused
    await expectConfirmed(member, first);
    await expectMessage(owner, first);
    return { owner, member, groupId };
}

/** Watches for the message `text` being sent to the group, whatever comes of it. */
async function watchForSend(user: User, groupId: string, text: string): Promise<() => boolean> {
    let sent = false;
    await user.context.route(`**/canister/${groupId}/**`, (route) => {
        if (route.request().postDataBuffer()?.includes(text)) sent = true;
        return route.continue();
    });
    return () => sent;
}

// #10900 invariants 1 and 3: the client knows of the new rules here, so it asks before sending, and
// asks neither a member who has just accepted them nor the owner who saved them
test("rules changed after a member accepted them are asked for before their next message goes", async ({
    users,
}) => {
    const { owner, member, groupId } = await groupWithRulesAccepted(users, unique("first"));
    const text = unique("second");
    const sent = await watchForSend(member, groupId, text);
    const synced = member.page.waitForResponse(
        async (r) =>
            r.url().includes(groupId) &&
            (await r.body().catch(() => undefined))?.includes("Be brief.") === true,
        { timeout: 60_000 },
    );
    await setGroupRules(owner, groupId, "Be brief.", true);
    await synced;

    await sendText(member, text);
    await answerRules(member, "Be brief.", "reject");
    expect(sent()).toBe(false);
    expect(await composerText(member)).toBe(text);

    await submit(member);
    await answerRules(member, "Be brief.", "accept");
    await expectMessage(owner, text);
    expect(sent()).toBe(true);

    const third = unique("third");
    await sendText(member, third);
    await expectMessage(owner, third);
    const fromOwner = unique("from the owner");
    await sendText(owner, fromOwner);
    await expectMessage(member, fromOwner);
});

// #10900 invariant 2: the chat's updates are kept from the member, so only the refusal of their
// message tells them of the new rules
test("a message refused for rules its sender hadn't heard of goes back in the composer on Reject", async ({
    users,
}) => {
    const first = unique("first");
    const { owner, member, groupId } = await groupWithRulesAccepted(users, first);
    const text = unique("second");
    await member.context.route("**/canister/**", (route) =>
        route.request().postDataBuffer()?.includes("group_and_community_summary_updates")
            ? route.fulfill({ status: 400, body: "failed by the test" })
            : route.continue(),
    );
    const sent = await watchForSend(member, groupId, text);
    await setGroupRules(owner, groupId, "Be brief.", true);

    await replyTo(member, first, text);
    await answerRules(member, "Be brief.", "reject");
    expect(sent()).toBe(true);
    await expect.poll(() => composerText(member)).toBe(text);
    await expect(member.page.getByRole("status", { name: /^Replying to/ })).toBeVisible();

    await submit(member);
    await answerRules(member, "Be brief.", "accept");
    await expect(messageRow(owner, text)).toContainText(first);
});

// The editor blurs as it's removed, in the middle of Svelte's update, where its host setting state
// threw (state_unsafe_mutation)
test("leaving a chat with the composer focused raises no error", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("left while typing"));
    await openGroup(a, groupId);
    const errors: string[] = [];
    const onError = (err: Error) => errors.push(err.message);
    a.page.on("pageerror", onError);
    // the rich-text editor, rather than the box it stands in for until it's loaded
    const editor = a.page.locator("[contenteditable=true]");
    await editor.click();
    await editor.pressSequentially("not sent");
    await goToDirectChat(a, idB);
    await expect(composer(a)).not.toContainText("not sent");
    await expect(a.page).toHaveURL(new RegExp(`/user/${idB}`));
    a.page.off("pageerror", onError);
    expect(errors).toEqual([]);
});

// #11209 invariant 1
test("a chat whose messages disappear says after how long in its header", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("a day only"));
    await setGroupDisappearing(a, groupId, 24 * 60 * 60 * 1000);

    await openGroup(a, groupId);
    const after = a.page.getByTitle("Messages will disappear after 1 day");
    await expect(after).toHaveText("1 day", { timeout: 60_000 });
});

// #11244 invariants 1 and 2, #11295 invariant 1
test("a disappearing message counts down, then leaves the open chat and closes its thread", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const text = unique("gone in a minute");
    const groupId = await groupOfTwo(a, b, idB, unique("disappearing"));
    await setGroupDisappearing(a, groupId, 60_000);
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);
    await expect(messageRow(b, text)).toContainText("1m left");
    await expect(messageRow(a, text)).toContainText("1m left");

    // a pins it: desktop's list of pins is open as its time comes, a phone's strip is over the chat
    await messageAction(a, text, "pin");
    const pin = a.page.getByRole("button", {
        name: a.tree === "desktop" ? "Go to message" : "All pinned messages",
    });
    if (a.tree === "desktop") {
        await a.page
            .getByRole("main")
            .getByRole("button", { name: "Pinned messages", exact: true })
            .click();
    }
    await expect(pin).toBeVisible();
    // the chat is hidden while a phone's message menu closes: back, before waiting for it to go
    await expect(messageRow(a, text)).toBeVisible();

    // b has its thread open as its time comes, a the chat; neither reloads
    await messageAction(b, text, "thread");
    // #11516 invariant 1: counted, as a thread that opens again each time it closes looks closed
    // in between (a reload loses the count, and fails too)
    await b.page.evaluate(() => {
        const client = window.__ocTest!.client;
        const openThread = client.openThread.bind(client);
        document.body.dataset.threadOpens = "0";
        client.openThread = (...args) => {
            document.body.dataset.threadOpens = `${Number(document.body.dataset.threadOpens) + 1}`;
            return openThread(...args);
        };
    });
    await expect(messageRow(a, text)).toHaveCount(0, { timeout: 75_000 });
    await expect(pin).toHaveCount(0);
    await expect(b.page.getByRole("textbox", { name: /^Reply to/ })).toHaveCount(0);
    await expect(messageRow(b, text)).toHaveCount(0);
    expect(await b.page.evaluate(() => document.body.dataset.threadOpens)).toBe("0");
});
