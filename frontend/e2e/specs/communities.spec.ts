import {
    createChannel,
    createCommunity,
    createExternalChannel,
    deleteChannels,
} from "../fixtures/communities";
import { expectMessage, PHOTO, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { followLink } from "../fixtures/routes";
import { freshUsername, signUp, type User } from "../fixtures/users";

// Communities and Explore (#10550 phase 3). Making a community needs a Diamond member: specs about
// something else make theirs through a Diamond member's client.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** Finds the community by searching Explore and opens its preview. */
async function findInExplore(user: User, name: string) {
    // by the name's unique part: searches take short terms
    const term = name.split(" ").pop()!;
    if (user.tree === "desktop") {
        await user.page.goto("/communities");
        await user.page.getByPlaceholder("Search by name or description").fill(term);
    } else {
        await user.page.goto("/communities");
        await user.page.getByPlaceholder("Search communities").fill(term);
    }
    await user.page
        .getByRole("button", { name: new RegExp(name) })
        .first()
        .click();
}

/** Presses the button of the community's menu on its page: the chat list header's, or a phone's. */
async function pressCommunityMenu({ page, tree }: User) {
    if (tree === "desktop") {
        await page.getByRole("button", { name: "More options" }).first().click();
    } else {
        await page.getByRole("button", { name: "Community options", exact: true }).click();
    }
}

/**
 * Opens a community's menu. On the web, once its first channel has opened: the app goes there by
 * itself, and that closes a menu opened before it. A phone stays on the community's page.
 */
async function openCommunityMenu(user: User, communityId: string) {
    await user.page.goto(`/community/${communityId}`);
    if (user.tree === "desktop") await expect(user.page).toHaveURL(/\/channel\/\d+/);
    await pressCommunityMenu(user);
}

/** Joins the community from its preview, opened by its URL, agreeing to its rules if it has any. */
async function joinCommunity(user: User, communityId: string, name: string, rules = false) {
    const { page } = user;
    const agree = () => page.getByRole("button", { name: "Agree and join", exact: true }).click();
    await page.goto(`/community/${communityId}`);
    if (user.tree === "desktop") {
        await page
            .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            .getByRole("button", { name: "Join community", exact: true })
            .click();
        if (rules) await agree();
        await expect(page.getByText(`You joined ${name}`).first()).toBeVisible();
    } else {
        await page.getByRole("button", { name: "Join community", exact: true }).click();
        if (rules) await agree();
        await expect(page.getByRole("button", { name: "Join community" })).toHaveCount(0);
    }
}

test("a community a Diamond member makes can be found in Explore and joined", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("e2e community");
    const communityId = await createCommunity(owner, name);

    await findInExplore(b, name);
    if (b.tree === "desktop") {
        // the preview bar is a region of its own
        await b.page
            .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
            .getByRole("button", { name: "Join community", exact: true })
            .click();
        await expect(b.page.getByText(`You joined ${name}`).first()).toBeVisible();
    } else {
        await b.page.getByRole("button", { name: "Join community", exact: true }).click();
    }
    await b.page
        .getByRole("button", { name: /^#?\s*general\b/ })
        .first()
        .click();
    const text = unique("hello all");
    await sendText(b, text);

    await owner.page.goto(`/community/${communityId}`);
    await owner.page
        .getByRole("button", { name: /^#?\s*general\b/ })
        .first()
        .click();
    await expectMessage(owner, text);
});

test("someone who leaves a community is gone from its members", async ({ users, pair }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("leaving");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);

    if (b.tree === "desktop") {
        await b.page.getByRole("button", { name: "More options" }).first().click();
        await b.page.getByRole("menuitem", { name: "Leave community" }).click();
        await b.page.getByRole("dialog").getByRole("button", { name: "Leave community" }).click();
    } else {
        await b.page.getByRole("button", { name: "Community options" }).click();
        await b.page.getByRole("menuitem", { name: "Leave community" }).click();
    }

    // the owner's page counts the members (B's is left alone: a phone's Leave waits out an Undo)
    await owner.page.goto(`/community/${communityId}`);
    await expect(owner.page.getByText(/\b1 member\b/).first()).toBeVisible();
});

// #10902: the backend gives a private community's messages to its members only, so its channel waited
// for them forever
test("a private community's channel says so to someone invited, and shows its messages once they join", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b, idB } = pair;
    const name = unique("by invitation");
    const communityId = await createCommunity(owner, name, { public: false, invitees: [idB] });
    const openGeneral = async (user: User) => {
        await user.page.goto(`/community/${communityId}`);
        const general = user.page.getByRole("button", { name: /^#?\s*general\b/ });
        if (user.tree === "desktop") return general.first().click();
        // the preview slides in over another community's channels
        await expect(user.page.getByText(name, { exact: true }).first()).toBeVisible();
        await general.last().click();
    };
    const text = unique("members only");
    await openGeneral(owner);
    await sendText(owner, text);
    await expectMessage(owner, text);

    if (b.tree === "mobile") {
        // #11118: the preview lists the channels, but doesn't offer reading them before joining
        await b.page.goto(`/community/${communityId}`);
        await expect(b.page.getByRole("button", { name: /^#?\s*general\b/ }).first()).toBeVisible();
        await expect(b.page.getByText(/read along before you join/)).toHaveCount(0);
    }
    await openGeneral(b);
    const notice = b.page.getByText("Private community", { exact: true });
    await expect(notice).toBeVisible();
    // the channel's own: on a phone the community's preview, under it, has one too
    await b.page.getByRole("button", { name: "Join community", exact: true }).last().click();
    await expectMessage(b, text);
    await expect(notice).toHaveCount(0);
});

// #11224 invariants 1 and 3: with no channel to open, the community's own Join is the only one. It
// runs the join a channel's bar runs, which asks them to agree to the rules first (invariant 2)
test("someone invited to a private community with no channel to open can join it", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b, idB } = pair;
    const name = unique("no channels");
    const communityId = await createCommunity(owner, name, {
        public: false,
        rules: "Be kind.",
        invitees: [idB],
    });
    await deleteChannels(owner, communityId);

    await joinCommunity(b, communityId, name, true);
    await expect(b.page.getByRole("button", { name: "Join community", exact: true })).toHaveCount(
        0,
    );
});

// #11215, #11235: the backend refuses the owner this channel's messages, so its row only deletes it
test("a community's owner sees a private channel they aren't in and can delete it, and a member doesn't see it", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { a, b } = pair;
    const name = unique("private channels");
    const communityId = await createCommunity(owner, name, { membersMakePrivateChannels: true });
    await joinCommunity(b, communityId, name);
    const hidden = `vault-${Date.now().toString(36)}`;
    await createChannel(b, communityId, hidden, { public: false });
    // one a member can see, to know the channels they aren't in have loaded
    const open = `lobby-${Date.now().toString(36)}`;
    await createChannel(owner, communityId, open);
    // a private channel's row is named "Private #vault…", so not from the start
    const row = ({ page }: User, channel: string) =>
        page.getByRole("button", { name: new RegExp(`#${channel}\\b`) });

    await joinCommunity(a, communityId, name);
    await a.page.goto(`/community/${communityId}`);
    await expect(row(a, open).first()).toBeVisible();
    await expect(row(a, hidden)).toHaveCount(0);

    const { page } = owner;
    await page.goto(`/community/${communityId}`);
    if (owner.tree === "desktop") {
        await expect(page).toHaveURL(/\/channel\/\d+/);
        await row(owner, hidden).click({ button: "right" });
    } else {
        await row(owner, hidden).click();
    }
    await page.getByRole("menuitem", { name: "Delete channel", exact: true }).click();
    await page.getByPlaceholder(hidden).fill(hidden);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(row(owner, hidden)).toHaveCount(0);

    // the server's: a phone sends the delete once its Undo has gone
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await expect(row(b, open).first()).toBeVisible({ timeout: 10_000 });
        await expect(row(b, hidden)).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 60_000 });
});

// #11215: Create was only in the switcher, on the page of a community they're in
test(
    "someone in no community can create one from Explore",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("owner", { diamond: true });
        const name = unique("first of all");
        await page.goto("/communities");
        await page.getByRole("button", { name: "Create community", exact: true }).click();
        await page.getByPlaceholder("Community name").fill(name);
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        // the wizard's, over Explore's
        await page.getByRole("button", { name: "Create community", exact: true }).last().click();
        // making a community installs its canister, which a busy replica takes its time over
        await expect(page).toHaveURL(/\/community\/[^/]+/, { timeout: 90_000 });
    },
);

