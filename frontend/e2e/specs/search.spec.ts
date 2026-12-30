import { createChannel, createCommunity, joinCommunity } from "../fixtures/communities";
import { diamondGate } from "../fixtures/gates";
import { createPrivateGroup, createPublicGroup, groupOfTwo } from "../fixtures/groups";
import {
    expectConfirmed,
    expectMessage,
    messageRow,
    sendTallText,
    sendText,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Search (#10550 phase 3): the chat list's search, a community's, and the search in a chat.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The chat list's search box: desktop's is always there, a phone's opens from a button. */
async function chatListSearch(user: User) {
    if (user.tree === "desktop") return user.page.getByPlaceholder("Search conversations");
    await user.page.getByRole("button", { name: "Search chats, people and groups" }).click();
    return user.page.getByPlaceholder("Search chats, people and groups");
}

test("the chat list's search finds a group by its name, and leaves out the chats it doesn't match", async ({
    pair,
}) => {
    const { a, b, idA, idB, nameA } = pair;
    const name = unique("findable");
    const groupId = await groupOfTwo(a, b, idB, name);
    // a chat the search won't match (OpenChatBot's would: its invite names the group)
    await openDirectChat(a, idB);
    await sendText(a, unique("hello"));
    await openDirectChat(b, idA);
    await b.page.goto("/");
    // a's row: their name, their badges, then the time (their own profile button has no time)
    const dmRow = b.page.getByRole("button", { name: new RegExp(`^${nameA} .*\\d\\d:\\d\\d`) });
    await expect(dmRow).toBeVisible();

    await (await chatListSearch(b)).fill(name.split(" ")[1]);

    await expect(b.page.getByRole("button", { name: new RegExp(name) }).first()).toBeVisible();
    // a phone's results cover the list rather than replacing it, and count what they found
    if (b.tree === "desktop") await expect(dmRow).toHaveCount(0);
    else {
        await expect(b.page.getByText(/^Chats\s*·\s*1$/i)).toBeVisible();
        // a phone's search closes, empty, once a result is picked
        await b.page
            .getByRole("dialog", { name: "Search chats, people and groups" })
            .getByRole("button", { name: new RegExp(name) })
            .first()
            .click();
        await expect(b.page).toHaveURL(new RegExp(groupId));
        await b.page.goBack();
        await expect(b.page.getByRole("tab", { name: /^Chats/ })).toBeVisible();
        await expect(await chatListSearch(b)).toHaveValue("");
    }
});

test("a search finds an archived chat, which the list leaves out", async ({ pair }) => {
    const { a } = pair;
    const name = unique("put away");
    await createPrivateGroup(a, name, []);
    await a.page.goto("/");
    const row = a.page.getByRole("button", { name: new RegExp(name) }).first();
    await row.click({ button: "right" });
    await a.page.getByRole("menuitem", { name: /^Archive( chat)?$/ }).click();
    await expect(row).toHaveCount(0);

    await (await chatListSearch(a)).fill(name.split(" ").pop()!);
    await row.click();
    await expect(a.page).toHaveURL(/\/group\//);
});

test("a search finds bots and public groups, with your own groups, and a person to start a chat with", async ({
    pair,
    users,
}) => {
    const { a, b, idB } = pair;
    const stranger = await users.signedIn("stranger");
    const word = unique("x").split(" ")[1];
    const [open, ours] = [`open ${word}`, `ours ${word}`];
    // made first, so it would be found by the time the others are
    const closed = `closed ${word}`;
    await createPrivateGroup(a, closed, []);
    await createPublicGroup(a, open);
    await groupOfTwo(a, b, idB, ours);
    await b.page.goto("/");
    const result = (name: string) =>
        b.page.getByRole("button", { name: new RegExp(`\\b${name}\\b`) }).first();

    const box = await chatListSearch(b);
    // a new public group takes a moment to be found
    await expect(async () => {
        await box.fill("");
        await box.fill(word);
        await expect(result(open)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    await expect(result(ours)).toBeVisible();
    // privacy: someone outside a private group doesn't learn of it
    await expect(b.page.getByText(closed)).toHaveCount(0);

    // the bot the seed installs
    await box.fill("echobot");
    await expect(result("EchoBot")).toBeVisible();

    await box.fill(stranger.username!);
    await result(stranger.username!).click();
    const hello = unique("nice to meet you");
    await sendText(b, hello);
    await stranger.page.goto("/");
    await stranger.page.getByRole("button", { name: new RegExp(hello) }).click();
    await expectMessage(stranger, hello);
});

test("a community's search finds a channel you haven't joined, and opens it", async ({
    pair,
    users,
}) => {
    const { b } = pair;
    const owner = await users.signedIn("owner", { diamond: true });
    const name = unique("searchable");
    const word = unique("x").split(" ")[1];
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    // members are put in every public channel without a gate
    const gated = { gateConfig: { gate: diamondGate, expiry: undefined } };
    // privacy: someone outside a private channel doesn't learn of it
    const hidden = `hidden ${word}`;
    await createChannel(owner, communityId, hidden, { public: false });
    const wanted = await createChannel(owner, communityId, `wanted ${word}`, gated);
    await createChannel(owner, communityId, unique("another"), gated);

    await b.page.goto(`/community/${communityId}`);
    if (b.tree === "desktop") {
        await b.page.getByPlaceholder("Search for channels...").fill(word);
    } else {
        await b.page.getByRole("button", { name: "Community details" }).click();
        await b.page.getByRole("button", { name: "Search", exact: true }).click();
        await b.page.getByPlaceholder(`Search ${name}`).fill(word);
    }
    // the one that matches, and neither the other nor the private one
    await expect(
        b.tree === "desktop"
            ? b.page.getByRole("tab", { name: /^All results\s*1$/ })
            : b.page.getByText(/^\s*Other channels\W*1\s*$/i),
    ).toBeVisible();
    await expect(b.page.getByText(hidden)).toHaveCount(0);
    await b.page.getByRole("button", { name: new RegExp(`wanted ${word}\\s*1 member`) }).click();
    await expect(b.page).toHaveURL(new RegExp(`/channel/${wanted}`));
    await expect(b.page.getByRole("button", { name: "Review and join" }).first()).toBeVisible();
});

test("searching a chat finds its messages and steps between them", async ({ pair }) => {
    const { a, b, idB } = pair;
    const word = unique("needle").split(" ")[1];
    const groupId = await groupOfTwo(a, b, idB, unique("search"));
    await openGroup(a, groupId);
    await sendText(a, `first ${word}`);
    await expectConfirmed(a, `first ${word}`);
    await sendTallText(a);
    await sendText(a, `second ${word}`);
    await expectMessage(b, `second ${word}`);
    await expect(messageRow(b, `first ${word}`)).not.toBeInViewport();

    const desktop = b.tree === "desktop";
    if (desktop) {
        await b.page.getByRole("button", { name: "Search in this chat" }).click();
    } else {
        await b.page.getByRole("button", { name: "Chat options" }).click();
        await b.page.getByRole("menuitem", { name: "Search in chat" }).click();
    }
    await b.page.getByPlaceholder("Search in this chat").fill(word);

    const older = b.page.getByRole("button", { name: desktop ? "Previous match" : "Older match" });
    const newer = b.page.getByRole("button", { name: desktop ? "Next match" : "Newer match" });
    await expect(b.page.getByText("1 of 2")).toBeVisible();
    await older.click();
    await expect(b.page.getByText("2 of 2")).toBeVisible();
    await expect(messageRow(b, `first ${word}`)).toBeInViewport();
    // a phone's stop at the oldest and the newest instead (decided)
    if (desktop) {
        await older.click();
        await expect(b.page.getByText("1 of 2")).toBeVisible();
        await expect(messageRow(b, `second ${word}`)).toBeInViewport();
        await newer.click();
        await expect(b.page.getByText("2 of 2")).toBeVisible();
    }
});
