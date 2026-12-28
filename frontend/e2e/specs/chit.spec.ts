import { claimButton, claimChit, openChit, openChitSettings } from "../fixtures/chit";
import { PHOTO } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import type { User } from "../fixtures/users";
import { patchReplies } from "../fixtures/worker";

// CHIT (#10550): what's earned, where it shows, and turning it off. Claiming is profile.spec's.
// Everyone here is a person of the test's own: what they earn and claim lasts the run.

declare global {
    interface Window {
        /** The achievement popups seen, where a test records them */
        __e2ePopups?: string[];
    }
}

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
    // how the photo's own row says it's done: "Earned" for what it pays, or a tick
    const avatarRow = page
        .locator("div")
        .filter({ hasText: /^\s*Upload your profile avatar/ })
        .filter({ visible: true })
        .last();
    const avatarDone =
        tree === "desktop"
            ? avatarRow.getByText("Earned", { exact: true })
            : avatarRow.getByLabel("Done", { exact: true });
    const doneBefore = await done();
    await expect(avatarRow).toContainText(/[\d,]+ CHIT/);
    await expect(avatarDone).toHaveCount(0);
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
        await page.getByRole("button", { name: /^Profile & membership/ }).click();
    } else {
        await page.getByRole("button", { name: "View all", exact: true }).click();
    }
    await expect.poll(done).toBe(doneBefore + 1);
    await expect(avatarDone).toHaveCount(1);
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
    // every popup from here on, however short its stay
    await page.evaluate(() => {
        const popups: string[] = (window.__e2ePopups = []);
        new MutationObserver(() => {
            for (const status of document.querySelectorAll("[role=status]")) {
                const label = status.getAttribute("aria-label") ?? "";
                if (label.startsWith("Achievement unlocked")) popups.push(label);
            }
        }).observe(document.body, { childList: true, subtree: true });
    });
    await addPhoto(user);
    // its CHIT and its popup come in the same update
    await expect
        .poll(async () => (await chitShown(user)).earned, { timeout: 60_000 })
        .toBeGreaterThan(earned);
    // desktop's dialog holds popups back till it's closed. A popup would play then, before the app
    // has asked for updates twice more (it does every 5 seconds)
    if (tree === "desktop") {
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    for (let i = 0; i < 2; i++) {
        const asked = await page.waitForRequest(
            (r) => r.postDataBuffer()?.includes("updates") ?? false,
        );
        await asked.response();
    }
    expect(await page.evaluate(() => window.__e2ePopups)).toEqual([]);
});

test("the claim calendar shows when a day was claimed, in local time or in UTC", async ({
    users,
}) => {
    const user = await users.signedIn("claimer");
    const { page, tree, cdp } = user;
    // hours from UTC all year, so the two times never agree, but on the same day as UTC now: a first
    // claim where it's another day counts for both days
    const [timezoneId, hoursAhead] =
        new Date().getUTCHours() < 12 ? ["Asia/Tokyo", 9] : ["Pacific/Honolulu", -10];
    await cdp.send("Emulation.setTimezoneOverride", { timezoneId });
    await claimChit(user);
    if (tree === "desktop") await page.goto("/chats?chit=calendar");

    // desktop says when in what the pointer opens on the day, a phone on the picked day
    const time = async (zone: "local time" | "UTC") => {
        if (tree === "desktop")
            await page
                .getByRole("button", { name: /^Mon|^Tue|^Wed|^Thu|^Fri|^Sat|^Sun/ })
                .last()
                .hover();
        const shown =
            tree === "desktop"
                ? page.getByText(new RegExp(`^Claimed at \\d\\d:\\d\\d ${zone}$`))
                : page.getByText(/· \d\d:\d\d( UTC)? · \+/);
        await expect(shown.first()).toBeVisible();
        const [, h, m] = /(\d\d):(\d\d)/.exec(await shown.first().innerText())!;
        return Number(h) * 60 + Number(m);
    };
    const local = await time("local time");
    await page.getByRole("radio", { name: "UTC" }).click();
    expect((local - (await time("UTC")) + 1440) % 1440).toBe((hoursAhead * 60 + 1440) % 1440);
});

test("CHIT turned off hides its button and its screens, and back on has the balance it had", async ({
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
    if (tree === "desktop") {
        // at once, in the app that had it
        await page.keyboard.press("Escape");
        await expect(claimButton(user)).toHaveCount(0);
    }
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

test("today's puzzle opens from CHIT", async ({ users }) => {
    const user = await users.signedIn("puzzler");
    const { page, tree } = user;
    // the suite's replica has no puzzle, so its answer is given one
    await patchReplies(user, () => ({
        dailyPuzzleFetch: (response) => {
            response.puzzles = [
                {
                    gameId: "bridges",
                    number: 7,
                    tier: 0,
                    // four islands, one in each corner
                    description: new Uint8Array([1, 3, 3, 2, 0, 2, 0, 0, 0, 2, 0, 2]),
                    startsAt: 0n,
                    expiresAt: BigInt(Date.now() + 3_600_000),
                    enabled: true,
                    entryFee: 0,
                    firstPlayFree: false,
                    hintPrices: [],
                    maxHints: 0,
                    maxFreeChecks: 0,
                    minCardedSolveMs: 0n,
                },
            ];
            response.states = [];
        },
    }));
    await openChit(user);
    await page
        .getByRole("button", { name: tree === "desktop" ? /^Play$/ : /^Daily puzzle/ })
        .click();
    // someone new to the game is shown how it works first
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page.getByText(/The Daily #7/).first()).toBeVisible();
});

test(
    "the leaderboard has this month, last month and all time, and plays Invaders",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const user = await users.signedIn("ranked");
        const { page } = user;
        // the suite's replica has no last month
        await patchReplies(user, () => ({
            chitLeaderboard: (response) => {
                response.thisMonth = [
                    { userId: "aaaaa-aa", username: "this_month_top", balance: 1111 },
                ];
                response.lastMonth = [
                    { userId: "aaaaa-aa", username: "last_month_top", balance: 2222 },
                ];
                response.allTime = [
                    { userId: "aaaaa-aa", username: "all_time_top", balance: 3333 },
                ];
            },
        }));
        await openChit(user);
        await page.getByRole("button", { name: /Leaderboard|You are \d+/ }).click();
        const board = page.locator('[role="dialog"][data-screen-label="Leaderboard"]');
        const month = (ago: number) => {
            const now = new Date();
            return new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(
                Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - ago, 1),
            );
        };
        const boards = [
            { tab: new RegExp(month(0), "i"), top: "this_month_top", score: "1111" },
            { tab: new RegExp(month(1), "i"), top: "last_month_top", score: "2222" },
            { tab: "All time", top: "all_time_top", score: "3333" },
        ];
        for (const { tab, top, score } of boards) {
            await board.getByRole("button", { name: tab }).click();
            await expect(board.getByText(top, { exact: true })).toBeVisible();
            await expect(board.getByText(score, { exact: true })).toBeVisible();
            await expect(board.getByText(/_top$/)).toHaveCount(1);
        }

        await board.getByRole("button", { name: "Play Invaders" }).click();
        // it starts by itself: Start shows only while it isn't being played
        await expect(board.locator("canvas")).toBeVisible();
        await expect(board.getByRole("button", { name: /^(Start|Try again)$/ })).toHaveCount(0);
        await board.getByRole("button", { name: "Back to the high scores" }).click();
        await expect(board.getByRole("button", { name: "All time" })).toBeVisible();
    },
);
