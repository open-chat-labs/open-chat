import { createChannel, createCommunity } from "../fixtures/communities";
import {
    allOf,
    anyOf,
    balanceGate,
    diamondGate,
    lifetimeDiamondGate,
    lockedGate,
    paymentGate,
} from "../fixtures/gates";
import { createPublicGroup, openGroupDetails } from "../fixtures/groups";
import { composer, expectMessage, sendText } from "../fixtures/messages";
import { chatBalance, fundChat, fundIcp, icpBalance } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { escapeSheet, openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Access gates (#10550 phase 3): who a gated group lets in. The backend decides every gate
// (gated_groups); these check each tree's join flow against it. Gated groups here are public, so
// their owners are Diamond members.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The preview's join button: "Join group" when the gates are met, "Review and join" when not. */
function joinButton(user: User, name: string) {
    const scope =
        user.tree === "desktop"
            ? user.page.getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            : user.page;
    return scope.getByRole("button", { name: /^(Join group|Review and join)$/ });
}

/** The requirements dialog a gated join opens: desktop's (named for the level, "Join group"), a phone's sheet. */
function requirements(user: User, name: string) {
    return user.page.getByRole("dialog", {
        name: user.tree === "desktop" ? "Join group" : `Join ${name}`,
    });
}

/** The dialog's action: pay (and join), or join when nothing's paid. */
function joinAction(user: User, name: string) {
    return requirements(user, name).getByRole("button", {
        name: /^(Pay .*and join|Join group|Join community)$/,
    });
}

/** Opens the access gates in the open group's settings. */
async function openGates(owner: User) {
    await openGroupDetails(owner);
    await owner.page.getByRole("button", { name: /^Access gates/ }).click();
}

/** Adds a payment of `amount` in the token with this symbol to the open access gates. */
async function addPayment({ page, tree }: User, symbol: string, amount: string) {
    if (tree === "mobile") {
        await page.getByRole("button", { name: /^Payment/ }).click();
        await page.getByRole("button", { name: "Add a token" }).click();
        await page.getByPlaceholder("Search tokens").fill(symbol);
        await page.getByRole("button", { name: new RegExp(`^${symbol} `) }).click();
        await page.getByRole("textbox", { name: "Price" }).fill(amount);
        await page.getByRole("button", { name: "Add token", exact: true }).click();
        await page.getByRole("button", { name: "Back" }).last().click();
    } else {
        await page.getByRole("button", { name: "Add requirement" }).click();
        await page
            .getByRole("button", { name: /^Payment/ })
            .last()
            .click();
        await page.getByRole("button", { name: "More tokens" }).click();
        await page.getByPlaceholder("Search by symbol or name").fill(symbol);
        await page
            .getByRole("button", { name: new RegExp(`^${symbol} `) })
            .last()
            .click();
        await page.getByPlaceholder("Amount").fill(amount);
        await page.getByRole("button", { name: "Done", exact: true }).click();
    }
}

async function saveGates({ page, tree }: User) {
    await page.getByRole("button", { name: "Save changes" }).click();
    // there until it's saved: a reload any sooner could stop it on its way
    await expect(
        page.getByRole("button", {
            name: tree === "mobile" ? /^(Save changes|Saving)/ : "Discard changes",
        }),
    ).toHaveCount(0);
}

test("a Diamond-gated group lets a Diamond member in and holds others back", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { a, b } = pair; // a is a Diamond member, b isn't
    const name = unique("diamonds only");
    const groupId = await createPublicGroup(owner, name, diamondGate);

    await openGroup(a, groupId);
    await expect(joinButton(a, name)).toHaveText("Join group");
    await joinButton(a, name).click();
    await expect(composer(a)).toBeVisible();

    await openGroup(b, groupId);
    await expect(joinButton(b, name)).toHaveText("Review and join");
    await joinButton(b, name).click();
    await expect(requirements(b, name).getByRole("button", { name: "Get Diamond" })).toBeVisible();
    const action = joinAction(b, name);
    if (b.tree === "desktop") await expect(action).toHaveAttribute("aria-disabled", "true");
    else await expect(action).toBeDisabled();
});

// #11226 invariant 1: no plan the gate would still refuse can be bought from it. Nothing is paid
// here: the plans are listed before any payment
test(
    "Diamond bought from a lifetime Diamond gate offers the lifetime plan only",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair; // not a Diamond member
        const name = unique("lifetime only");
        const groupId = await createPublicGroup(owner, name, lifetimeDiamondGate);

        await openGroup(b, groupId);
        await joinButton(b, name).click();
        await requirements(b, name).getByRole("button", { name: "Get Lifetime Diamond" }).click();

        await b.page.getByRole("button", { name: "Upgrade to Diamond" }).click();
        // the plans show once the prices are in, all of them at once
        // (the owner's badge is a button too, "Lifetime Diamond member")
        await expect(
            b.page.getByRole("button", { name: /^Lifetime(?! Diamond member)/ }),
        ).toBeVisible();
        await expect(
            b.page.getByRole("button", { name: /^(One month|Three months|One year)/ }),
        ).toHaveCount(0);
    },
);

