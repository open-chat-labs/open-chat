import type { Locator, Page } from "@playwright/test";
import { createChannel, createCommunity, setChannelGate } from "../fixtures/communities";
import {
    allOf,
    anyOf,
    balanceGate,
    chatPaymentGate,
    chitGate,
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

/** Adds a gate on `amount` of a token, paid or held, to the open access gates. */
async function addTokenGate(
    { page, tree }: User,
    gate: "payment" | "balance",
    symbol: string,
    amount: string,
) {
    const pay = gate === "payment";
    if (tree === "mobile") {
        await page.getByRole("button", { name: pay ? /^Payment/ : /^Token balance/ }).click();
        await page.getByRole("button", { name: "Add a token" }).click();
        await page.getByPlaceholder("Search tokens").fill(symbol);
        await page.getByRole("button", { name: new RegExp(`^${symbol} `) }).click();
        await page
            .getByRole("textbox", { name: pay ? "Price" : "Minimum balance", exact: true })
            .fill(amount);
        await page.getByRole("button", { name: "Add token", exact: true }).click();
        await page.getByRole("button", { name: "Back" }).last().click();
    } else {
        await addRequirement(page, pay ? "Payment" : "Minimum token balance");
        await page.getByRole("button", { name: "More tokens" }).click();
        await page.getByPlaceholder("Search by symbol or name").fill(symbol);
        await page
            .getByRole("button", { name: new RegExp(`^${symbol} `) })
            .last()
            .click();
        await page.getByPlaceholder(pay ? "Amount" : "Minimum balance").fill(amount);
        await page.getByRole("button", { name: "Done", exact: true }).click();
    }
}

const addPayment = (user: User, symbol: string, amount: string) =>
    addTokenGate(user, "payment", symbol, amount);

/** Picks a kind of requirement to add, in desktop's open access gates. */
async function addRequirement(page: Page, kind: string) {
    await page.getByRole("button", { name: "Add requirement" }).click();
    await page
        .getByRole("button", { name: new RegExp(`^${kind}`) })
        .last()
        .click();
}

/** Adds a gate with nothing to fill in to the open access gates, by its name in them. */
async function addSimpleGate({ page, tree }: User, name: string) {
    if (tree === "mobile") await page.getByRole("switch", { name, exact: true }).click();
    else await addRequirement(page, name);
}

/** Opens Gates in v3 desktop's create dialog, whose tabs past the first two More options shows. */
async function openGatesTab(dialog: Locator) {
    await dialog.getByRole("button", { name: "More options" }).click();
    await dialog.getByRole("tab", { name: "Gates" }).click();
}

/** What the backend says a group's gates are, asked by `user`, who isn't in it. */
async function gateConfigOf(user: User, groupId: string) {
    await openGroup(user, groupId);
    return shownGate(user, { kind: "group_chat", groupId });
}

type ChatId = Parameters<NonNullable<Window["__ocTest"]>["client"]["lookupChatSummary"]>[0];

/** The gates of the chat `user` has just opened, as the backend sent them. */
async function shownGate(user: User, id: ChatId) {
    // its preview is loaded once the page is
    const config = await user.page.waitForFunction(
        (id) => window.__ocTest?.client.lookupChatSummary(id)?.gateConfig,
        id,
    );
    return config.evaluate((c) => c);
}

/** Opens the form for a new group on its access gates, given a name and made public if asked. */
async function newGroupGates({ page, tree }: User, name?: string) {
    await page.goto("/");
    if (tree === "desktop") {
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Create new group" }).click();
    } else {
        await page.getByRole("button", { name: "Chats options" }).click();
        await page.getByRole("menuitem", { name: "New group" }).click();
        await page.getByRole("button", { name: /^(Next|Skip)/ }).click();
    }
    if (name !== undefined) {
        await page.getByPlaceholder("Group name").fill(name);
        await page.getByRole("switch", { name: "Public group" }).click();
    }
    if (tree === "desktop") {
        const dialog = page.getByRole("dialog");
        // a public group's show already
        if (name === undefined) await openGatesTab(dialog);
        else await dialog.getByRole("tab", { name: "Gates" }).click();
    } else {
        await page.getByRole("button", { name: /^Access gates/ }).click();
    }
}

/** Makes a public community in the app, with Locked set on its access gates, and returns its id. */
async function makeLockedCommunity(owner: User, name: string): Promise<string> {
    const { page, tree } = owner;
    // v3 desktop's dialog is over whatever's open; Explore has a phone's Create
    await page.goto(tree === "desktop" ? "/" : "/communities");
    if (tree === "desktop") {
        await page.getByRole("button", { name: "Create a community" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByPlaceholder("Community name").fill(name);
        await dialog.getByRole("switch", { name: "Public community" }).check();
        // a public one's show already
        await dialog.getByRole("tab", { name: "Gates" }).click();
        await addSimpleGate(owner, "Locked");
        await dialog.getByRole("button", { name: "Create community", exact: true }).click();
    } else {
        await page.getByRole("button", { name: "Create community", exact: true }).click();
        await page.getByPlaceholder("Community name").fill(name);
        const next = page.getByRole("button", { name: "Next" });
        await next.click();
        await next.click();
        await page.getByRole("switch", { name: "Public community" }).check();
        await page.getByRole("button", { name: /^Access gates/ }).click();
        await addSimpleGate(owner, "Locked");
        await page.getByRole("button", { name: "Done", exact: true }).click();
        await next.click();
        // the wizard's, over Explore's
        await page.getByRole("button", { name: "Create community", exact: true }).last().click();
    }
    // it opens once its canister is installed, which a busy replica takes its time over
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 90_000 });
    await expect(page).toHaveURL(/\/community\/[^/?]+/, { timeout: 90_000 });
    return /\/community\/([^/?]+)/.exec(page.url())![1];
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
    // desktop says what's held, and how the price splits (a phone says it in percentages)
    if (b.tree === "desktop") {
        const asked = requirements(b, name);
        await expect(asked.getByText(/^You have [\d.,]+ ICP$/)).toBeVisible();
        await expect(asked.getByText(/^0\.98 ICP$/)).toBeVisible();
        await expect(asked.getByText(/^0\.02 ICP$/)).toBeVisible();
    }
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
    if (mobile) {
        await openGroup(joiner, groupId);
        await joinButton(joiner, name).click();
    } else {
        // desktop's requirements fetch the balance again where they are
        await requirements(joiner, name)
            .getByRole("button", { name: "Check again" })
            .first()
            .click();
    }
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

test("the gates set in a group's settings are the ones the backend holds, and joiners are shown", async ({
    pair,
}) => {
    const { a, b } = pair; // a is a Diamond member, b isn't
    const { page } = a;
    const name = unique("many gates");
    const groupId = await createPublicGroup(a, name);
    await openGroup(a, groupId);
    await openGates(a);
    const mobile = a.tree === "mobile";
    await addSimpleGate(a, "Diamond membership");
    await addSimpleGate(a, mobile ? "Lifetime Diamond membership" : "Lifetime diamond membership");
    await addTokenGate(a, "balance", "ICP", "1.5");
    // more than anyone in the pool has: what b meets already isn't counted below
    const chit = 900_000;
    if (mobile) {
        await page.getByRole("button", { name: /^Minimum CHIT Earned/ }).click();
        await page.getByRole("textbox", { name: "Minimum CHIT earned" }).fill(String(chit));
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await page.getByRole("button", { name: /^Re-check members/ }).click();
        await page.getByRole("menuitemradio", { name: "Weekly" }).click();
    } else {
        await addRequirement(page, "Minimum CHIT earned");
        await page.getByPlaceholder("Minimum CHIT earned").fill(String(chit));
        await page.getByRole("button", { name: "Done", exact: true }).click();
        await page.getByRole("button", { name: /^Re-check members periodically/ }).click();
        await page.getByRole("radio", { name: "1 week" }).click();
    }
    await saveGates(a);

    const config = await gateConfigOf(b, groupId);
    expect(config?.expiry).toBe(7n * 86_400_000n);
    expect(config?.gate).toMatchObject({ kind: "composite_gate", operator: "and" });
    expect(config?.gate.gates).toHaveLength(4);
    for (const gate of [diamondGate, lifetimeDiamondGate, balanceGate(1.5), chitGate(chit)]) {
        expect(config?.gate.gates).toContainEqual(gate);
    }

    // b, who isn't in it, sees that it's gated, and by what in its details
    await expect(joinButton(b, name)).toHaveText("Review and join");
    if (!mobile) await expect(b.page.getByText(/^Joining has 4 requirements/)).toBeVisible();
    if (mobile) {
        await openGroupDetails(b);
    } else {
        // the panel beside the chat's Details: its menu is for members
        await b.page
            .getByRole("complementary")
            .getByRole("button", { name: "Details", exact: true })
            .click();
        await b.page.getByRole("button", { name: /^Access gates/ }).click();
    }
    await expect(
        b.page.getByText(mobile ? /re-checked every week/ : "Every 1 week").first(),
    ).toBeVisible();
    for (const diamond of mobile
        ? [/^\s*Diamond membership\s*$/i, /^\s*Lifetime Diamond membership\s*$/i]
        : [/an active diamond membership/, /a lifetime diamond membership/]) {
        await expect(b.page.getByText(diamond).first()).toBeVisible();
    }
    // by its name, not its ledger's id (#11490)
    await expect(b.page.getByText(/1\.50? ICP/).first()).toBeVisible();
    await expect(
        b.page.getByText(mobile ? /^\s*900,?000\s*$/ : /900,?000 CHIT/).first(),
    ).toBeVisible();
});

test("a group, a channel and a community made locked, and a community locked later, can't be joined", async ({
    pair,
    users,
}) => {
    test.slow(); // two communities, each a canister to install
    const { b } = pair;
    // their own person: a phone's Explore offers Create only to someone in no community yet
    const a = await users.signedIn("owner", { diamond: true });
    const { page } = a;
    const mobile = a.tree === "mobile";
    const locked = b.page.getByRole("button", { name: "Locked", exact: true });

    await newGroupGates(a, unique("made locked"));
    if (mobile) {
        await expect(
            page.getByText(/People you invite don't have to meet the gates\./),
        ).toBeVisible();
    }
    await addSimpleGate(a, "Locked");
    if (mobile) await page.getByRole("button", { name: "Done", exact: true }).click();
    // v3 desktop has a chat open already, under the dialog
    const under = page.url();
    await page.getByRole("button", { name: "Create group", exact: true }).click();
    await expect(page).not.toHaveURL(under);
    await expect(page).toHaveURL(/\/group\/[^/?]+/);
    const groupId = /\/group\/([^/?]+)/.exec(page.url())![1];
    expect((await gateConfigOf(b, groupId))?.gate).toEqual(lockedGate);
    await expect(locked).toBeVisible();

    const madeLocked = await makeLockedCommunity(a, unique("made locked"));
    await b.page.goto(`/community/${madeLocked}`);
    await expect(locked).toBeVisible();
    const made = await b.page.evaluate(
        (communityId) =>
            window.__ocTest!.client.getCommunitySummary({ kind: "community", communityId }),
        madeLocked,
    );
    expect(made?.gateConfig?.gate).toEqual(lockedGate);

    const communityId = await createCommunity(a, unique("locked later"));
    await page.goto(`/community/${communityId}`);
    if (mobile) {
        await page.getByRole("button", { name: "Community details" }).click();
        await page.getByRole("button", { name: /^Channels/ }).click();
        await page.getByRole("button", { name: "Add channel" }).click();
        await page.getByPlaceholder("Channel name").fill(unique("made-locked"));
        // the community's own is on the page under this one
        await page
            .getByRole("button", { name: /^Access gates/ })
            .last()
            .click();
    } else {
        await expect(page).toHaveURL(/\/channel\/\d+/);
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "New channel" }).click();
        await page.getByPlaceholder("channel-name").fill(unique("made-locked"));
        await openGatesTab(page.getByRole("dialog"));
    }
    const general = page.url();
    await addSimpleGate(a, "Locked");
    if (mobile) await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.getByRole("button", { name: "Create channel", exact: true }).click();
    await expect(page).toHaveURL(/\/channel\/\d+/);
    await expect(page).not.toHaveURL(general);
    const channelId = Number(/\/channel\/(\d+)/.exec(page.url())![1]);
    // it's private, so it's a who reads it back
    await page.goto(`/community/${communityId}/channel/${channelId}`);
    expect((await shownGate(a, { kind: "channel", communityId, channelId }))?.gate).toEqual(
        lockedGate,
    );

    await page.goto(`/community/${communityId}`);
    if (mobile) {
        await page.getByRole("button", { name: "Community details" }).click();
    } else {
        await expect(page).toHaveURL(/\/channel\/\d+/);
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Edit community" }).click();
    }
    await page.getByRole("button", { name: /^Access gates/ }).click();
    await addSimpleGate(a, "Locked");
    await saveGates(a);
    await b.page.goto(`/community/${communityId}`);
    await expect(locked).toBeVisible();
});

test("someone without Diamond can't gate a group they're making, and is offered Diamond", async ({
    pair,
}) => {
    const { page, tree } = pair.b; // not a Diamond member
    await newGroupGates(pair.b);
    await expect(page.getByText("Access gates are a Diamond feature.")).toBeVisible();
    await expect(
        page.getByRole("button", { name: tree === "mobile" ? "Get Diamond" : "Upgrade" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Add requirement" })).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Locked" })).toHaveCount(0);
});

test("a CHIT gate holds back someone who has earned too little, and lets them in once they have", async ({
    users,
    pair,
}) => {
    // their own person, who has earned none
    const joiner = await users.signedIn("earner");
    const name = unique("earners");
    const groupId = await createPublicGroup(pair.a, name, chitGate(100));

    await openGroup(joiner, groupId);
    await expect(joinButton(joiner, name)).toBeVisible();
    const refused = await joiner.page.evaluate((groupId) => {
        const { client } = window.__ocTest!;
        return client.joinGroup(client.lookupChatSummary({ kind: "group_chat", groupId })!);
    }, groupId);
    expect(refused).toMatchObject({ kind: "gate_check_failed", reason: "chit_earned_too_low" });
    await joinButton(joiner, name).click();
    await expect(requirements(joiner, name).getByText(/Minimum CHIT earned/)).toBeVisible();
    await expect(composer(joiner)).toHaveCount(0);

    const claimed = await joiner.page.evaluate(() => window.__ocTest!.client.claimDailyChit());
    expect(claimed.kind).toBe("success");
    await openGroup(joiner, groupId);
    await joinButton(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
});

// No tree can set a gate on being referred, so this is what such a gate asks for: the join says whose
// link was followed, and the backend has them in the community
test("someone who joins a community by a member's link is that member's referral", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const name = unique("by referral");
    const communityId = await createCommunity(a, name);
    await b.page.goto(`/community/${communityId}?ref=${idA}`);
    const join = (
        b.tree === "desktop"
            ? b.page.getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            : b.page
    ).getByRole("button", { name: "Join community", exact: true });
    await join.click();
    await expect(join).toHaveCount(0);

    // nothing shows a's referrals: they're read as the app's worker brings them
    const page = await a.context.newPage();
    await page.addInitScript(() => {
        window.Worker = class extends Worker {
            constructor(url: string | URL, options?: WorkerOptions) {
                super(url, options);
                this.addEventListener("message", ({ data }) => {
                    if (data?.requestKind !== "getCommunityDetails") return;
                    const referrals = data.response?.referrals;
                    if (referrals !== undefined) window.__e2eReferrals = [...referrals];
                });
            }
        };
    });
    await page.goto(`/community/${communityId}`);
    await expect.poll(() => page.evaluate(() => window.__e2eReferrals)).toEqual([idB]);
    await page.close();
});

test(
    "Diamond bought from a gated join costs its price, and lets the buyer join",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        // their own person: a purchase can't be undone
        const buyer = await users.signedIn("buyer");
        const { page } = buyer;
        await fundIcp(buyer, 100);
        const name = unique("buy in");
        const groupId = await createPublicGroup(pair.a, name, diamondGate);
        const price = await page.evaluate(
            async () =>
                (await window.__ocTest!.client.diamondMembershipFees()).find(
                    (f) => f.token === "ICP",
                )!.oneMonth,
        );

        await openGroup(buyer, groupId);
        await joinButton(buyer, name).click();
        await requirements(buyer, name).getByRole("button", { name: "Get Diamond" }).click();
        await page.getByRole("button", { name: "Upgrade to Diamond" }).click();
        await page.getByRole("button", { name: /^One month Until/ }).click();
        await page.getByRole("button", { name: /^Confirm 1 month membership/ }).click();
        await expect(page.getByText(/^Diamond until/).first()).toBeVisible();
        // the approval has a fee of its own
        await expect.poll(() => icpBalance(buyer)).toBe(10_000_000_000n - price - 10_000n);

        await page.getByRole("button", { name: "Back" }).last().click();
        await joinAction(buyer, name).click();
        await expect(composer(buyer)).toBeVisible();
    },
);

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