// #11088: the app looks the community up as the guest first, and again as the account they make
test(
    "someone who signs up at the URL of a community they can't see is told so",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const communityId = await createCommunity(owner, unique("not for you"), { public: false });
        const late = await users.add("late");
        await signUp(late, freshUsername("late"), `/community/${communityId}`);
        await expect(late.page.getByText("No access", { exact: true })).toBeVisible({
            timeout: 60_000,
        });
    },
);

test(
    "a community made in the app's dialog opens once, and pressing Create again makes no second one",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const name = unique("made here");
        await owner.page.goto("/");
        await owner.page.getByRole("button", { name: "Create a community" }).click();
        const dialog = owner.page.getByRole("dialog");
        await dialog.getByPlaceholder("Community name").fill(name);
        // at once, as the dialog is still checking the name
        const create = dialog.getByRole("button", { name: /^(Create community|Creating…)$/ });
        await create.click();
        // and again while the first press is creating, if the dialog is still there
        await create.click({ timeout: 1_000 }).catch(() => {});

        // making a community installs its canister, which a busy replica takes its time over
        await expect(owner.page).toHaveURL(/\/community\/[^/]+/, { timeout: 90_000 });
        await expect(owner.page.getByRole("dialog")).toHaveCount(0);
        // the server's communities, in the rail once the page loads again
        await owner.page.goto("/");
        await expect(owner.page.getByRole("button", { name, exact: true })).toHaveCount(1);
    },
);