// #11264 invariant 1. Nothing is paid here either
test(
    "Diamond bought from the plain Diamond row of an any-of gate with a lifetime row offers every plan",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair; // not a Diamond member
        const name = unique("either diamond");
        const gate = anyOf(lifetimeDiamondGate, diamondGate);
        const groupId = await createPublicGroup(owner, name, gate);

        await openGroup(b, groupId);
        await joinButton(b, name).click();
        await requirements(b, name)
            .getByRole("radio", { name: /^Diamond member/ })
            .click();
        await requirements(b, name).getByRole("button", { name: "Get Diamond" }).click();

        await b.page.getByRole("button", { name: "Upgrade to Diamond" }).click();
        // (the owner's badge is a button too, "Lifetime Diamond member")
        for (const plan of [
            /^One month/,
            /^Three months/,
            /^One year/,
            /^Lifetime(?! Diamond member)/,
        ]) {
            await expect(b.page.getByRole("button", { name: plan })).toBeVisible();
        }
    },
);

// #11264 invariant 3. Nothing is paid here either
test(
    "Diamond bought for a community offers every plan, with a note, when its channel takes lifetime Diamond or a payment",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = pair.b; // not a Diamond member
        const name = unique("later lifetime");
        const communityId = await createCommunity(owner, name, { gate: diamondGate });
        const channelId = await createChannel(owner, communityId, "either", {
            gateConfig: { gate: anyOf(lifetimeDiamondGate, paymentGate(1)), expiry: undefined },
        });
        const bar = page.getByRole("region", { name: new RegExp(`^Previewing ${name}`) });

        // the community's preview first, then the channel's, as someone reaches it
        await page.goto(`/community/${communityId}`);
        await expect(bar).toBeVisible();
        await page.goto(`/community/${communityId}/channel/${channelId}`);
        await bar.getByRole("button", { name: "Review and join", exact: true }).click();
        await page
            .getByRole("dialog", { name: "Join community" })
            .getByRole("button", { name: "Get Diamond" })
            .click();

        await page.getByRole("button", { name: "Upgrade to Diamond" }).click();
        await expect(page.getByText("The channel also accepts lifetime Diamond.")).toBeVisible();
        // (the owner's badge is a button too, "Lifetime Diamond member")
        for (const plan of [/^One month/, /^Lifetime(?! Diamond member)/]) {
            await expect(page.getByRole("button", { name: plan })).toBeVisible();
        }
    },
);

test("a payment gate charges the joiner its price and pays the owner 98%", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    await fundIcp(b, 2);
    const name = unique("pay to join");
    const groupId = await createPublicGroup(owner, name, paymentGate(1));
    const [joinerBefore, ownerBefore] = await Promise.all([icpBalance(b), icpBalance(owner)]);

    await openGroup(b, groupId);
    await joinButton(b, name).click();
    await joinAction(b, name).click();
    await expect(composer(b)).toBeVisible();

    // the joiner pays exactly the price; the owner's 98% is paid out a few seconds later
    await expect.poll(() => icpBalance(b)).toBe(joinerBefore - 100_000_000n);
    await expect.poll(() => icpBalance(owner), { timeout: 60_000 }).toBe(ownerBefore + 98_000_000n);
});

