import { mkdirSync, rmdirSync } from "node:fs";
import path from "node:path";
import type { Locator } from "@playwright/test";
import { chatMenuItem, openChatMenu } from "../fixtures/chatMenu";
import { createChannel, createCommunity, createExternalChannel } from "../fixtures/communities";
import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import {
    composer,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    pickFrom,
    sendPhoto,
    uniquePhoto,
    sendText,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";
import { addPlatformOperator, leasesDir } from "../replica/replica.mjs";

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

test("a group a moderator freezes is frozen for its members, until it's unfrozen", async ({
    pair,
    moderator,
}) => {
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
    await confirm.getByRole("textbox").fill("e2e: spam");
    await confirm.getByRole("button", { name: "Freeze", exact: true }).click();

    await openGroup(b, groupId);
    await expect(b.page.getByText("This chat has been frozen").first()).toBeVisible({
        timeout: 60_000,
    });
    // its timeline says who did, and why
    const event = b.page.getByText(`Chat frozen by ${moderator.username}`).first();
    await expect(event).toBeVisible();
    await expect(b.page.getByText("Reason: e2e: spam").first()).toBeVisible();
    await expect(composer(b)).toHaveCount(0);

    // a moderator can still open it, though they aren't in it (#11511)
    await openGroup(moderator, groupId);
    await chatMenuItem(moderator, "Unfreeze group");
    await expect(async () => {
        await openGroup(b, groupId);
        await expect(
            b.page.getByText(`Chat unfrozen by ${moderator.username}`).first(),
        ).toBeVisible({ timeout: 5_000 });
        await expect(composer(b)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("a community a moderator freezes has its embedded channel's page taken away and its channels closed to messages, until it's unfrozen", async ({
    users,
    moderator,
}) => {
    // their own person: a user can only ever make 10 communities
    const owner = await users.signedIn("owner", { diamond: true });
    const url = "https://example.com/embedded";
    await owner.context.route("https://example.com/**", (route) =>
        route.fulfill({ contentType: "text/html", body: "<p>an embedded page</p>" }),
    );
    const communityId = await createCommunity(owner, unique("embeds"));
    const channelId = await createExternalChannel(owner, communityId, unique("embedded"), url);
    const frame = owner.page.locator('iframe[aria-label="External Content"]');
    const taken = owner.page.getByText("External content has been frozen by a platform moderator");
    const open = (id = channelId) => owner.page.goto(`/community/${communityId}/channel/${id}`);
    const talk = await createChannel(owner, communityId, unique("talk"));
    const frozen = owner.page.getByText("This chat has been frozen");
    await open(talk);
    await expect(composer(owner)).toBeVisible();
    await open();
    await expect(frame).toBeVisible();

    /** Picks a platform moderator's item from the community's preview. */
    const pick = async (item: string) => {
        const { page, tree } = moderator;
        await page.goto(`/community/${communityId}`);
        if (tree === "desktop") await expect(page).toHaveURL(/\/channel\/\d+/);
        await page
            .getByRole("button", {
                name: tree === "desktop" ? "More options" : /^(Community|Chat) options$/,
            })
            .first()
            .click();
        await page.getByRole("menuitem", { name: item }).click();
    };
    await pick("Freeze community");
    await moderator.page
        .getByRole("dialog", { name: /Freeze community/ })
        .getByRole("button", { name: "Freeze", exact: true })
        .click();
    await expect(async () => {
        await open();
        await expect(taken).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await expect(frame).toHaveCount(0);
    // and nobody can send in its other channels
    await open(talk);
    await expect(frozen.first()).toBeVisible();
    await expect(composer(owner)).toHaveCount(0);

    await pick("Unfreeze community");
    await expect(async () => {
        await open();
        await expect(frame).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await expect(taken).toHaveCount(0);
    await open(talk);
    await expect(composer(owner)).toBeVisible();
});

test(
    "a moderator can delete a frozen group from the browser's console",
    { tag: "@desktop-only" },
    async ({ pair, moderator }) => {
        const { a } = pair;
        const name = unique("delete frozen");
        const groupId = await createPublicGroup(a, name);
        await openGroup(a, groupId);
        await expect(composer(a)).toBeVisible();
        await openGroup(moderator, groupId);
        await chatMenuItem(moderator, "Freeze group");
        await moderator.page
            .getByRole("dialog", { name: /Freeze group/ })
            .getByRole("button", { name: "Freeze", exact: true })
            .click();
        await expect(moderator.page.getByText(/has been frozen/).first()).toBeVisible();

        await moderator.page.evaluate(
            (id) => window.platformModerator!.deleteFrozenGroup(id),
            groupId,
        );
        // gone, even for its owner, who's told so
        await expect(async () => {
            await a.page.goto("/");
            await expect(
                a.page.getByText(`The public group "${name}" was deleted`).first(),
            ).toBeVisible({ timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
        await expect(a.page.getByRole("button", { name: new RegExp(`^${name}`) })).toHaveCount(0);
    },
);

// The words are harmless: nothing on the suite's replica classifies them (it has no OpenAI key). Its
// card can reach the moderators' channel another test sets for a while, which looks for its own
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
    // under their name in the header
    await expect(b.page.getByText("Account suspended", { exact: true })).toBeVisible();

    await openDirectChat(moderator, id);
    await chatMenuItem(moderator, "Un-suspend user");
    await expect(moderator.page.getByText(/un-suspended$/).first()).toBeVisible();

    // it can be a minute before their app hears it was lifted. It can start again as it hears, losing
    // what's being typed
    const text = unique("back again");
    suspended.page.setDefaultTimeout(15_000);
    await expect(async () => {
        await openDirectChat(suspended, idA);
        await sendText(suspended, text);
    }).toPass({ timeout: 90_000 });
    // a's app may have heard of the suspension, and hides what they send until it hears it was lifted.
    // It asks once a minute from when it starts, so it's left open rather than loaded again
    await openDirectChat(a, id);
    await expect(messageRow(a, text)).toBeVisible({ timeout: 90_000 });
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

/**
 * Runs `body` while no other test has the platform's one moderation channel: the other tree's
 * worker, whose channel would get this one's report cards.
 */
async function withModerationChannel(body: () => Promise<void>): Promise<void> {
    const lock = path.join(leasesDir, "moderation-channel");
    await expect
        .poll(
            () => {
                try {
                    mkdirSync(lock);
                    return true;
                } catch {
                    return false;
                }
            },
            { timeout: 300_000 },
        )
        .toBe(true);
    try {
        await body();
    } finally {
        rmdirSync(lock);
    }
}

// The photos are a 16x16 square: nothing here is, or looks like, what it's reported as. Without
// text there's nothing to classify, so a report of one goes to the moderators at once
test("moderators judge a report from its card, once they've seen its media, and an operator records its filing with the NCA", async ({
    users,
    pair,
    moderator,
}) => {
    test.setTimeout(600_000);
    const { a, nameA } = pair; // reports
    // operators, for good: two, as one proposes what another confirms. One of them sends what's
    // reported, and is suspended for it
    const [operator, sender] = [
        await users.signedIn("operator"),
        await users.signedIn("sender", { diamond: true }),
    ];
    const [idSender, idModerator] = [(await userIdOf(sender))!, (await userIdOf(moderator))!];
    for (const user of [operator, sender]) addPlatformOperator((await userIdOf(user))!);
    const mobile = moderator.tree === "mobile";
    const text = unique("not what it's reported as");

    await withModerationChannel(async () => {
        const communityId = await createCommunity(sender, unique("moderation"));
        const channelId = await createChannel(sender, communityId, unique("reports"));
        const cards = `/community/${communityId}/channel/${channelId}`;
        for (const user of [moderator, operator]) {
            await user.page.goto(cards);
            const join = user.page.getByRole("button", { name: "Join community", exact: true });
            // a phone has the community's page under the channel's
            await join.last().click();
            await expect(composer(user)).toBeVisible();
        }
        const actions = await operator.page.evaluate(
            async ({ communityId, channelId, idModerator }) => {
                const client = window.__ocTest!.client;
                const channel = await client.proposeSetInternalModerationChannel({
                    communityId,
                    channelId,
                });
                const reviewers = await client.proposeSetVaultReviewers([idModerator]);
                return [channel?.actionId, reviewers?.actionId];
            },
            { communityId, channelId, idModerator },
        );
        for (const id of actions) {
            const confirmed = await sender.page.evaluate(
                (id) => window.__ocTest!.client.confirmProtectedAction(id!),
                id,
            );
            expect(confirmed.kind).toBe("success");
        }

        // two photos are reported as something the rules forbid, another as child sexual content
        const groupId = await createPublicGroup(a, unique("reported"));
        await openGroup(sender, groupId);
        await sender.page.getByRole("button", { name: "Join group", exact: true }).click();
        await expect(composer(sender)).toBeVisible();
        // with no caption, its row has only its time
        const photo = a.page.getByRole("group").filter({ hasText: /^\s*\d\d:\d\d/ });
        const report = async (reason: string) => {
            const form = a.page.getByRole("dialog", { name: "Report message" });
            await form.getByText(reason).click();
            await form.getByRole("button", { name: "Report", exact: true }).click();
            await expect(form).toHaveCount(0);
            // sent: the page reloads next
            await expect(
                a.page.getByText(
                    mobile
                        ? "Message reported"
                        : "The message has been reported to the platform moderators",
                    { exact: true },
                ),
            ).toBeVisible();
        };
        const reportItem = a.page.getByRole("menuitem", { name: "Report", exact: true });
        const [scams, violence] = [
            "Message promotes a financial scam",
            "Message contains excessive violence",
        ];
        for (const [i, reason] of [scams, violence].entries()) {
            // each its own, as what's been quarantined can't be posted again
            await openGroup(sender, groupId);
            await sendPhoto(sender, "", await uniquePhoto(sender));
            await openGroup(a, groupId);
            await expect(photo).toHaveCount(i + 1);
            // the newest comes first
            await expect(async () => {
                if (!(await reportItem.isVisible())) await photo.first().click({ button: "right" });
                await reportItem.click({ timeout: 2_000 });
            }).toPass({ timeout: 60_000 });
            await report(reason);
        }
        await openGroup(sender, groupId);
        await sendPhoto(sender, text, await uniquePhoto(sender));
        await openGroup(a, groupId);
        await messageAction(a, text, "report");
        await report("Message contains child sexual content");

        // all reach the moderators' channel
        const { page } = moderator;
        const card = (user: User, reason: string) =>
            user.page
                .getByRole("group")
                .filter({ hasText: "Moderation report" })
                .filter({ hasText: sender.username! })
                .filter({ hasText: reason })
                .last();
        const [scam, violent, csam] = [
            card(moderator, scams),
            card(moderator, violence),
            card(moderator, "Quarantined content"),
        ];
        await page.goto(cards);
        for (const c of [scam, violent, csam]) {
            await expect(c).toContainText(sender.username!, { timeout: 60_000 });
            await expect(c).toContainText(nameA);
        }
        await expect(scam.getByRole("link", { name: "View message" })).toHaveAttribute(
            "href",
            new RegExp(groupId),
        );
        await expect(csam).toContainText(text);
        await expect(csam).toContainText("sexual/minors");
        await expect(csam).toContainText("Message link unavailable for CSAM reports");

        // no verdict before the media's been seen
        const see = async (c: Locator, title: string) => {
            const review = c.getByRole("button", { name: "Review media" });
            await expect(review).toBeVisible();
            await expect(c.getByRole("button", { name: "Dismiss" })).toHaveCount(0);
            await review.click();
            const viewer = page.getByRole("dialog", { name: title });
            await viewer.getByRole("button", { name: "Review", exact: true }).click();
            await expect(viewer.getByRole("img").or(viewer.locator("img")).first()).toBeVisible();
            await viewer.getByRole("button", { name: "Close", exact: true }).last().click();
            await expect(viewer).toHaveCount(0);
        };
        await see(scam, "Reported media review");
        await scam.getByRole("button", { name: "Dismiss" }).click();
        await expect(scam).toContainText(`Resolved by ${moderator.username}`);
        await see(csam, "Quarantined media review");
        // who has looked is on record
        await csam.getByRole("button", { name: /access log/i }).click();
        const log = page.getByRole("dialog", { name: /access log/i });
        await expect(
            log.getByText(new RegExp(`\\(${moderator.username}\\)`)).first(),
        ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(log).toHaveCount(0);
        await csam.getByRole("switch", { name: "Imminent threat to a child" }).click();
        await csam.getByRole("button", { name: "CSAM", exact: true }).click();
        await expect(csam).toContainText("Upheld as CSAM");
        await expect(csam).toContainText("URGENT: imminent threat");
        // and its sender is suspended, which the app looks up again once a minute
        await openDirectChat(a, idSender);
        await expect(
            a.page.getByText("This user's account is suspended. You can't send them messages."),
        ).toBeVisible({ timeout: 120_000 });

        await see(violent, "Reported media review");
        await violent.getByRole("button", { name: "Uphold", exact: true }).click();
        await expect(violent).toContainText(/^(?!.*Upheld as CSAM).*Upheld/s);

        // the checklist for filing it by hand is the moderators' and operators' alone
        const checklist = (await csam
            .getByRole("link", { name: "Manual filing checklist" })
            .getAttribute("href"))!;
        const index = new URL(checklist, page.url()).searchParams.get("report")!;
        await page.goto(checklist);
        await expect(
            page.getByText(new RegExp(`Report #${index} · 0 items checked`)),
        ).toBeVisible();
        const item = page.getByRole("checkbox", { name: /designated vault reviewer/ });
        await item.check();
        await page.reload();
        await expect(item).toBeChecked();
        await a.page.goto(checklist);
        await expect(a.page.getByText(/report directly to the police/)).toBeVisible();
        await expect(a.page.getByRole("checkbox")).toHaveCount(0);

        // an operator, whose app knows they're one once it starts again, records the filing
        const reference = unique("URN").replace(" ", "-");
        const register = async (row: string) => {
            await operator.page.goto("/admin/reports");
            await expect(
                operator.page.getByRole("row", { name: new RegExp(`#${index}\\b.*${row}`) }),
            ).toBeVisible();
        };
        if (!mobile) await register("urgent");
        await operator.page.goto(cards);
        const theirs = card(operator, "Upheld as CSAM");
        await theirs.getByRole("button", { name: /^(File with the NCA|Record filing)$/ }).click();
        const filing = operator.page.getByRole("dialog");
        // where the platform can file it itself, by hand is the other choice
        const byHand = filing.getByRole("tab", { name: "Record filing" });
        await expect(byHand).toBeVisible();
        await byHand.click();
        await filing.getByRole("textbox", { name: "Portal reference (URN)" }).fill(reference);
        await filing.getByRole("button", { name: "Record", exact: true }).click();
        await expect(theirs).toContainText(`Authority report filed: ${reference}`);
        await page.goto(cards);
        await expect(csam).toContainText(`Authority report filed: ${reference}`, {
            timeout: 60_000,
        });
        if (mobile) return;

        // the operators' console: the register, when messages go for review, and a legal hold
        await register(reference);
        await operator.page.goto("/admin/moderation");
        const console = operator.page.getByRole("main");
        const threshold = console.getByRole("textbox").first();
        await threshold.fill("2");
        await expect(console.getByRole("button", { name: "Apply" })).toBeDisabled();
        await threshold.fill("0.9");
        await console.getByRole("button", { name: "Apply" }).click();
        await expect(console.getByText("Moderation referral config updated")).toBeVisible();
        await threshold.fill("");
        await console.getByRole("button", { name: "Apply" }).click();
        await expect(console.getByText("Moderation referral disabled")).toBeVisible();
        await console.getByRole("textbox", { name: "Report index" }).fill(index);
        await console.getByRole("textbox", { name: "Request reference" }).fill(reference);
        await console.getByRole("button", { name: "Set hold" }).click();
        await expect(console.getByText("Legal hold set")).toBeVisible();
    });
});
