import { expectMessage, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openDirectChat } from "../fixtures/routes";
import { userIdOf } from "../fixtures/users";

// Profile and CHIT (#10550 phase 3): what someone changes about themselves is what others see,
// and the daily CHIT claim.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

test("a new display name reaches the people you chat with", async ({ users }) => {
    // their own people: the pair's display names are what other specs see
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const [idA, idB] = (await Promise.all([userIdOf(a), userIdOf(b)])) as [string, string];
    const text = unique("hello");
    await openDirectChat(a, idB);
    await sendText(a, text);
    await openDirectChat(b, idA);
    await expectMessage(b, text);
    const name = unique("Shown As").slice(0, 20);

    if (a.tree === "desktop") {
        // the rail's own-profile button, named by display name and @handle
        await a.page.getByRole("button", { name: new RegExp(`@${a.username}$`) }).click();
        await a.page.getByRole("button", { name: /^Display name/ }).click();
        await a.page.getByPlaceholder("Add a display name").fill(name);
        await a.page.getByRole("button", { name: "Save", exact: true }).click();
    } else {
        await a.page.goto("/");
        await a.page.getByRole("tab", { name: "You" }).click();
        await a.page.getByRole("button", { name: "Edit profile" }).first().click();
        await a.page.getByRole("textbox", { name: "Display name" }).fill(name);
        await a.page.getByRole("button", { name: "Save changes" }).click();
    }

    // other people's summaries are refreshed once a minute (USER_UPDATE_INTERVAL), the first a
    // minute after the page loads
    await expect(b.page.getByText(name).first()).toBeVisible({ timeout: 90_000 });
});

test("claiming today's CHIT starts a streak", async ({ users }) => {
    // their own person: a claim can't be made twice in a day
    const a = await users.signedIn("chit");
    await a.page.goto("/");

    if (a.tree === "desktop") {
        await a.page.getByRole("button", { name: /^Claim today's CHIT/ }).click();
        await a.page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(
            a.page.getByRole("button", { name: /^Claimed today · 1 day streak/ }),
        ).toBeVisible();
    } else {
        await a.page.getByRole("button", { name: "CHIT: today's claim is ready" }).click();
        await a.page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
        await expect(
            a.page.getByText(/1 day streak|1-day streak|Streak\s*1/i).first(),
        ).toBeVisible();
    }
});