/**
 * Opens a new community that takes any one of 0.2 ICP or 2 CHAT, at its channel, which takes any one
 * of 3 CHAT or 0.3 ICP, as `joiner`, who's in neither. Each level's second is the one to pick, as the
 * first may be picked to begin with; `pay` picks a level's token and presses "Pay and join".
 */
async function openTwoAnyOfLevels(owner: User, joiner: User) {
    const { page } = joiner;
    const community = unique("either twice");
    const channel = `inner-${Date.now().toString(36)}`;
    const communityId = await createCommunity(owner, community, {
        gate: anyOf(paymentGate(0.2), chatPaymentGate(2)),
    });
    const gateConfig = {
        gate: anyOf(chatPaymentGate(3), paymentGate(0.3)),
        expiry: undefined,
    };
    const channelId = await createChannel(owner, communityId, channel, { gateConfig });
    const id = { kind: "channel" as const, communityId, channelId };
    const url = `/community/${communityId}/channel/${channelId}`;
    const preview = page.getByRole("region", { name: new RegExp(`^Previewing ${community}`) });
    const asked = (level: "community" | "channel") =>
        page.getByRole("dialog", { name: `Join ${level}` });
    const pay = async (level: "community" | "channel", symbol: string) => {
        await asked(level)
            .getByRole("radio", { name: new RegExp(symbol) })
            .click();
        await asked(level).getByRole("button", { name: "Pay and join" }).click();
    };

    // the community's preview first, then the channel's, as someone reaches it
    await page.goto(`/community/${communityId}`);
    await expect(preview).toBeVisible();
    await page.goto(url);
    await preview.getByRole("button", { name: "Review and join", exact: true }).click();
    return { id, url, community, channel, gateConfig, preview, asked, pay };
}

