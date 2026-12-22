import { groupOfTwo } from "../fixtures/groups";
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
    await user.page.getByRole("button", { name: "Add to message" }).click();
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

// the settings expand in place in v3 desktop, and open in a sheet in v3 mobile
async function allowMultipleAnswers(user: User) {
    await builder(user)
        .getByRole("button", { name: /Settings/ })
        .click();
    const settings =
        user.tree === "mobile"
            ? user.page.getByRole("dialog", { name: "Settings" })
            : builder(user);
    await settings.getByRole("switch", { name: "Allow multiple answers" }).click();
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
    // #11249: a length under an hour, its unit picked first
    await builder(a).getByRole("radio", { name: "Minutes", exact: true }).click();
    await builder(a).getByRole("radio", { name: "45 min", exact: true }).click();
    await allowMultipleAnswers(a);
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
    await expect(poll(b, question)).toContainText(/ends in 4\dm/);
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

// #11249 invariants 5 and 6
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