// #11235: the backend refuses these with only a generic failure once Create is pressed
test(
    "a new community's channel names are checked as they're added, and it needs one",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("owner", { diamond: true });
        await page.goto("/");
        await page.getByRole("button", { name: "Create a community" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByPlaceholder("Community name").fill(unique("named"));
        await dialog.getByRole("tab", { name: /^Channels/ }).click();
        const draft = dialog.getByPlaceholder("channel-name");
        const add = dialog.getByRole("button", { name: "Add", exact: true });
        await draft.fill("ab");
        await add.click();
        await expect(dialog.getByText(/^That name is too short/)).toBeVisible();
        await draft.fill("general");
        await expect(dialog.getByText("#general is already in the list.")).toBeVisible();

        await dialog.getByRole("button", { name: "More options" }).last().click();
        await page.getByRole("menuitem", { name: "Remove" }).click();
        await dialog.getByRole("button", { name: "Create community", exact: true }).click();
        await expect(dialog.getByRole("alert")).toContainText("No public channels");
    },
);

// #10375 invariant 12: a community made on a phone has the channels named on its Channels step,
// the rules set on its Settings step's Rules page, and invites the people picked on its Invite step
test(
    "a community made on a phone has the channels named and the rules set, and reaches the person invited",
    { tag: "@mobile-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b, nameB } = pair;
        const name = unique("phone made");
        // the switcher, where Create is, is on a community's page
        const first = await createCommunity(owner, unique("first"));
        await owner.page.goto(`/community/${first}`);
        await owner.page.getByRole("button", { name: "Expand communities" }).click();
        await owner.page.getByRole("button", { name: "Create", exact: true }).click();

        await owner.page.getByPlaceholder("Community name").fill(name);
        await owner.page.getByRole("button", { name: "Next" }).click();
        await owner.page.getByRole("button", { name: "Add channel" }).click();
        await owner.page.getByPlaceholder("Channel name").nth(1).fill("Book club");
        await owner.page.getByRole("button", { name: "Next" }).click();
        // the Settings step's pages edit this community's draft
        await owner.page.getByRole("button", { name: /^Rules/ }).click();
        await owner.page.getByRole("switch", { name: "Enable rules" }).click();
        await owner.page.getByRole("textbox", { name: "Rules" }).fill("Be kind.");
        await owner.page.getByRole("button", { name: "Done" }).click();
        await owner.page.getByRole("button", { name: "Next" }).click();
        await owner.page.getByPlaceholder("Search name or @username").fill(nameB);
        await owner.page.getByText(nameB).first().click();
        await owner.page.getByRole("button", { name: "Create and invite 1" }).click();

        // making a community installs its canister, which a busy replica takes its time over
        await expect(owner.page).toHaveURL(new RegExp(`/community/(?!${first})[^/]+`), {
            timeout: 90_000,
        });
        // the server's channels, once the page loads again
        await owner.page.reload();
        await expect(
            owner.page.getByRole("button", { name: /^#?General\b/ }).first(),
        ).toBeVisible();
        await expect(
            owner.page.getByRole("button", { name: /^#?Book club\b/ }).first(),
        ).toBeVisible();
        await owner.page.getByRole("button", { name: "Community details" }).click();
        await expect(owner.page.getByRole("button", { name: /^Rules\s*On\b/ })).toBeVisible();

        // an invite comes as OpenChatBot's message, naming the community
        await b.page.goto("/");
        await expect(b.page.getByRole("button", { name: /^OpenChatBot \d/ })).toContainText(name);
    },
);

// #10921: the community's details hold its rules and user groups, so without them neither page has
// anything to show or save
test(
    "Rules and User groups say the community's details failed to load, and Retry loads them",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const communityId = await createCommunity(owner, unique("details fail"));
        let failing = true;
        await owner.context.route(`**/canister/${communityId}/**`, async (route) => {
            if (failing && route.request().postDataBuffer()?.includes("selected_initial")) {
                await route.fulfill({ status: 400, body: "failed by the test" });
            } else {
                await route.continue();
            }
        });
        await page.goto(`/community/${communityId}`);
        await page.getByRole("button", { name: "Community details" }).click();

        // #11112 invariant 1: the Bots row has no value (it would say None) while the details load,
        // nor below once they've failed
        const botsRow = page.getByRole("button", { name: "Bots and webhooks", exact: true });
        await expect(botsRow).toBeVisible();

        // the app tries the query several times before it gives up
        const retry = page.getByRole("button", { name: "Retry", exact: true });
        await page.getByRole("button", { name: /^Rules/ }).click();
        await expect(retry).toBeVisible({ timeout: 60_000 });
        await expect(page.getByRole("switch", { name: "Enable rules" })).toHaveCount(0);
        await page.getByRole("button", { name: "Back", exact: true }).last().click();

        // #11105 invariant 1: nor do its bots say there are none
        await botsRow.click();
        await expect(page.getByText("Bots", { exact: true })).toBeVisible();
        await expect(retry).toBeVisible();
        await expect(page.getByText("No bots yet.")).toHaveCount(0);
        await page.getByRole("button", { name: "Back", exact: true }).last().click();

        await page.getByRole("button", { name: /^User groups/ }).click();
        await expect(retry).toBeVisible();
        await expect(page.getByRole("button", { name: "New user group" })).toHaveCount(0);

        failing = false;
        await retry.click();
        await expect(page.getByRole("button", { name: "New user group" })).toBeVisible();
        await page.getByRole("button", { name: "Back", exact: true }).last().click();
        await expect(
            page.getByRole("button", { name: /^Bots and webhooks\s*None$/ }),
        ).toBeVisible();
        await page.getByRole("button", { name: /^Rules/ }).click();
        await expect(page.getByRole("switch", { name: "Enable rules" })).toBeVisible();
    },
);

// #11095: only the open community's rules are loaded, so another's are never waited for
test(
    "Rules says to open a community that isn't the open one",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const open = await createCommunity(owner, unique("open one"));
        const other = unique("other one");
        await createCommunity(owner, other);
        await page.goto(`/community/${open}`);

        // a right click opens the switcher's long-press menu
        await page.getByRole("button", { name: other, exact: true }).click({ button: "right" });
        await page.getByRole("menuitem", { name: "Manage", exact: true }).click();
        await page.getByRole("button", { name: /^Rules/ }).click();
        await expect(page.getByText("Open the community to see its rules.")).toBeVisible();
        await expect(page.getByRole("switch", { name: "Enable rules" })).toHaveCount(0);
    },
);

test(
    "a channel made in the app's dialog opens once, and pressing Create again makes no second one",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const communityId = await createCommunity(owner, unique("with a new channel"));
        const channel = `room-${Date.now().toString(36)}`;
        await openCommunityMenu(owner, communityId);
        await owner.page.getByRole("menuitem", { name: "New channel" }).click();
        const dialog = owner.page.getByRole("dialog");
        await dialog.getByPlaceholder("channel-name").fill(channel);
        // at once, as the dialog is still checking the name
        const create = dialog.getByRole("button", { name: /^(Create channel|Creating…)$/ });
        await create.click();
        // and again while the first press is creating, if the dialog is still there
        await create.click({ timeout: 1_000 }).catch(() => {});

        await expect(owner.page.getByRole("dialog")).toHaveCount(0);
        // the new channel open, not the community's #general
        await expect(owner.page.getByRole("main").getByText(`#${channel}`)).toBeVisible();
        // the server's channels, once the page loads again: rows in the list of channels, not the
        // open channel's header, which is the new one when the page opens it again
        await owner.page.goto(`/community/${communityId}`);
        await expect(owner.page.getByRole("button", { name: `#${channel}` })).toHaveCount(1);
    },
);

test("an embedded channel can be made once it has an https page, and shows that page", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const communityId = await createCommunity(owner, unique("with an app"));
    const channel = `app-${Date.now().toString(36)}`;
    const url = "https://example.com/made-here";

    if (owner.tree === "desktop") {
        await openCommunityMenu(owner, communityId);
        await owner.page.getByRole("menuitem", { name: /embed/i }).click();
        await owner.page.getByPlaceholder("channel-name").fill(channel);
    } else {
        await owner.page.goto(`/community/${communityId}`);
        await owner.page.getByRole("button", { name: "Community details" }).click();
        await owner.page.getByRole("button", { name: /^Channels/ }).click();
        await owner.page.getByRole("button", { name: "Add embedded channel" }).click();
        await owner.page.getByPlaceholder("Channel name").fill(channel);
    }
    const create = owner.page.getByRole("button", {
        name: owner.tree === "desktop" ? "Create embedded channel" : "Create channel",
    });
    const address = owner.page.getByPlaceholder("https://");
    await address.fill("http://example.com/made-here");
    // the phone's Create is off, and the web's stays on the dialog to say why
    if (owner.tree === "desktop") await create.click();
    else await expect(create).toBeDisabled();
    await address.fill(url);
    await create.click();

    // the new channel open, its page in place of messages
    await expect(owner.page).toHaveURL(new RegExp(`/community/${communityId}/channel/\\d+`));
    await expect(owner.page.locator('iframe[aria-label="External Content"]')).toHaveAttribute(
        "src",
        url,
    );
});

test("a channel with external content shows that page in place of its messages", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const communityId = await createCommunity(owner, unique("with external content"));
    const url = "https://example.com/e2e";
    const channelId = await createExternalChannel(owner, communityId, unique("embedded"), url);

    await owner.page.goto(`/community/${communityId}/channel/${channelId}`);
    const frame = owner.page.locator('iframe[aria-label="External Content"]');
    await expect(frame).toHaveAttribute("src", url);
    await expect(frame).toHaveAttribute("sandbox", /allow-scripts/);
    // where the content comes from: over the frame (#11236, #11248), and in its chat list row
    const bar = frame.locator("..");
    await expect(bar.getByText("example.com", { exact: true })).toBeVisible();
    if (owner.tree === "desktop") {
        await expect(bar.getByRole("link", { name: "Open in new tab" })).toHaveAttribute(
            "href",
            url,
        );
    }
    await expect(owner.page.getByText("example.com", { exact: true }).first()).toBeVisible();
    // nothing can be posted to it
    await expect(
        owner.page.getByText("This content is external to OpenChat").first(),
    ).toBeVisible();
});

