import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import { expectMessage, messageAction, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type User } from "../fixtures/users";

// Reporting and moderation (#10550 phase 3). The seed makes some pool users platform moderators
// (replica/seed.mjs). v3 mobile has no moderator actions (moderators work from a desktop), so
// suspending and freezing are desktop's; reporting is both trees'.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The platform's reports, as a moderator's client reads them (user_index reported_messages). */
async function reports(moderator: User): Promise<string> {
    return moderator.page.evaluate(() => window.__ocTest!.client.reportedMessages(undefined));
}

test("a reported message reaches the platform moderators", async ({ users, pair }) => {
    const { a, b, idB } = pair;
    const moderator = await users.signedIn("moderator", { moderator: true });
    const groupId = await groupOfTwo(a, b, idB, unique("reports"));
    const text = unique("buy my coin");
    await openGroup(a, groupId);
    await sendText(a, text);
    await openGroup(b, groupId);
    await expectMessage(b, text);
    const before = await reports(moderator);

    await messageAction(b, text, "report");
    const report = b.page.getByRole("dialog", { name: "Report message" });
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

test("someone a moderator suspends can't send, is told why, and can ask for a human review @desktop-only", async ({
    users,
}) => {
    const [moderator, suspended] = await Promise.all([
        users.signedIn("moderator", { moderator: true }),
        // their own person: a suspension lasts the run
        users.signedIn("suspended"),
    ]);
    const idSuspended = (await userIdOf(suspended))!;
    await openDirectChat(moderator, idSuspended);

    await moderator.page.getByRole("main").getByRole("button", { name: "More options" }).click();
    await moderator.page.getByRole("menuitem", { name: "Suspend user" }).click();
    const dialog = moderator.page.getByRole("dialog", { name: /Suspend user/ });
    await dialog.getByPlaceholder("reason for suspension").fill("e2e: spam");
    await dialog.getByRole("button", { name: "Suspend", exact: true }).click();

    await suspended.page.reload();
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

test("a group a moderator freezes is frozen for its members @desktop-only", async ({
    users,
    pair,
}) => {
    const { a, b } = pair; // a, a Diamond member, owns a public group, which b joins
    const moderator = await users.signedIn("moderator", { moderator: true });
    const name = unique("freeze");
    const groupId = await createPublicGroup(a, name);
    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Join group" }).first().click();
    await expect(b.page.getByRole("textbox", { name: /message/i })).toBeVisible();

    // a moderator who isn't a member, from the group's preview
    await openGroup(moderator, groupId);
    await moderator.page.getByRole("main").getByRole("button", { name: "More options" }).click();
    await moderator.page.getByRole("menuitem", { name: "Freeze group" }).click();
    const confirm = moderator.page.getByRole("dialog", { name: /Freeze group/ });
    await confirm.getByRole("button", { name: "Freeze", exact: true }).click();

    await openGroup(b, groupId);
    await expect(b.page.getByText("This chat has been frozen").first()).toBeVisible({
        timeout: 60_000,
    });
});
