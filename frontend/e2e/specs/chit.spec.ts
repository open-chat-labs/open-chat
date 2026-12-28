import { claimButton, claimChit, openChit, openChitSettings } from "../fixtures/chit";
import { PHOTO } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import type { User } from "../fixtures/users";

// CHIT (#10550): what's earned, where it shows, and turning it off. Claiming is profile.spec's.
// Everyone here is a person of the test's own: what they earn and claim lasts the run.

/** The user's CHIT as the open CHIT dialog or screen shows it: what they have, and all they've earned. */
async function chitShown({ page, tree }: User): Promise<{ balance: number; earned: number }> {
    const chit =
        tree === "desktop"
            ? page.getByRole("dialog").filter({ hasText: "Daily CHIT" })
            : page.getByRole("region", { name: "CHIT" });
    const text = await chit.innerText();
    const number = (re: RegExp) => Number(re.exec(text)?.[1].replaceAll(",", ""));
    return {
        balance: number(/([\d,]+)\s*CHIT/),
        earned: number(tree === "desktop" ? /([\d,]+) earned all time/ : /Lifetime ([\d,]+)/),
    };
}

/** Sets the user's photo, which the first time is an achievement. */
async function addPhoto({ page }: User): Promise<void> {
    await page.evaluate(async (base64) => {
        const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([data], { type: "image/png" }));
        await window.__ocTest!.client.setUserAvatar(data, url);
    }, PHOTO.buffer.toString("base64"));
}

test("an achievement pops up with the CHIT it paid, moves to those done, and adds to the balance and the total", async ({
    users,
}) => {
    const user = await users.signedIn("achiever");
    const { page, tree } = user;
    await openChit(user);
    await expect.poll(async () => (await chitShown(user)).balance).not.toBeNaN();
    const before = await chitShown(user);

    // the ways to earn, with what each pays and which are done
    if (tree === "desktop") {
        await page.getByRole("button", { name: /^Ways to earn CHIT/ }).click();
        await page.getByRole("button", { name: /^Profile & membership/ }).click();
    } else {
        await page.getByRole("button", { name: "View all", exact: true }).click();
    }
    const dialog = page.getByRole("dialog", { name: "Achievements" });
    const done = async () => {
        const count = page.getByText(/\d+ of \d+ done/).last();
        return Number(/(\d+) of \d+ done/.exec(await count.innerText())?.[1]);
    };
    const doneBefore = await done();
    await expect(page.getByText("Upload your profile avatar").last()).toBeVisible();
    if (tree === "desktop") await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // the suite turns the toasts off for its users
    await page.evaluate(() => localStorage.setItem("openchat_chit_popup", "true"));
    await page.goto("/");
    await expect(claimButton(user)).toBeVisible();
    await addPhoto(user);
    const toast = page.getByRole("status", {
        name: /^Achievement unlocked: Upload your profile avatar, plus [\d,]+ CHIT$/,
    });
    await expect(toast).toBeVisible({ timeout: 60_000 });
    const paid = Number(
        /plus ([\d,]+) CHIT/
            .exec((await toast.getAttribute("aria-label"))!)![1]
            .replaceAll(",", ""),
    );
    expect(paid).toBeGreaterThan(0);

    await openChit(user);
    await expect
        .poll(() => chitShown(user))
        .toEqual({ balance: before.balance + paid, earned: before.earned + paid });
    if (tree === "desktop") {
        await page.getByRole("button", { name: /^Ways to earn CHIT/ }).click();
    } else {
        await page.getByRole("button", { name: "View all", exact: true }).click();
    }
    await expect.poll(done).toBe(doneBefore + 1);
});

test("with achievement alerts off, an achievement counts without a popup", async ({ users }) => {
    const user = await users.signedIn("quiet");
    const { page, tree } = user;
    await page.evaluate(() => localStorage.setItem("openchat_chit_popup", "true"));
    await openChitSettings(user);
    const alerts = page.getByRole("switch", {
        name: tree === "desktop" ? "Notify me of achievements" : "Achievement alerts",
    });
    await expect(alerts).toBeChecked();
    await alerts.click();
    await expect(alerts).not.toBeChecked();

    await page.goto("/");
    await claimButton(user).click();
    await expect.poll(async () => (await chitShown(user)).earned).not.toBeNaN();
    const { earned } = await chitShown(user);
    await addPhoto(user);
    // its CHIT and its popup come in the same update
    await expect
        .poll(async () => (await chitShown(user)).earned, { timeout: 60_000 })
        .toBeGreaterThan(earned);
    if (tree === "desktop") await page.keyboard.press("Escape");
    else await page.getByRole("button", { name: "Back" }).first().click();
    await expect(page.getByRole("status", { name: /^Achievement unlocked/ })).toHaveCount(0);
});