// #11227, #11205 invariant 1
test("a payment that recurs says how often before it's paid, on a gate that takes any one requirement", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person, not a Diamond member, so the payment is their way in
    const joiner = await users.signedIn("payer");
    await fundIcp(joiner, 2);
    const name = unique("pay monthly");
    const gate = anyOf(paymentGate(1), diamondGate);
    const groupId = await createPublicGroup(owner, name, gate, false, 30);

    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    // nothing is paid yet: the notice is there with the charge, above "Pay and join"
    await expect(
        requirements(joiner, name).getByText(
            "Recurring payment: you pay again every 30 days to stay a member.",
        ),
    ).toBeVisible();
    // by its name, not its text: a phone's button has an icon, and a space before its label
    await expect(joinAction(joiner, name)).toHaveAccessibleName(/^Pay .*and join$/);
    // #11205 invariant 2: a phone's sheet gives the gate's own period too (desktop's lead is #11265's)
    if (joiner.tree === "mobile") {
        await expect(
            requirements(joiner, name).getByText("Members are re-checked every 30 days."),
        ).toBeVisible();
    }
});

// #11265 invariants 1 and 2: the lead says so for any period, and one day reads "every day", not
// "every 1 days". Desktop's lead: v3 mobile's sheet says it after its intro (the test above)
test(
    "a gate that is checked again every day says so in the join dialog",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair; // not a Diamond member, so the requirements open
        const name = unique("checked daily");
        const groupId = await createPublicGroup(owner, name, diamondGate, false, 1);

        await openGroup(b, groupId);
        await joinButton(b, name).click();
        await expect(
            requirements(b, name).getByText(
                "Meet every requirement to join. Members are re-checked every day.",
            ),
        ).toBeVisible();
    },
);

test("a token balance gate refuses someone short of it, and admits them once they hold it", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person, holding nothing yet
    const joiner = await users.signedIn("joiner");
    const name = unique("holders only");
    const groupId = await createPublicGroup(owner, name, balanceGate(2));

    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    // the backend refuses it, and the requirements come back with that row marked (#10815)
    await expect(
        requirements(joiner, name).getByText("Not met when you tried to join"),
    ).toBeVisible();
    await escapeSheet(joiner);

    await fundIcp(joiner, 3);
    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
});

// #11038: v3 mobile's sheet offers the wallet's Receive; desktop's dialog has the address in it
test("a payment the wallet can't cover, or that leaves a balance gate short, holds the join until topped up", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person, holding nothing yet
    const joiner = await users.signedIn("short");
    const { page } = joiner;
    const mobile = joiner.tree === "mobile";
    const name = unique("pay and hold");
    const groupId = await createPublicGroup(owner, name, allOf(paymentGate(1), balanceGate(2)));
    const action = joinAction(joiner, name);
    const held = async () => {
        if (mobile) await expect(action).toBeDisabled();
        else await expect(action).toHaveAttribute("aria-disabled", "true");
    };
    const topUp = mobile
        ? requirements(joiner, name).getByRole("button", { name: "Receive ICP" })
        : requirements(joiner, name).getByRole("button", { name: "Copy wallet address" });

    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await held();
    await expect(topUp).toHaveCount(2);
    if (mobile) {
        await topUp.first().click();
        await expect(page.getByRole("button", { name: /^ICP Internet Computer/ })).toBeVisible();
        await page.getByRole("button", { name: "Back" }).last().click();
        // back on what's being joined
        await expect(joinButton(joiner, name)).toBeVisible();
    }

    // enough for either, not for both
    await fundIcp(joiner, 2.5);
    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await held();
    await expect(topUp).toHaveCount(1);

    await fundIcp(joiner, 1);
    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await action.click();
    await expect(composer(joiner)).toBeVisible();
});

