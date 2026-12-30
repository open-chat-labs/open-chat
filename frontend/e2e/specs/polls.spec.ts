import { groupOfTwo } from "../fixtures/groups";
import { messageAction, messageRow, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { poll, pollAnswer, postPoll } from "../fixtures/polls";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Polls (#10550 phase 3): a poll one person makes, and the votes on it, are what the other sees.
// The builder is a dialog in v3 desktop and a pushed screen in v3 mobile (N9, #10376).

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function builder(user: User) {
    return user.tree === "mobile"
        ? user.page.getByRole("region", { name: "New poll" })
        : user.page.getByRole("dialog", { name: "Create a poll" });
}

async function openBuilder(user: User) {
    // a thread's composer comes after the chat's
    await user.page.getByRole("button", { name: "Add to message" }).last().click();
    if (user.tree === "mobile") {
        await user.page
            .getByRole("group", { name: "Attach" })
            .getByRole("button", { name: "Poll" })
            .click();
        await expect(builder(user).getByRole("textbox", { name: "Poll question" })).toBeVisible();
        return;
    }
    await user.page.getByRole("menuitem", { name: "Poll" }).click();
    // it focuses the question once it's open, which would take keys typed into an answer before then
    await expect(builder(user).getByRole("textbox", { name: "Poll question" })).toBeFocused();
}

// v3 mobile's button says what's missing until the poll can go
const publish = (user: User) =>
    builder(user).getByRole("button", {
        name:
            user.tree === "mobile"
                ? /^(Publish poll|Add a question|Add at least two answers|Answers must be different|An answer is too long)$/
                : "Publish",
    });

type Setting =
    | "Public votes"
    | "Allow multiple answers"
    | "Lock votes"
    | "Hide results until it ends";

// the settings expand in place in v3 desktop, and open in a sheet in v3 mobile
async function turnOn(user: User, names: Setting[]) {
    await builder(user)
        .getByRole("button", { name: /Settings/ })
        .click();
    const settings =
        user.tree === "mobile"
            ? user.page.getByRole("dialog", { name: "Settings" })
            : builder(user);
    for (const name of names) await settings.getByRole("switch", { name }).click();
    if (user.tree === "mobile") {
        await settings.getByRole("button", { name: "Done" }).click();
        await expect(settings).toBeHidden();
    }
}

test("a poll made in the builder reaches the group with its question, answers and rules", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const question = unique("which colour");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await openGroup(a, groupId);

    await openBuilder(a);
    await builder(a).getByRole("textbox", { name: "Poll question" }).fill(question);
    await builder(a).getByRole("textbox", { name: "Answer 1" }).fill("Red");
    await builder(a).getByRole("textbox", { name: "Answer 2" }).fill("Blue");
    await builder(a).getByRole("radio", { name: "1 week" }).click();
    await turnOn(a, ["Allow multiple answers"]);
    await publish(a).click();
    await expect(builder(a)).toBeHidden();
    // v3 mobile: back in the chat, the attach panel has gone too
    if (a.tree === "mobile") {
        await expect(a.page.getByRole("group", { name: "Attach" })).toBeHidden();
    }

    await openGroup(b, groupId);
    await expect(pollAnswer(b, question, "Red", "checkbox")).toBeVisible();
    await expect(pollAnswer(b, question, "Blue", "checkbox")).toBeVisible();
    await expect(poll(b, question)).toContainText("Pick any");
});

test("a poll in a thread has the order, length and settings it was made with, and is voted on there", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const { page } = a;
    const [root, question] = [unique("root"), unique("which way")];
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await openGroup(a, groupId);
    await sendText(a, root);
    await messageAction(a, root, "thread");
    await expect(page.getByRole("textbox", { name: /^Reply to/ })).toBeVisible();

    await openBuilder(a);
    const form = builder(a);
    await form.getByRole("textbox", { name: "Poll question" }).fill(question);
    const answers = ["North", "South", "East"];
    for (const [i, answer] of answers.entries()) {
        await form.getByRole("textbox", { name: `Answer ${i + 1}` }).fill(answer);
    }
    // East is dragged by its handle to the top
    const handle = async (n: number) => {
        const box = await form
            .getByRole("button", { name: new RegExp(`^Move answer ${n}\\b`) })
            .boundingBox();
        return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
    };
    // hovered first, which waits until the list has stopped moving
    await form.getByRole("button", { name: /^Move answer 3\b/ }).hover();
    const [from, to] = [await handle(3), await handle(1)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(form.getByRole("textbox", { name: "Answer 1" })).toHaveValue("East");
    await form.getByRole("radio", { name: "1 hour" }).click();
    await turnOn(a, ["Public votes", "Lock votes", "Hide results until it ends"]);
    await publish(a).click();
    await expect(form).toBeHidden();

    await openGroup(b, groupId);
    await messageRow(b, root)
        .getByRole("button", { name: /^Open thread/ })
        .click();
    const card = poll(b, question);
    await expect(card.getByRole("radio")).toHaveText([/^\s*East/, /^\s*North/, /^\s*South/]);
    for (const rule of ["Public votes", "Pick one", "Can't change vote"]) {
        await expect(card).toContainText(rule);
    }
    await expect(card).toContainText("Results hidden until it ends");
    await expect(card).toContainText(/ends in (1 hour|1h|60 min|59 ?m)/);
    await pollAnswer(b, question, "North").click();
    await expect(poll(a, question)).toContainText("1 vote ·");
});

test("polls kept for admins in threads are offered to a member in the chat, not in its threads", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const { page, tree } = b;
    const [MEMBER, ADMIN] = [1, 3];
    const root = unique("root");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"), {
        threadPermissions: { default: MEMBER, poll: ADMIN },
    });
    await openGroup(b, groupId);
    await sendText(b, root);
    /** What the composer on top offers to add, once it's all there. */
    const offered = async (polls: 0 | 1) => {
        await page.getByRole("button", { name: "Add to message" }).last().click();
        const attach =
            tree === "mobile"
                ? page.getByRole("group", { name: "Attach" }).last()
                : page.getByRole("menu").last();
        const item = (name: string) =>
            attach.getByRole(tree === "mobile" ? "button" : "menuitem", { name });
        await expect(item("Send crypto")).toBeVisible();
        await expect(item("Poll")).toHaveCount(polls);
        await page.keyboard.press("Escape");
    };
    await offered(1);
    await openGroup(b, groupId);
    await messageAction(b, root, "thread");
    await expect(page.getByRole("textbox", { name: /^Reply to/ })).toBeVisible();
    await offered(0);
});

