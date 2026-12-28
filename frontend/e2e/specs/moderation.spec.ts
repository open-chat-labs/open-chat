import type { Locator } from "@playwright/test";
import { chatMenuItem, openChatMenu } from "../fixtures/chatMenu";
import { createCommunity } from "../fixtures/communities";
import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import {
    composer,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    pickFrom,
    sendText,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Reporting and moderation (#10550 phase 3). The seed makes some pool users platform moderators
// (replica/seed.mjs). Moderators act from a phone too (#11014), so every test runs on both trees.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The platform's reports, as a moderator's client reads them (user_index reported_messages). */
async function reports(moderator: User): Promise<string> {
    return moderator.page.evaluate(() => window.__ocTest!.client.reportedMessages(undefined));
}

/** Opens the report form for the open chat's message `text`, with its reasons showing. */
async function openReport(user: User, text: string): Promise<Locator> {
    await messageAction(user, text, "report");
    const report = user.page.getByRole("dialog", { name: "Report message" });
    await expect(report.getByText("Message promotes a financial scam")).toBeVisible();
    return report;
}

/** Suspends the user, through the moderator's client: the menu's Suspend has its own test. */
async function suspend(moderator: User, userId: string): Promise<void> {
    const suspended = await moderator.page.evaluate(
        (id) => window.__ocTest!.client.suspendUser(id, "e2e: spam"),
        userId,
    );
    expect(suspended).toBe(true);
}

test("a reported message reaches the platform moderators", async ({ pair, moderator }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("reports"));
    const text = unique("buy my coin");
    await openGroup(a, groupId);
    await sendText(a, text);
    await openGroup(b, groupId);
    await expectMessage(b, text);
    const before = await reports(moderator);

    const report = await openReport(b, text);
    await report.getByText("Message promotes a financial scam").click();
    await report.getByRole("button", { name: "Report", exact: true }).click();
    await expect(b.page.getByText(/reported/i).first()).toBeVisible();

    // a new report, about this group, with the reason picked (#10717)
    await expect.poll(() => reports(moderator)).not.toBe(before);
    expect(await reports(moderator)).toContain(groupId);
    const ours = (JSON.parse(await reports(moderator)) as { reasons?: object }[])
        .filter((r) => JSON.stringify(r).includes(groupId))
        .map((r) => Object.values(r.reasons ?? {}));
    expect(ours).toEqual([["Scam"]]);
});

test("someone a moderator suspends can't send, is told why, and can ask for a human review", async ({
    users,
    moderator,
}) => {
    // their own person: a suspension lasts the run
    const suspended = await users.signedIn("suspended");
    const idSuspended = (await userIdOf(suspended))!;
    await openDirectChat(moderator, idSuspended);

    // the app starts again by itself once it hears of the suspension (#11206)
    const restarted = suspended.page.waitForEvent("load", { timeout: 120_000 });
    await chatMenuItem(moderator, "Suspend user");
    const dialog = moderator.page.getByRole("dialog", { name: /Suspend user/ });
    await dialog.getByPlaceholder("reason for suspension").fill("e2e: spam");
    await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
    // it closes once they're suspended: a client that loads before then never hears of it
    await expect(dialog).toBeHidden({ timeout: 60_000 });

    await restarted;
    await openDirectChat(suspended, (await userIdOf(moderator))!);
    await expect(suspended.page.getByText("Account suspended").first()).toBeVisible({
        timeout: 60_000,
    });

    // #10716: the banner opens the notice, with the reason, and a review request gets an answer
    // (a moderator's own suspension has no automated decision to review, so it may be refused)
    await suspended.page.getByRole("button", { name: "See why" }).click();
    const notice = suspended.page.getByRole("dialog", { name: "Account suspended" });
    await expect(notice.getByText("e2e: spam")).toBeVisible();
    await notice.getByRole("button", { name: "Request human review" }).click();
    await expect(notice.getByText(/Review requested|No reviewable sanction/)).toBeVisible();
});

// #11206 invariant 1: a change to the user's own suspension starts the app again
test(
    "the app starts again when its user is suspended while it's open",
    { tag: "@mobile-only" },
    async ({ users, moderator }) => {
        // their own person: a suspension lasts the run
        const suspended = await users.signedIn("suspended");
        const { page } = suspended;
        const idSuspended = (await userIdOf(suspended))!;
        const restarted = page.waitForEvent("load", { timeout: 90_000 });
        await suspend(moderator, idSuspended);
        await restarted;

        await expect(page.getByRole("tab", { name: "Chats" })).toBeVisible({ timeout: 60_000 });
    },
);

test("a group a moderator freezes is frozen for its members", async ({ pair, moderator }) => {
    const { a, b } = pair; // a, a Diamond member, owns a public group, which b joins
    const name = unique("freeze");
    const groupId = await createPublicGroup(a, name);
    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Join group" }).first().click();
    await expect(b.page.getByRole("textbox", { name: /message/i })).toBeVisible();

    // a moderator who isn't a member, from the group's preview
    await openGroup(moderator, groupId);
    await chatMenuItem(moderator, "Freeze group");
    const confirm = moderator.page.getByRole("dialog", { name: /Freeze group/ });
    await confirm.getByRole("button", { name: "Freeze", exact: true }).click();

    await openGroup(b, groupId);
    await expect(b.page.getByText("This chat has been frozen").first()).toBeVisible({
        timeout: 60_000,
    });
});

// The words are harmless: nothing on the suite's replica classifies them or sends them on (it has no
// OpenAI key and no moderation channel)
test("a message reported as child sexual content is gone for everyone at once, and the form says so first", async ({
    pair,
    moderator,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("urgent"));
    const [kept, text] = [unique("fine"), unique("taken down")];
    await openGroup(a, groupId);
    await sendText(a, kept);
    await sendText(a, text);
    await openGroup(b, groupId);
    await expectMessage(b, text);

    const report = await openReport(b, text);
    const warning = report.getByText(/immediately removes the message/);
    await report.getByText("Message promotes a financial scam").click();
    await expect(warning).toBeHidden();
    await report.getByText("Message contains child sexual content").click();
    await expect(warning).toBeVisible();
    await report.getByRole("button", { name: "Report", exact: true }).click();
    await expect.poll(() => reports(moderator)).toContain(groupId);

    // from a fresh start, for its sender too, whose own account is left for a moderator to judge
    for (const user of [b, a]) {
        await expect(async () => {
            await openGroup(user, groupId);
            await expectMessage(user, kept);
            await expect(user.page.getByText(text)).toHaveCount(0, { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    }
    await expect(composer(a)).toBeVisible();
});

test("reporting a message can delete it too, for those who may delete others' messages", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("delete too"));
    const [owners, members] = [unique("the owner's"), unique("the member's")];
    await openGroup(a, groupId);
    await sendText(a, owners);
    await openGroup(b, groupId);
    await sendText(b, members);

    // a member reports, and that's all
    const plain = await openReport(b, owners);
    await expect(plain.getByText("Delete reported message")).toHaveCount(0);
    await b.page.keyboard.press("Escape");

    const report = await openReport(a, members);
    await report.getByText("Message is threatening").click();
    await report.getByRole("switch", { name: "Delete reported message" }).click();
    await report.getByRole("button", { name: "Report", exact: true }).click();
    await expect(b.page.getByText(members)).toHaveCount(0);
    await expectMessage(b, owners);
});

test("only a platform moderator is offered Suspend and Freeze, or can read the reports", async ({
    pair,
    moderator,
}) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("powers"));
    // a owns the group, which doesn't make them one
    await openDirectChat(a, idB);
    const dm = await openChatMenu(a);
    await expect(dm.getByRole("menuitem", { name: /^Block/ })).toBeVisible();
    await expect(dm.getByRole("menuitem", { name: /suspend/i })).toHaveCount(0);
    await openGroup(a, groupId);
    const group = await openChatMenu(a);
    await expect(group.getByRole("menuitem", { name: /^Mute/ }).first()).toBeVisible();
    await expect(group.getByRole("menuitem", { name: /freeze/i })).toHaveCount(0);
    // nor does the backend hand them over
    await reports(moderator);
    await expect(reports(a)).rejects.toThrow();

    await openDirectChat(moderator, idB);
    const theirs = await openChatMenu(moderator);
    await expect(theirs.getByRole("menuitem", { name: "Suspend user" })).toBeVisible();
});

test("a suspended user can't send in a group, or change their profile", async ({
    users,
    pair,
    moderator,
}) => {
    // their own person: a suspension lasts the run
    const suspended = await users.signedIn("suspended", { diamond: true });
    const { page } = suspended;
    const id = (await userIdOf(suspended))!;
    const groupId = await groupOfTwo(pair.a, suspended, id, unique("suspended"));
    const community = unique("named in");
    await createCommunity(suspended, community);
    // the app starts again once it hears of it, which would close what's opened meanwhile
    const restarted = page.waitForEvent("load", { timeout: 90_000 });
    await suspend(moderator, id);
    await restarted;

    await expect(async () => {
        await openGroup(suspended, groupId);
        await expect(page.getByText("Account suspended").first()).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await expect(composer(suspended)).toHaveCount(0);

    // nor are they offered what everyone else is on their own profile
    if (suspended.tree === "desktop") {
        await page.getByRole("button", { name: new RegExp(`@${suspended.username}$`) }).click();
        const profile = page.getByRole("dialog");
        // #11424 invariant 1: what's there can be read, and none of it edited
        // (the side menu has an About too)
        for (const field of [/^Display name/, /^Username/, /^About Tell people/]) {
            await expect(profile.getByRole("button", { name: field })).toBeDisabled();
        }
        await expect(profile.getByRole("button", { name: "Change photo" })).toHaveCount(0);
        await profile.getByRole("button", { name: "Communities", exact: true }).click();
        await expect(profile.getByRole("button", { name: community })).toBeDisabled();
    } else {
        await page.goto("/profile_summary");
        await page.getByRole("button", { name: "Edit profile" }).first().click();
        for (const field of ["Display name", "Username", "Bio"]) {
            await expect(page.getByRole("textbox", { name: field })).toBeDisabled();
        }
        await expect(page.getByRole("button", { name: "Change photo" })).toBeDisabled();
        // #11432 invariant 1
        await page.goto("/profile_summary");
        await page.getByRole("button", { name: "Communities", exact: true }).click();
        await expect(page.getByText(community).last()).toBeVisible();
        await expect(page.getByRole("button", { name: community })).toHaveCount(0);
    }
});

test("nobody can message someone who's suspended, who can send again once a moderator lifts it", async ({
    users,
    pair,
    moderator,
}) => {
    const { a, b, idA } = pair;
    // their own person: a suspension. Their app is closed for it, as it starts again when one changes
    const suspended = await users.signedIn("suspended");
    const id = (await userIdOf(suspended))!;
    await suspended.page.goto("about:blank");
    await suspend(moderator, id);
    await openDirectChat(b, id);
    await expect(
        b.page.getByText("This user's account is suspended. You can't send them messages."),
    ).toBeVisible();
    await expect(composer(b)).toHaveCount(0);

    await openDirectChat(moderator, id);
    await chatMenuItem(moderator, "Un-suspend user");
    await expect(moderator.page.getByText(/un-suspended$/).first()).toBeVisible();

    // to a, who hasn't met them: it can be a minute before b's app hears it was lifted
    await openDirectChat(suspended, idA);
    const text = unique("back again");
    await sendText(suspended, text);
    await openDirectChat(a, id);
    await expectMessage(a, text);
});

test("someone you've blocked can't reach you, and the setting hides them in groups too", async ({
    users,
}) => {
    // their own people: a block and a setting
    const [reader, blocked] = await Promise.all([
        users.signedIn("reader"),
        users.signedIn("blocked"),
    ]);
    const [idReader, idBlocked] = await Promise.all([userIdOf(reader), userIdOf(blocked)]);
    const groupId = await groupOfTwo(reader, blocked, idBlocked!, unique("hidden"));
    const [before, after, inGroup, own] = ["before", "after", "in the group", "my own"].map(unique);
    await openDirectChat(blocked, idReader!);
    await sendText(blocked, before);
    await openDirectChat(reader, idBlocked!);
    await expectMessage(reader, before);
    await chatMenuItem(reader, "Block");
    await expect(reader.page.getByText("Unblock user to send messages")).toBeVisible();
    // that shows at once: this is when the block has been made
    await expect(reader.page.getByText(/^(User has been blocked|Blocked )/).first()).toBeVisible();

    // they aren't told
    await sendText(blocked, after);
    await expectConfirmed(blocked, after);
    await openGroup(blocked, groupId);
    await sendText(blocked, inGroup);
    await expectConfirmed(blocked, inGroup);

    // in a group they share, only once it's asked for. This was sent last, so once it shows, the
    // reader's app has heard from the backend since the message it mustn't get
    await openGroup(reader, groupId);
    await sendText(reader, own);
    await expectConfirmed(reader, own);
    await expectMessage(reader, inGroup);
    await openDirectChat(reader, idBlocked!);
    await expectMessage(reader, before);
    await expect(reader.page.getByText(after)).toHaveCount(0);
    if (reader.tree === "desktop") {
        await reader.page.goto("/chats?profile");
        await reader.page.getByRole("button", { name: "Chats & calls" }).click();
    } else {
        await reader.page.goto("/profile_summary");
        await reader.page.getByRole("button", { name: "Chats", exact: true }).click();
    }
    const hide = reader.page.getByRole("switch", { name: "Hide messages from blocked users" });
    await hide.click();
    await expect(hide).toBeChecked();
    await openGroup(reader, groupId);
    await expectMessage(reader, own);
    await expect(reader.page.getByText(inGroup)).toHaveCount(0);
    // #11427 invariant 1: it says one's hidden, not deleted
    const hidden = reader.page.getByRole("button", { name: "1 message hidden", exact: true });
    await expect(hidden).toBeVisible();
    await expect(reader.page.getByText(/message deleted/i)).toHaveCount(0);
    // and it can be looked at all the same
    await hidden.click();
    await expect(messageRow(reader, "Message hidden")).toBeVisible();
    await expect(reader.page.getByText(inGroup)).toHaveCount(0);
    await pickFrom(reader, messageRow(reader, "Message hidden"), "Reveal message");
    await expectMessage(reader, inGroup);
});