test("the claim calendar shows when a day was claimed, in local time or in UTC", async ({
    users,
}) => {
    const user = await users.signedIn("claimer");
    const { page, tree, cdp } = user;
    // nine hours ahead of UTC all year, so the two times never agree
    await cdp.send("Emulation.setTimezoneOverride", { timezoneId: "Asia/Tokyo" });
    await claimChit(user);
    if (tree === "desktop") await page.goto("/chats?chit=calendar");

    const time = async (zone: "local time" | "UTC") => {
        // desktop's is on today's square, which the pointer opens
        if (tree === "desktop") await page.getByRole("button", { name: /Claimed at/ }).hover();
        const shown = page.getByText(new RegExp(`\\d\\d:\\d\\d ${zone}`)).first();
        await expect(shown).toBeVisible();
        const [, h, m] = /(\d\d):(\d\d)/.exec(await shown.innerText())!;
        return Number(h) * 60 + Number(m);
    };
    const local = await time("local time");
    await page.getByRole("radio", { name: "UTC" }).click();
    expect((local - (await time("UTC")) + 1440) % 1440).toBe(9 * 60);
});

test("CHIT turned off is hidden everywhere, and back on has the balance it had", async ({
    users,
}) => {
    const user = await users.signedIn("no-chit");
    const { page, tree } = user;
    await openChit(user);
    await expect.poll(async () => (await chitShown(user)).balance).not.toBeNaN();
    const { balance } = await chitShown(user);

    await openChitSettings(user);
    const chit = page.getByRole("switch", {
        name: tree === "desktop" ? "Enable CHIT & related features" : "CHIT",
        exact: true,
    });
    await chit.click();
    await expect(page.getByText(/^CHIT is off\./)).toContainText(
        `Your ${balance.toLocaleString("en")} CHIT`,
    );
    await page.goto("/");
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible();
    await expect(claimButton(user)).toHaveCount(0);
    if (tree === "desktop") {
        // nor by its link
        await page.goto("/chats?chit");
        await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible();
        await expect(page.getByText("Daily CHIT")).toHaveCount(0);
    } else {
        await page.getByRole("tab", { name: "You" }).click();
        await expect(page.getByRole("button", { name: "Edit profile" }).first()).toBeVisible();
        await expect(page.getByRole("region", { name: "CHIT" })).toHaveCount(0);
    }

    await openChitSettings(user);
    await chit.click();
    await openChit(user);
    await expect.poll(async () => (await chitShown(user)).balance).toBe(balance);
});

test("the CHIT button goes once today's is claimed, for someone who hides it then", async ({
    users,
}) => {
    const user = await users.signedIn("tidy");
    const { page, tree } = user;
    await openChitSettings(user);
    await page
        .getByRole("switch", {
            name:
                tree === "desktop"
                    ? "Hide CHIT icon after claiming"
                    : "Hide the CHIT button after claiming",
        })
        .click();
    // it's there while the claim is due
    await openChit(user);
    await page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
    await expect(page.getByRole("button", { name: /^Claim \d+ CHIT$/ })).toHaveCount(0);

    await page.goto("/");
    await expect(page.getByRole("button", { name: /^OpenChatBot \S/ })).toBeVisible();
    await expect(
        page.getByRole("button", {
            name: tree === "desktop" ? /^(Claim today's CHIT|Claimed today)/ : /^CHIT/,
        }),
    ).toHaveCount(0);
});

test("today's puzzle opens from CHIT", async ({ pair }) => {
    const { a } = pair;
    const { page, tree } = a;
    if (tree === "desktop") {
        await page.goto("/chats?chit");
        await page.getByRole("button", { name: "Try it" }).click();
        await expect(page.getByRole("dialog").getByText(/^The Daily #\d+/)).toBeVisible();
    } else {
        await page.goto("/");
        await page.getByRole("button", { name: /^CHIT/ }).click();
        await page.getByRole("button", { name: /^Daily puzzle/ }).click();
        await expect(page.getByText(/^The Daily #\d+/)).toBeVisible();
    }
});

test(
    "the leaderboard has this month, last month and all time, and plays Invaders",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const user = await users.signedIn("ranked");
        const { page } = user;
        await claimChit(user);
        await page.getByRole("button", { name: /Leaderboard|You are \d+/ }).click();
        const board = page.locator('[role="dialog"][data-screen-label="Leaderboard"]');
        const month = (ago: number) => {
            const now = new Date();
            return new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(
                Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - ago, 1),
            );
        };
        // someone is on this month's board, with their CHIT
        await board.getByRole("button", { name: new RegExp(month(0), "i") }).click();
        await expect(board).toContainText(/1\s*\S+\s*[\d,]+/);
        await board.getByRole("button", { name: new RegExp(month(1), "i") }).click();
        await board.getByRole("button", { name: "All time" }).click();
        await expect(board).toContainText(/1\s*\S+\s*[\d,]+/);

        await board.getByRole("button", { name: "Play Invaders" }).click();
        await board.getByRole("button", { name: "Start" }).click();
        await expect(board.getByRole("button", { name: "Start" })).toHaveCount(0);
        await board.getByRole("button", { name: "Back to the high scores" }).click();
        await expect(board.getByRole("button", { name: "All time" })).toBeVisible();
    },
);