// #11236, #11248: Favourites mixes communities' channels, so two called "general" look the same
// without their community
test("a channel in Favourites names its community, on its row and in its header", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { page } = owner;
    const name = unique("town hall");
    const communityId = await createCommunity(owner, name);
    const channel = `square-${Date.now().toString(36)}`;
    const channelId = await createChannel(owner, communityId, channel);
    const favourite = await page.evaluate(
        ({ communityId, channelId }) =>
            window.__ocTest!.client.addToFavourites({ kind: "channel", communityId, channelId }),
        { communityId, channelId },
    );
    expect(favourite).toBe(true);

    // from inside the app, which has it as a favourite already
    await followLink(owner, "/favourite");
    const row = page.getByRole("button", { name: new RegExp(`^${name}\\s*›\\s*#${channel}`) });
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/favourite/community/${communityId}/channel/`));
    await expect(page.getByText(`${name} · Public`)).toBeVisible();
});

// #11353 invariant 1, the profile sheet's
test(
    "a member's profile opened in a channel has the name they go by in its community",
    { tag: "@mobile-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const { b, nameB } = pair;
        const name = unique("known as");
        const communityId = await createCommunity(owner, name);
        await joinCommunity(b, communityId, name);
        const captain = unique("Captain");
        const named = await b.page.evaluate(
            ({ communityId, captain }) =>
                window.__ocTest!.client.setMemberDisplayName(
                    { kind: "community", communityId },
                    captain,
                ),
            { communityId, captain },
        );
        expect(named.kind).toBe("success");
        const openGeneral = ({ page }: User) =>
            page
                .getByRole("button", { name: /^#?\s*general\b/ })
                .first()
                .click();
        await openGeneral(b);
        const text = unique("ahoy");
        await sendText(b, text);

        // from their message, which has the name too
        await page.goto(`/community/${communityId}`);
        await openGeneral(owner);
        await expectMessage(owner, text);
        await page.getByRole("button", { name: captain, exact: true }).first().click();
        const profile = page.getByRole("dialog", { name: captain, exact: true });
        await expect(profile).toContainText(`@${nameB}`);
        await page.keyboard.press("Escape");
        await expect(profile).toHaveCount(0);

        // and from the channel's members
        await page.getByRole("button", { name: "Channel details" }).click();
        await page.getByRole("button", { name: /^Members/ }).click();
        await page.getByRole("button", { name: new RegExp(`${captain}.*@${nameB}$`) }).click();
        await expect(profile).toContainText(`@${nameB}`);
    },
);

// #11094 invariant 1: Manage opened before the rules load doesn't offer them to edit, and once they
// do, an edit of them and one made before are both saved
test(
    "a community's rules can't be edited in Manage until they load, and aren't replaced",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const name = unique("rules fail");
        const communityId = await createCommunity(owner, name, { rules: "Be kind." });
        const description = `${name}, edited`;
        const dialog = page.getByRole("dialog");
        const rules = dialog.getByPlaceholder("Anything members should know before they join");
        const about = dialog.getByPlaceholder("Tell people what your community is about");
        const openManage = async () => {
            await openCommunityMenu(owner, communityId);
            await page.getByRole("menuitem", { name: "Edit community" }).click();
        };
        const openRules = () => dialog.getByRole("button", { name: "Rules", exact: true }).click();

        let failing = true;
        await owner.context.route(`**/canister/${communityId}/**`, async (route) => {
            if (failing && route.request().postDataBuffer()?.includes("selected_initial")) {
                await route.fulfill({ status: 400, body: "failed by the test" });
            } else {
                await route.continue();
            }
        });
        await openManage();
        await about.fill(description);
        await openRules();
        // the app tries the query several times before it gives up
        const retry = dialog.getByRole("button", { name: "Retry", exact: true });
        await expect(retry).toBeVisible({ timeout: 60_000 });
        await expect(dialog.getByRole("switch", { name: /^Enable rules/ })).toHaveCount(0);

        failing = false;
        await retry.click();
        await expect(rules).toHaveValue("Be kind.");
        await rules.fill("Be kind. Be brief.");
        await dialog.getByRole("button", { name: "Save changes" }).click();
        await expect(dialog.getByRole("button", { name: "Discard changes" })).toHaveCount(0);

        // a page just loaded can open on what it had cached, from before the save
        await expect(async () => {
            await openManage();
            await expect(about).toHaveValue(description, { timeout: 5_000 });
            await openRules();
            await expect(rules).toHaveValue("Be kind. Be brief.", { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    },
);

// #10819 invariant 2 (that nothing else is sent is settings.adapter.spec's)
test(
    "a community's language changed in Manage is still changed after a reload",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const communityId = await createCommunity(owner, unique("in French"));
        const dialog = page.getByRole("dialog");
        const language = (name: string) => dialog.getByRole("button", { name, exact: true });
        const openManage = async () => {
            await openCommunityMenu(owner, communityId);
            await page.getByRole("menuitem", { name: "Edit community" }).click();
        };

        await openManage();
        // in view first: the list closes if the form scrolls under it
        await language("English").scrollIntoViewIfNeeded();
        await language("English").click();
        await dialog.getByPlaceholder("Search languages").fill("fran");
        await dialog.getByRole("option", { name: "Français" }).click();
        await dialog.getByRole("button", { name: "Save changes" }).click();
        await expect(dialog.getByRole("button", { name: "Discard changes" })).toHaveCount(0);

        // a page just loaded can open on what it had cached, from before the save
        await expect(async () => {
            await openManage();
            await expect(language("Français")).toBeVisible({ timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
        await dialog.getByRole("button", { name: "Permissions", exact: true }).click();
        await expect(dialog.getByText("Who can do what", { exact: true })).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Reset to defaults" })).toHaveCount(0);
    },
);

// #11113 invariant 1 (what each save sends is settings.adapter.spec's)
test(
    "a community's cover picture set in Manage stays until Remove cover is saved",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const communityId = await createCommunity(owner, unique("covered"));
        const dialog = page.getByRole("dialog");
        const button = (name: string) => dialog.getByRole("button", { name, exact: true });
        const discard = button("Discard changes");
        const about = dialog.getByPlaceholder("Tell people what your community is about");
        const openManage = async () => {
            await openCommunityMenu(owner, communityId);
            await page.getByRole("menuitem", { name: "Edit community" }).click();
        };
        const save = async () => {
            await button("Save changes").click();
            await expect(discard).toHaveCount(0);
        };
        // a page just loaded can open on what it had cached, from before the save
        const expectSaved = (description: string, cover: "Upload cover" | "Change cover") =>
            expect(async () => {
                await openManage();
                await expect(about).toHaveValue(description, { timeout: 5_000 });
                await expect(button(cover)).toBeVisible({ timeout: 5_000 });
            }).toPass({ timeout: 60_000 });

        await openManage();
        // the cover's input comes before the photo's
        await dialog.locator('input[type="file"]').first().setInputFiles(PHOTO);
        const crop = page.getByRole("dialog", { name: "Crop image" });
        await crop.getByRole("button", { name: "Apply", exact: true }).click();
        await expect(crop).toHaveCount(0);
        await save();
        // another change leaves the picture, one just picked and one that was there on opening
        for (const description of ["Just covered", "Still covered"]) {
            await about.fill(description);
            await save();
            await expectSaved(description, "Change cover");
        }
        // a colour wouldn't replace the picture, so none is offered
        await expect(button("Slate")).toHaveCount(0);

        // given up, the removal leaves the picture
        await button("Remove cover").click();
        await expect(button("Upload cover")).toBeVisible();
        await discard.click();
        await expect(button("Change cover")).toBeVisible();

        await button("Remove cover").click();
        await save();
        await expectSaved("Still covered", "Upload cover");
    },
);

// #11225 invariants 1 and 2, for an owner, who can edit the community and so had neither mute (that
// every member is offered both, whatever their role, is chatList.adapter.spec's), and #11263
// invariant 1 on a phone, whose menu had no Unmute @everyone
test("a community's owner mutes and unmutes all its channels, and @everyone in them, from its menu", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { page } = owner;
    const communityId = await createCommunity(owner, unique("mute all"));
    await createChannel(owner, communityId, "second channel");
    const item = (name: string) => page.getByRole("menuitem", { name, exact: true });
    // picks the item of the open menu, and waits for the community to have taken it
    const pick = async (name: string) => {
        const taken = page.waitForResponse((r) =>
            Boolean(r.request().postDataBuffer()?.includes("toggle_mute_notifications")),
        );
        await item(name).click();
        await taken;
    };
    const reopenMenu = () => pressCommunityMenu(owner);
    // a page just loaded can open on what it had cached, from before the mute
    const expectOffered = (...names: string[]) =>
        expect(async () => {
            await openCommunityMenu(owner, communityId);
            for (const name of names) {
                await expect(item(name)).toBeVisible({ timeout: 5_000 });
            }
        }).toPass({ timeout: 60_000 });

    await openCommunityMenu(owner, communityId);
    await pick("Mute all channels");
    await reopenMenu();
    await pick("Mute @everyone in all channels");
    await expectOffered("Unmute all channels", "Unmute @everyone in all channels");

    await pick("Unmute all channels");
    await reopenMenu();
    await pick("Unmute @everyone in all channels");
    await expectOffered("Mute all channels", "Mute @everyone in all channels");
});

// #11262 invariant 1, for a member, who can't edit the community and so gets its About page, with
// the switch (that a failed unmute rejects, which rolls the switch back, is muteAll.spec's)
test(
    "a community's member unmutes all its channels from its About page, and mutes them again",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair;
        const { page } = b;
        const name = unique("about mute");
        const communityId = await createCommunity(owner, name);
        await joinCommunity(b, communityId, name);
        const dialog = page.getByRole("dialog");
        const button = (label: string) => dialog.getByRole("button", { name: label, exact: true });
        // presses the switch, and waits for the community to have taken it
        const press = async (label: string) => {
            const taken = page.waitForResponse((r) =>
                Boolean(r.request().postDataBuffer()?.includes("toggle_mute_notifications")),
            );
            await button(label).click();
            await taken;
        };

        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Members", exact: true }).click();
        await button("About").click();
        // someone who joins a public community starts with its channels muted (the community
        // canister's join), so the switch starts on
        await press("Muted");
        await expect(button("Mute")).toBeVisible();
        await press("Mute");
        await expect(button("Muted")).toBeVisible();
        await press("Muted");
        await expect(button("Mute")).toBeVisible();

        // the server's, once the page loads again: its menu offers the mute, not its undoing
        await expect(async () => {
            await openCommunityMenu(b, communityId);
            await expect(
                page.getByRole("menuitem", { name: "Mute all channels", exact: true }),
            ).toBeVisible({ timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    },
);

// The web's chat list (ChatListPanel, which lists DMs and groups too) renders 30 at first, and more
// as its end comes near. Channels are the cheapest chats to make that many of.
test(
    "a list of more chats than it renders at first scrolls to the last of them",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { page } = owner;
        const communityId = await createCommunity(owner, unique("e2e many channels"));
        await Promise.all(
            Array.from({ length: 31 }, (_, i) =>
                createChannel(owner, communityId, `many ${i} channels`),
            ),
        );
        await page.goto(`/community/${communityId}`);
        await expect(page).toHaveURL(/\/channel\/\d+/);

        // named by the channel's name, then when its last message was
        const rows = page.getByRole("button", { name: /(many \d+ channels|general) / });
        await expect(rows.first()).toBeVisible();
        const names = async () => new Set(await rows.allInnerTexts()).size;
        await expect.poll(names).toBeGreaterThanOrEqual(30);
        await rows.first().hover();
        await expect
            .poll(async () => {
                await page.mouse.wheel(0, 5_000);
                return names();
            })
            .toBe(32);
        await rows.last().click();
        await expect(rows.last()).toBeVisible();
    },
);