/** What `user` has spent of each token since `before`, in e8s. */
async function spentSince(user: User, before: { icp: bigint; chat: bigint }) {
    const now = await balances(user);
    return { icp: before.icp - now.icp, chat: before.chat - now.chat };
}

async function balances(user: User) {
    return { icp: await icpBalance(user), chat: await chatBalance(user) };
}

// #11454 invariants 1 and 2
test(
    "joining a community and its channel together charges the payment picked at each",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair;
        await fundIcp(b, 1);
        await fundChat(b, 10);
        const before = await balances(b);

        const { url, preview, pay } = await openTwoAnyOfLevels(owner, b);
        await pay("community", "CHAT");
        await pay("channel", "ICP");
        await expect(composer(b)).toBeVisible();

        // exactly what was picked, the ledgers' fees within it
        await expect
            .poll(() => spentSince(b, before))
            .toEqual({ icp: 30_000_000n, chat: 200_000_000n });
        // in both, from the backend's say too
        await b.page.goto(url);
        await expect(composer(b)).toBeVisible();
        await expect(preview).toHaveCount(0);
        expect(await spentSince(b, before)).toEqual({ icp: 30_000_000n, chat: 200_000_000n });
    },
);

// #11454 invariants 3 and 4
test(
    "a channel that refuses someone who has just paid for its community leaves them in it, and trying again pays only for the channel",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair;
        await fundIcp(b, 1);
        await fundChat(b, 10);
        const before = await balances(b);

        const { id, url, community, channel, gateConfig, preview, asked, pay } =
            await openTwoAnyOfLevels(owner, b);
        await pay("community", "CHAT");
        await expect(asked("channel")).toBeVisible();
        await setChannelGate(owner, id, { gate: lockedGate, expiry: undefined });
        await pay("channel", "ICP");
        await expect(
            asked("channel").getByText(`You've joined ${community}, but not ${channel}.`),
        ).toBeVisible();
        // the community's price, and the fee for approving the channel's
        await expect
            .poll(() => spentSince(b, before))
            .toEqual({ icp: 10_000n, chat: 200_000_000n });

        await setChannelGate(owner, id, gateConfig);
        await pay("channel", "ICP");
        await expect(composer(b)).toBeVisible();
        await expect
            .poll(() => spentSince(b, before))
            .toEqual({ icp: 30_000_000n, chat: 200_000_000n });
        await b.page.goto(url);
        await expect(composer(b)).toBeVisible();
        await expect(preview).toHaveCount(0);
    },
);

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

    // the owner finds them among the lapsed members
    await openGroup(owner, groupId);
    if (owner.tree === "desktop") {
        await owner.page.getByRole("button", { name: /^View all/ }).click();
    } else {
        await openGroupDetails(owner);
        await owner.page.getByRole("button", { name: /^Members/ }).click();
    }
    await owner.page.getByRole("tab", { name: /^Lapsed/ }).click();
    // their list: what's under its own heading (desktop) or note (a phone)
    const lapsed = owner.page
        .locator("div")
        .filter({
            has: owner.page.getByText(
                owner.tree === "desktop" ? /^Lapsed members/ : /^Members who no longer meet/,
            ),
        })
        .last();
    await expect(
        lapsed.getByRole("button", { name: new RegExp(joiner.username!) }).first(),
    ).toBeVisible();

    await rejoin.click();
    await joinAction(joiner, name).click();
    await expect(composer(joiner)).toBeVisible();
    await expect.poll(() => icpBalance(joiner)).toBe(60_000_000n);
});
