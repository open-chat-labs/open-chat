import { chatMenuItem } from "../fixtures/chatMenu";
import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import { expectMessage, messageAction, sendText } from "../fixtures/messages";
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

test("someone a moderator suspends can't send, is told why, and can ask for a human review", async ({
    users,
}) => {
    const [moderator, suspended] = await Promise.all([
        users.signedIn("moderator", { moderator: true }),
        // their own person: a suspension lasts the run
        users.signedIn("suspended"),
    ]);
    const idSuspended = (await userIdOf(suspended))!;
    await openDirectChat(moderator, idSuspended);

    // v3 mobile starts again by itself once it hears of the suspension (#11206)
    const restarted =
        suspended.tree === "mobile"
            ? suspended.page.waitForEvent("load", { timeout: 120_000 })
            : undefined;
    await chatMenuItem(moderator, "Suspend user");
    const dialog = moderator.page.getByRole("dialog", { name: /Suspend user/ });
    await dialog.getByPlaceholder("reason for suspension").fill("e2e: spam");
    await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
    // it closes once they're suspended: a client that loads before then never hears of it
    await expect(dialog).toBeHidden({ timeout: 60_000 });

    if (restarted === undefined) await suspended.page.reload();
    else await restarted;
    await openDirectChat(suspended, (await userIdOf(moderator))!);
    await expect(suspended.page.getByText("Account suspended").first()).toBeVisible({
        timeout: 60_000,
    });
    const notice = suspended.page.getByRole("dialog", { name: "Account suspended" });
    // v3 mobile has told them as it started (#11206); closed, the banner still opens it
    if (suspended.tree === "mobile") {
        await expect(notice).toBeVisible();
        await suspended.page.keyboard.press("Escape");
        await expect(notice).toHaveCount(0);
    }

    // #10716: the banner opens the notice, with the reason, and a review request gets an answer
    // (a moderator's own suspension has no automated decision to review, so it may be refused)
    await suspended.page.getByRole("button", { name: "See why" }).click();
    await expect(notice.getByText("e2e: spam")).toBeVisible();
    await notice.getByRole("button", { name: "Request human review" }).click();
    await expect(notice.getByText(/Review requested|No reviewable sanction/)).toBeVisible();
});

// #11206 invariants 1 and 5: the suspension starts the app again, which says so as it opens
test(
    "someone suspended while the app is open is told at once, whatever they have open",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const [moderator, suspended] = await Promise.all([
            users.signedIn("moderator", { moderator: true }),
            // their own person: a suspension lasts the run
            users.signedIn("suspended"),
        ]);
        const { page } = suspended;
        const idSuspended = (await userIdOf(suspended))!;
        const restarted = page.waitForEvent("load", { timeout: 90_000 });
        expect(
            await moderator.page.evaluate(
                (id) => window.__ocTest!.client.suspendUser(id, "e2e: spam"),
                idSuspended,
            ),
        ).toBe(true);
        await restarted;

        const notice = page.getByRole("dialog", { name: "Account suspended" });
        await expect(notice.getByText("e2e: spam")).toBeVisible({ timeout: 60_000 });
        await page.keyboard.press("Escape");
        await expect(notice).toHaveCount(0);
        await expect(page.getByRole("tab", { name: "Chats" })).toBeVisible();
    },
);

test("a group a moderator freezes is frozen for its members", async ({ users, pair }) => {
    const { a, b } = pair; // a, a Diamond member, owns a public group, which b joins
    const moderator = await users.signedIn("moderator", { moderator: true });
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
