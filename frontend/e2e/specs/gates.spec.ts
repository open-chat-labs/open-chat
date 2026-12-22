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
import { createPublicGroup } from "../fixtures/groups";
import { composer, expectMessage, sendText } from "../fixtures/messages";
import { fundIcp, icpBalance } from "../fixtures/money";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";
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
    await joiner.page.keyboard.press("Escape");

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
    await page.keyboard.press("Escape");

    // in the community, from the backend's say too: it isn't previewed any more
    await page.goto(`/community/${communityId}`);
    await expect(page.getByRole("button", { name: /^#?\s*general\b/ }).first()).toBeVisible();
    await expect(previewed).toHaveCount(0);
});
