import { createCommunity } from "../fixtures/communities";
import { diamondGate, paymentGate } from "../fixtures/gates";
import { createPublicGroup, groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, messageRow, openMessage, sendText } from "../fixtures/messages";
import { buyMonth, fundIcp, icpBalance, ICP_LEDGER } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { postPrize } from "../fixtures/prizes";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { postSwapOffer } from "../fixtures/swaps";
import type { User } from "../fixtures/users";

// App store builds (#10550 phase 3, epic #10363): what an app store build of v3 mobile leaves out
// (utils/features.ts). They run in v3-store, against a store build: OC_E2E_STORE=true npm test.
// Store builds are the apps, which run v3 mobile, so there's no desktop project for them.

test.skip(
    process.env.OC_E2E_STORE !== "true",
    "needs an app store build: OC_E2E_STORE=true npm test",
);

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** `tipper` tips 0.1 ICP to `recipient` for the group's newest message, through their client. */
async function tipLatest(tipper: User, groupId: string, recipient: string) {
    const outcome = await tipper.page.evaluate(
        async ({ groupId, recipient, ledger }) => {
            const client = window.__ocTest!.client;
            const chatId = { kind: "group_chat" as const, groupId };
            const { event } = client.lookupChatSummary(chatId)!.latestMessage!;
            return client.tipMessage({ chatId }, event, {
                kind: "pending",
                ledger,
                token: "ICP",
                recipient,
                amountE8s: 10_000_000n,
                feeE8s: 10_000n,
                createdAtNanos: BigInt(Date.now()) * 1_000_000n,
            });
        },
        { groupId, recipient, ledger: ICP_LEDGER },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("tipped");
}

test("a store build's composer offers no prize, crypto transfer or swap", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("store"));
    await openGroup(a, groupId);

    await a.page.getByRole("button", { name: "Add to message" }).click();
    const attach = a.page.getByRole("group", { name: "Attach" });
    await expect(attach.getByRole("button", { name: "Poll" })).toBeVisible();
    for (const name of ["Prize", "Send crypto", "Swap"]) {
        await expect(attach.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await a.page.keyboard.press("Escape");

    // nor by command: /poll is offered, /crypto isn't
    const commands = a.page.getByRole("listbox", { name: "Bot commands" });
    await composer(a).pressSequentially("/");
    await expect(commands.getByRole("option", { name: /\/poll\b/ })).toBeVisible();
    await expect(commands.getByRole("option", { name: /\/crypto\b/ })).toHaveCount(0);
});

// the money in a chat is made on the website, through the client here, and only shown in a store build
test("a store build shows tips, prizes and swap offers, with no way to tip, claim or accept", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair; // a is a Diamond member, whose swap offers may be made
    await fundIcp(a, 3);
    await expect.poll(() => icpBalance(a)).toBeGreaterThan(200_000_000n);
    const groupId = await groupOfTwo(a, b, idB, unique("money"));
    const text = unique("tip me");
    await openGroup(b, groupId);
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    // someone else's message, which any other build offers Tip on
    const menu = await openMessage(a, text);
    await expect(menu.getByRole("menuitem", { name: "Tip", exact: true })).toHaveCount(0);
    await a.page.keyboard.press("Escape");
    await tipLatest(a, groupId, idB);
    await expect(messageRow(b, text)).toContainText(/0\.10?\s*ICP/);

    await postPrize(a, groupId);
    // a's own card has no Claim in any build; b's would
    await expect(b.page.getByText("1 of 1 left")).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Claim prize" })).toHaveCount(0);

    await openDirectChat(b, idA);
    const hello = unique("hello");
    await sendText(b, hello);
    await openDirectChat(a, idB);
    await expectMessage(a, hello);
    await postSwapOffer(a, idB, 60 * 60 * 1000);
    await expect(b.page.getByRole("button", { name: /0\.50?.*ICP/ }).last()).toBeVisible();
    await expect(b.page.getByRole("button", { name: "Accept swap" })).toHaveCount(0);
});

test("a store build has no wallet", async ({ pair }) => {
    const { a } = pair;
    await a.page.goto("/");
    const tabs = a.page.getByRole("tablist");
    await expect(tabs.getByRole("tab", { name: /^Chats/ })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: /^Wallet/ })).toHaveCount(0);

    // its address lands on Chats
    await a.page.goto("/wallet");
    await expect(tabs.getByRole("tab", { name: /^Chats/ })).toHaveAttribute(
        "aria-selected",
        "true",
    );
});