test("a poll that's ended takes no more votes and shows the results it kept hidden", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const question = unique("quick one");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await openGroup(b, groupId);
    // long enough to open it and vote
    await postPoll(a, groupId, question, ["Tea", "Coffee"], true, 25_000);
    const card = poll(b, question);
    await expect(card).toContainText(/ends in /);
    await pollAnswer(b, question, "Tea").click();
    await expect(card).toContainText("1 vote ·");
    await expect(pollAnswer(b, question, "Tea")).not.toHaveAccessibleName(/100%/);

    // the canister closes it on its own time, and everyone hears
    await openGroup(a, groupId);
    for (const user of [a, b]) {
        await expect(poll(user, question)).toContainText("1 vote · closed", { timeout: 90_000 });
        await expect(pollAnswer(user, question, "Tea")).toHaveAccessibleName(/100%/);
    }
    // a hasn't voted, and can't now
    await pollAnswer(a, question, "Coffee").click();
    await expect(pollAnswer(a, question, "Coffee")).not.toBeChecked();
    await expect(poll(a, question)).toContainText("1 vote · closed");
});

test("a vote reaches the poll's author, and so does changing it", async ({ pair }) => {
    const { a, b, idB } = pair;
    const question = unique("which day");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await postPoll(a, groupId, question, ["Monday", "Friday"]);
    await openGroup(a, groupId);
    await expect(poll(a, question)).toBeVisible();

    await pollAnswer(b, question, "Friday").click();
    await expect(pollAnswer(a, question, "Friday")).toHaveAccessibleName(/100%/);
    await expect(poll(a, question)).toContainText("1 vote");

    await pollAnswer(b, question, "Monday").click();
    await expect(pollAnswer(a, question, "Monday")).toHaveAccessibleName(/100%/);
    await expect(pollAnswer(a, question, "Friday")).toHaveAccessibleName(/\b0%/);
});

// #11249 invariants 2 and 3
test("a poll says a vote is final and its results wait for its end, before and after a vote", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const question = unique("which month");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await postPoll(a, groupId, question, ["March", "June"], true);
    await openGroup(b, groupId);
    const card = poll(b, question);
    await expect(card).toContainText("Can't change vote");
    await expect(card).toContainText("Results hidden until it ends");
    await expect(card).toContainText("0 votes");

    await pollAnswer(b, question, "June").click();
    await expect(card).toContainText("1 vote ·");
    await expect(card).toContainText("Results hidden until it ends");
    await expect(card).not.toContainText("Vote to see results");
});

test("the builder holds a poll back until it has a question and two different answers", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await openGroup(a, groupId);
    await openBuilder(a);
    const dialog = builder(a);

    await expect(publish(a)).toHaveAttribute("aria-disabled", "true");
    await expect(dialog).toContainText("Add a question");

    await dialog.getByRole("textbox", { name: "Poll question" }).fill("lunch?");
    await dialog.getByRole("textbox", { name: "Answer 1" }).fill("Soup");
    await expect(dialog).toContainText("Add at least two answers");

    // the same answer, ignoring case
    await dialog.getByRole("textbox", { name: "Answer 2" }).fill("SOUP");
    await expect(dialog).toContainText("Answers must be different");
    await expect(publish(a)).toHaveAttribute("aria-disabled", "true");

    await dialog.getByRole("textbox", { name: "Answer 2" }).fill("Salad");
    await expect(publish(a)).not.toHaveAttribute("aria-disabled", "true");
});

test("a public poll's View votes lists who voted for each answer", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const question = unique("which season");
    const groupId = await groupOfTwo(a, b, idB, unique("polls"));
    await postPoll(a, groupId, question, ["Spring", "Autumn"]);
    await openGroup(a, groupId);
    await pollAnswer(b, question, "Autumn").click();
    await expect(pollAnswer(a, question, "Autumn")).toHaveAccessibleName(/100%/);

    await poll(a, question).getByRole("button", { name: "View votes" }).click();
    const votes = a.page.getByRole("dialog", { name: "View poll votes" });
    await expect(votes).toContainText(question);
    await expect(votes.getByRole("region", { name: "Autumn" })).toContainText(nameB);
    await expect(votes.getByRole("region", { name: "Spring" })).not.toContainText(nameB);

    // #11046: a vote cast while the list is open shows in it
    await pollAnswer(b, question, "Spring").click();
    await expect(votes.getByRole("region", { name: "Spring" })).toContainText(nameB);
    await expect(votes.getByRole("region", { name: "Autumn" })).not.toContainText(nameB);

    await a.page.keyboard.press("Escape");
    await expect(votes).toBeHidden();
});