// #11117: Join there joins the community alone, which doesn't bring the locked channel with it
test("joining a private community from its locked channel shows that channel's messages", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b, idB } = pair;
    const name = unique("locked inside");
    const communityId = await createCommunity(owner, name, { public: false, invitees: [idB] });
    await createChannel(owner, communityId, "vault", {
        gateConfig: { gate: lockedGate, expiry: undefined },
        messagesVisibleToNonMembers: true,
    });
    const openVault = async (user: User) => {
        await user.page.goto(`/community/${communityId}`);
        await user.page
            .getByRole("button", { name: /^#?\s*vault\b/ })
            .first()
            .click();
    };
    const text = unique("members only");
    await openVault(owner);
    await sendText(owner, text);
    await expectMessage(owner, text);

    await openVault(b);
    await expect(b.page.getByText("Private community", { exact: true })).toBeVisible();
    // the channel's own: on a phone the community's preview, under it, has one too
    await b.page.getByRole("button", { name: "Join community", exact: true }).last().click();
    await expectMessage(b, text);
});

// #11126: joining a channel of a community the joiner isn't in joins the community first; when the
// channel's own gate then refuses them, they're in the community all the same, and told why the
// channel refused them
test("a channel whose gate refuses someone joining its community from it leaves them in the community", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person, holding nothing yet
    const joiner = await users.signedIn("joiner");
    const { page } = joiner;
    const name = unique("open door");
    const channel = `held-${Date.now().toString(36)}`;
    const communityId = await createCommunity(owner, name);
    const channelId = await createChannel(owner, communityId, channel, {
        gateConfig: { gate: balanceGate(2), expiry: undefined },
    });
    // the community's preview, at its page: desktop opens a channel there, under the community's
    // preview bar; a phone's page has the community's Join
    const communityBar = page.getByRole("region", { name: new RegExp(`^Previewing ${name}`) });
    const previewed =
        joiner.tree === "desktop"
            ? communityBar
            : page.getByRole("button", { name: "Join community", exact: true });

    await page.goto(`/community/${communityId}`);
    await expect(previewed.first()).toBeVisible();

    await page.goto(`/community/${communityId}/channel/${channelId}`);
    const bar = joiner.tree === "desktop" ? communityBar : page;
    await bar.getByRole("button", { name: "Review and join", exact: true }).click();
    // the channel's refusal, its requirement marked
    const refused = page.getByRole("dialog", {
        name: joiner.tree === "desktop" ? "Join channel" : `Join ${channel}`,
    });
    await expect(refused.getByText("Not met when you tried to join")).toBeVisible();
    await escapeSheet(joiner);

    // in the community, from the backend's say too: it isn't previewed any more
    await page.goto(`/community/${communityId}`);
    await expect(page.getByRole("button", { name: /^#?\s*general\b/ }).first()).toBeVisible();
    await expect(previewed).toHaveCount(0);
});

test("a payment set in the group's settings is the one a joiner is charged", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    await fundIcp(b, 1);
    const name = unique("priced");
    const groupId = await createPublicGroup(owner, name);
    await openGroup(owner, groupId);
    await openGates(owner);
    await addPayment(owner, "ICP", "0.25");
    await saveGates(owner);
    const before = await icpBalance(b);

    await openGroup(b, groupId);
    await joinButton(b, name).click();
    await joinAction(b, name).click();
    await expect(composer(b)).toBeVisible();
    await expect.poll(() => icpBalance(b)).toBe(before - 25_000_000n);
});

test("a gate set to take any one of two payments charges only the one picked", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person, so both balances are just what's sent here
    const joiner = await users.signedIn("chooser");
    await fundIcp(joiner, 1);
    await fundChat(joiner, 10);
    const name = unique("either token");
    const groupId = await createPublicGroup(owner, name);
    await openGroup(owner, groupId);
    await openGates(owner);
    await addPayment(owner, "ICP", "0.25");
    await addPayment(owner, "CHAT", "3");
    if (owner.tree === "mobile") {
        await owner.page.getByRole("button", { name: /^Members must meet/ }).click();
        await owner.page.getByRole("menuitemradio", { name: "Any one gate" }).click();
    } else {
        await owner.page.getByRole("tab", { name: "Any one gate" }).click();
    }
    await saveGates(owner);

    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    // the second, as the first may be picked to begin with
    await requirements(joiner, name).getByRole("radio", { name: /CHAT/ }).click();
    await joinAction(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
    await expect.poll(() => chatBalance(joiner)).toBe(700_000_000n);
    expect(await icpBalance(joiner)).toBe(100_000_000n);
});

test("a locked group lets in who its owner invites, and no one else", async ({ users, pair }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { a, b, idB } = pair;
    const name = unique("locked");
    const groupId = await createPublicGroup(owner, name, lockedGate, false, undefined, [idB]);

    await openGroup(a, groupId);
    const locked = a.page.getByRole("button", { name: "Locked", exact: true });
    await expect(locked).toBeVisible();
    if (a.tree === "desktop") await expect(locked).toHaveAttribute("aria-disabled", "true");
    else await expect(locked).toBeDisabled();
    await expect(composer(a)).toHaveCount(0);
    // and the backend refuses a join the button wouldn't send
    const refused = await a.page.evaluate((groupId) => {
        const { client } = window.__ocTest!;
        return client.joinGroup(client.lookupChatSummary({ kind: "group_chat", groupId })!);
    }, groupId);
    expect(refused).toMatchObject({ kind: "gate_check_failed", reason: "locked" });

    await openGroup(b, groupId);
    await joinButton(b, name).click();
    await expect(composer(b)).toBeVisible();
});

test("a channel with a payment of its own in a community with one asks for both", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const joiner = await users.signedIn("payer");
    const { page } = joiner;
    await fundIcp(joiner, 1);
    const name = unique("two doors");
    const channel = `inner-${Date.now().toString(36)}`;
    const communityId = await createCommunity(owner, name, { gate: paymentGate(0.2) });
    const channelId = await createChannel(owner, communityId, channel, {
        gateConfig: { gate: paymentGate(0.3), expiry: undefined },
    });
    // the community's preview first, then the channel's, as someone reaches it
    const communityBar = page.getByRole("region", { name: new RegExp(`^Previewing ${name}`) });
    await page.goto(`/community/${communityId}`);
    await expect(
        joiner.tree === "desktop"
            ? communityBar
            : page.getByRole("button", { name: "Review and join", exact: true }),
    ).toBeVisible();
    await page.goto(`/community/${communityId}/channel/${channelId}`);
    const bar = joiner.tree === "desktop" ? communityBar : page;
    // the channel's own: on a phone the community's preview, under it, has one too
    await bar.getByRole("button", { name: "Review and join", exact: true }).last().click();

    for (const [level, price] of [
        [joiner.tree === "desktop" ? "Join community" : `Join ${name}`, /0\.20? ICP/],
        [joiner.tree === "desktop" ? "Join channel" : `Join ${channel}`, /0\.30? ICP/],
    ] as const) {
        const asked = page.getByRole("dialog", { name: level });
        await expect(asked.getByText(price).first()).toBeVisible();
        await asked.getByRole("button", { name: /^(Pay|Next|Continue)/ }).click();
    }
    await expect(composer(joiner)).toBeVisible();
    // desktop approves each level's payment on its own; a phone both at once, which saves a fee
    await expect
        .poll(() => icpBalance(joiner))
        .toBe(joiner.tree === "desktop" ? 50_000_000n : 50_010_000n);
});

test("a member whose paid membership runs out is kept out, and pays again to come back", async ({
    users,
}) => {
    test.slow(); // 40 seconds of it is the membership running out
    const owner = await users.signedIn("owner", { diamond: true });
    const joiner = await users.signedIn("lapser");
    await fundIcp(joiner, 1);
    const name = unique("runs out");
    // 10 seconds: a replica in test mode checks them again 30 after that
    const groupId = await createPublicGroup(owner, name, paymentGate(0.2), false, 10 / 86_400);
    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await joinAction(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
    await expect.poll(() => icpBalance(joiner)).toBe(80_000_000n);

    const rejoin = joiner.page.getByRole("button", { name: "Re-join group", exact: true });
    await expect(async () => {
        await openGroup(joiner, groupId);
        await expect(rejoin).toBeVisible({ timeout: 30_000 });
    }).toPass({ timeout: 120_000 });
    await expect(composer(joiner)).toHaveCount(0);
    expect(await icpBalance(joiner)).toBe(80_000_000n);

    await rejoin.click();
    await joinAction(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
    await expect.poll(() => icpBalance(joiner)).toBe(60_000_000n);
});