test("a store build sells no Diamond and no streak insurance, and says neither can be got", async ({
    users,
}) => {
    const user = await users.signedIn("basic");
    // the screen explains it, to someone without it and to someone whose month could be extended
    const explained = async (status: string) => {
        await user.page.goto("/profile_summary");
        await user.page.getByRole("button", { name: `Diamond membership ${status}` }).click();
        await expect(user.page.getByText("What you get")).toBeVisible();
        await expect(
            user.page.getByRole("button", { name: /^(Upgrade to|Extend) Diamond$/ }),
        ).toHaveCount(0);
    };
    await explained("Not a member");

    // what needs Diamond leads there without saying it can be got
    await user.page.goto("/");
    await user.page.getByRole("button", { name: "Chats options" }).click();
    await user.page.getByRole("menuitem", { name: "New group" }).click();
    await user.page.getByRole("button", { name: "Next" }).click();
    await user.page.getByRole("button", { name: /^Access gates/ }).click();
    await expect(user.page.getByRole("button", { name: "Explore Diamond" })).toBeVisible();
    await expect(user.page.getByRole("button", { name: "Get Diamond" })).toHaveCount(0);

    // nor is streak insurance sold, on CHIT's screen
    await user.page.goto("/");
    await user.page.getByRole("button", { name: /^CHIT/ }).click();
    await expect(user.page.getByRole("button", { name: /^Claim \d+ CHIT$/ })).toBeVisible();
    await expect(user.page.getByRole("button", { name: /insurance|^Insured/i })).toHaveCount(0);

    // a month bought on the website, through the client here
    await fundIcp(user, 1);
    await buyMonth(user);
    await expect(() => explained("Active")).toPass({ timeout: 60_000 });
});

test("a store build never shows an offensive group or adult community, nor a switch for them", async ({
    users,
    moderator,
}) => {
    const [owner, viewer] = await Promise.all([
        users.signedIn("owner", { diamond: true }),
        users.signedIn("viewer"),
    ]);
    const { page } = viewer;
    const [OFFENSIVE, ADULT] = [1, 2];
    // they turned both on, on the website: any other build would show them all of this
    const shown = await page.evaluate(
        (flags) => window.__ocTest!.client.setModerationFlags(flags),
        OFFENSIVE | ADULT,
    );
    expect(shown).toBe(OFFENSIVE | ADULT);
    // the search takes terms of 20 characters at most
    const term = unique("x").split(" ").pop()!;
    const [fineGroup, rudeGroup] = [`fine g${term}`, `rude g${term}`];
    await createPublicGroup(owner, fineGroup);
    const groupId = await createPublicGroup(owner, rudeGroup);
    await createCommunity(owner, `Fine ${term}`);
    const communityId = await createCommunity(owner, `Adult ${term}`);
    const flagged = await moderator.page.evaluate(
        async ({ groupId, communityId, offensive, adult }) => {
            const client = window.__ocTest!.client;
            return [
                await client.setGroupModerationFlags(groupId, offensive),
                await client.setCommunityModerationFlags(communityId, adult),
            ];
        },
        { groupId, communityId, offensive: OFFENSIVE, adult: ADULT },
    );
    expect(flagged).toEqual([true, true]);

    // Explore finds the community that isn't flagged, and only that
    await page.goto("/communities");
    await page.getByPlaceholder("Search communities").fill(term);
    await expect(page.getByRole("button", { name: new RegExp(`Fine ${term}`) })).toBeVisible();
    await expect(page.getByText(`Adult ${term}`)).toHaveCount(0);
    // and so does the chat list's search, of groups
    await page.goto("/");
    await page.getByRole("button", { name: "Search chats, people and groups" }).click();
    await page.getByPlaceholder("Search chats, people and groups").fill(term);
    await expect(page.getByRole("button", { name: new RegExp(fineGroup) })).toBeVisible();
    await expect(page.getByText(rudeGroup)).toHaveCount(0);

    // a link to either is turned away
    for (const url of [`/group/${groupId}`, `/community/${communityId}`]) {
        await page.goto(url);
        const alert = page.getByRole("alertdialog", { name: "Content not available" });
        await expect(alert).toBeVisible();
        await alert.getByRole("button", { name: "Close" }).click();
        await expect(page.getByRole("button", { name: /^Join/ })).toHaveCount(0);
    }

    // and the settings have no switch to show them
    await page.goto("/profile_summary");
    await page.getByRole("button", { name: "Chats", exact: true }).click();
    await expect(page.getByRole("switch", { name: /^Ask before deleting/ })).toBeVisible();
    await expect(page.getByRole("switch", { name: /^(Offensive|Adult|Under review)/ })).toHaveCount(
        0,
    );
});

test("a store build can't pay a payment gate, and doesn't offer Diamond for a Diamond gate", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("paid");
    const groupId = await createPublicGroup(owner, name, paymentGate(1));

    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: "Review and join" }).click();
    const sheet = b.page.getByRole("dialog", { name: `Join ${name}` });
    await expect(sheet.getByText("A payment this app can't make")).toBeVisible();
    await expect(sheet.getByRole("button", { name: /and join$|^Join group$/ })).toBeDisabled();

    const diamonds = unique("diamonds");
    await openGroup(b, await createPublicGroup(owner, diamonds, diamondGate));
    await b.page.getByRole("button", { name: "Review and join" }).click();
    const needs = b.page.getByRole("dialog", { name: `Join ${diamonds}` });
    await expect(needs.getByText(/Diamond/).first()).toBeVisible();
    await expect(needs.getByRole("button", { name: /^Join group$|and join$/ })).toBeDisabled();
    await expect(needs.getByRole("button", { name: "Get Diamond" })).toHaveCount(0);
});
