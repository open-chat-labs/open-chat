import {
    createChannel,
    createCommunity,
    createExternalChannel,
    deleteChannels,
} from "../fixtures/communities";
import { chatMenuItem } from "../fixtures/chatMenu";
import { createPrivateGroup, openGroupDetails } from "../fixtures/groups";
import {
    composer,
    copied,
    expectConfirmed,
    expectMessage,
    messageAction,
    messageRow,
    PHOTO,
    pickCropped,
    sendText,
    shareLinkToChat,
    uniquePhoto,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openPermissions, permission, setPermission } from "../fixtures/permissions";
import { followLink, openGroup } from "../fixtures/routes";
import { freshUsername, signUp, type User } from "../fixtures/users";
import { setVerified } from "../replica/replica.mjs";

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

/** Opens a community's details: desktop's Manage dialog, read only for a member, a phone's details screen. */
async function openCommunityDetails(user: User, communityId: string) {
    const { page, tree } = user;
    await page.goto(`/community/${communityId}`);
    if (tree === "desktop") await expect(page).toHaveURL(/\/channel\/\d+/);
    if (tree === "mobile") {
        await page.getByRole("button", { name: "Community details" }).click();
        return;
    }
    await page
        .getByRole("button", { name: /(Public|Private) · \d+ members?$/ })
        .first()
        .click();
    await expect(page.getByRole("dialog")).toBeVisible();
}

/** Opens a community's name, description and visibility to edit, as someone who may. */
async function openCommunitySettings(user: User, communityId: string) {
    await openCommunityDetails(user, communityId);
    if (user.tree === "desktop") return;
    await user.page.getByRole("button", { name: "Chat options" }).click();
    await user.page.getByRole("menuitem", { name: "Edit community" }).click();
}

/** Picks a new cover and photo for the open community settings, or, `making` one, its first. */
async function pickPictures(user: User, making = false) {
    if (user.tree === "mobile") {
        await pickCropped(user, "Change banner");
        await pickCropped(user, "Change photo");
        return;
    }
    // the cover's input comes before the photo's
    for (const which of [0, 1]) {
        await user.page
            .getByRole("dialog")
            .locator('input[type="file"]')
            .nth(which)
            .setInputFiles(await uniquePhoto(user));
        // the pictures of one being made are cropped to their centre
        if (making) continue;
        const crop = user.page.getByRole("dialog", { name: "Crop image" });
        await crop.getByRole("button", { name: "Apply", exact: true }).click();
        await expect(crop).toHaveCount(0);
    }
}

/** Changes the language of the open community settings. */
async function pickLanguage({ page, tree }: User, from: string, to: string) {
    if (tree === "mobile") {
        await page.getByRole("button", { name: /^Language/ }).click();
        await page.getByRole("radio", { name: new RegExp(to) }).click();
        return;
    }
    const dialog = page.getByRole("dialog");
    const language = dialog.getByRole("button", { name: from, exact: true });
    // in view first: the list closes if the form scrolls under it
    await language.scrollIntoViewIfNeeded();
    await language.click();
    await dialog.getByPlaceholder("Search languages").fill(to);
    await dialog.getByRole("option", { name: to }).click();
}

/** The community's pictures and language, as `user`'s app gets them once it has started. */
async function communityLook({ page }: User, communityId: string) {
    let look: { avatar?: string; banner?: string; language?: string } = {};
    await expect(async () => {
        look = await page.evaluate(async (communityId) => {
            const community = (await window.__ocTest!.client.getCommunitySummary({
                kind: "community",
                communityId,
            }))!;
            return {
                avatar: community.avatar.blobReference?.blobId.toString(),
                banner: community.banner.blobReference?.blobId.toString(),
                language: community.primaryLanguage,
            };
        }, communityId);
    }).toPass({ timeout: 60_000 });
    return look;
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
test("someone in no community can create one from Explore, open to anyone", async ({ users }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { page, tree } = owner;
    const open = page.getByRole("switch", { name: /^Public community/ });
    const name = unique("first of all");
    await page.goto("/communities");
    if (tree === "desktop") {
        await page.getByRole("button", { name: "create your own community" }).click();
        await page.getByPlaceholder("Community name").fill(name);
        await open.click();
        await page
            .getByRole("dialog")
            .getByRole("button", { name: "Create community", exact: true })
            .click();
    } else {
        await page.getByRole("button", { name: "Create community", exact: true }).click();
        await page.getByPlaceholder("Community name").fill(name);
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        // on unless it's switched off
        await expect(open).toBeChecked();
        await page.getByRole("button", { name: "Next" }).click();
        // the wizard's, over Explore's
        await page.getByRole("button", { name: "Create community", exact: true }).last().click();
    }
    // making a community installs its canister, which a busy replica takes its time over
    await expect(page).toHaveURL(/\/community\/[^/]+/, { timeout: 90_000 });
    await openCommunityDetails(owner, /\/community\/([^/?]+)/.exec(page.url())![1]);
    await expect(
        (tree === "mobile" ? page : page.getByRole("dialog")).getByText(/^Public/).first(),
    ).toBeVisible();
});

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

test("a community made in the app has the settings it's given, which its members see, and they can be changed", async ({
    users,
    pair,
}) => {
    // their own person: a user can only ever make 10 communities
    const owner = await users.signedIn("owner", { diamond: true });
    const { b, nameB } = pair;
    const { page } = owner;
    const mobile = owner.tree === "mobile";
    const name = unique("all set");
    const about = `${name}, for a few of us`;
    test.setTimeout(300_000);

    if (mobile) {
        await page.goto("/communities");
        await page.getByRole("button", { name: "Create community", exact: true }).click();
        await page.getByPlaceholder("Community name").fill(name);
        await page.getByRole("textbox", { name: "Description" }).fill(about);
        await pickPictures(owner, true);
        await pickLanguage(owner, "English", "Deutsch");
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByRole("button", { name: "Add channel" }).click();
        await page.getByPlaceholder("Channel name").nth(1).fill("books");
        await page.getByRole("button", { name: "Next" }).click();
        // on unless it's switched off
        await page.getByRole("switch", { name: /^Public community/ }).click();
        await page.getByRole("button", { name: /^Rules/ }).click();
        await page.getByRole("switch", { name: "Enable rules" }).click();
        await page.getByRole("textbox", { name: "Rules" }).fill("Be kind.");
        await page.getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: /^Permissions/ }).click();
        await setPermission(owner, "Create public channels", "everyone");
        await page.getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByPlaceholder("Search name or @username").fill(nameB);
        await page.getByRole("checkbox", { name: nameB }).click();
        await page.getByRole("button", { name: "Create and invite 1" }).click();
    } else {
        await page.goto("/");
        await page.getByRole("button", { name: "Create a community" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByPlaceholder("Community name").fill(name);
        await dialog.getByPlaceholder("Tell people what your community is about").fill(about);
        await pickPictures(owner, true);
        await pickLanguage(owner, "English", "Deutsch");
        await dialog.getByRole("button", { name: "More options" }).click();
        await dialog.getByRole("tab", { name: /^Channels/ }).click();
        await dialog.getByPlaceholder("channel-name").fill("books");
        await dialog.getByRole("button", { name: "Add", exact: true }).click();
        await dialog.getByRole("tab", { name: "Rules" }).click();
        await dialog.getByRole("switch", { name: /^Enable rules for the / }).click();
        await dialog
            .getByPlaceholder("Anything members should know before they join")
            .fill("Be kind.");
        await dialog.getByRole("tab", { name: "Permissions" }).click();
        await setPermission(owner, "Create public channels", "everyone");
        await dialog.getByRole("tab", { name: "Invite" }).click();
        await dialog.getByPlaceholder("Search people by name or @handle").fill(nameB);
        await dialog.getByRole("button", { name: new RegExp(`^${nameB}`) }).click();
        await expect(dialog).toContainText(/Invited\s*·\s*1/i);
        await dialog.getByRole("button", { name: "Create community", exact: true }).click();
    }
    // making a community installs its canister, which a busy replica takes its time over
    await expect(page).toHaveURL(/\/community\/[^/]+/, { timeout: 90_000 });
    const communityId = /\/community\/([^/?]+)/.exec(page.url())![1];

    // it's private: whoever was invited can join, agreeing to its rules, and is in its channels
    await joinCommunity(b, communityId, name, true);
    for (const channel of [/^#?General\b/, /^#?books\b/]) {
        await b.page.getByRole("button", { name: channel }).first().click();
        // a member's, not someone's who has yet to join it
        await expect(composer(b)).toBeVisible();
        await b.page.goto(`/community/${communityId}`);
    }
    const made = await communityLook(b, communityId);
    expect(made).toEqual({
        avatar: expect.any(String),
        banner: expect.any(String),
        language: "de",
    });
    const shown = mobile ? b.page : b.page.getByRole("dialog");
    await openCommunityDetails(b, communityId);
    await expect(shown.getByText(about)).toBeVisible();
    if (mobile) {
        await expect(b.page.getByText(/^Private/).first()).toBeVisible();
    } else {
        await expect(shown.getByText(/^Private/).first()).toBeVisible();
        // every member sees who may do what
        await shown.getByRole("button", { name: "Permissions" }).click();
        await expect(shown.getByText(/Create public channels\s*Everyone/)).toBeVisible();
        await expect(shown.getByRole("button", { name: /^(Everyone|Admin \+)/ })).toHaveCount(0);
    }
    await b.page.getByRole("button", { name: /^Rules/ }).click();
    await expect(shown.getByText("Be kind.")).toBeVisible();

    const saved = async () => {
        await page.getByRole("button", { name: "Save changes" }).click();
        const yes = page.getByRole("button", { name: "Yes please", exact: true });
        const done = mobile
            ? page.getByRole("button", { name: /^(Save changes|Saving)/ })
            : page.getByRole("button", { name: "Discard changes" });
        return { yes, done };
    };

    // a private community's channel says who may add its members, as well as who may tip
    const openChannelPermissions = async () => {
        await page.goto(`/community/${communityId}`);
        await page
            .getByRole("button", { name: /^#?books\b/ })
            .first()
            .click();
        await expect(page).toHaveURL(/\/channel\/\d+/);
        await openPermissions(owner);
    };
    const [addMembers, tip] = ["Add members", "Tip messages"];
    await openChannelPermissions();
    await setPermission(owner, addMembers, "everyone");
    await setPermission(owner, tip, "admin");
    await expect((await saved()).done).toHaveCount(0);
    await expect(async () => {
        await openChannelPermissions();
        await expect(permission(owner, addMembers)).toContainText("Everyone", { timeout: 5_000 });
        await expect(permission(owner, tip)).toContainText("Admin", { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });

    // its owner changes the lot
    const renamed = unique("changed");
    const described = `${renamed}, for all of us`;
    await openCommunitySettings(owner, communityId);
    await page.getByRole("textbox", { name: mobile ? "Name" : "Community name" }).fill(renamed);
    await page
        .getByRole("textbox", {
            name: mobile ? "Description" : "Tell people what your community is about",
        })
        .fill(described);
    await pickPictures(owner);
    await pickLanguage(owner, "Deutsch", "Français");
    await page.getByRole("switch", { name: /^Public community/ }).click();
    await expect((await saved()).done).toHaveCount(0);

    await openCommunityDetails(owner, communityId);
    await page.getByRole("button", { name: /^Rules/ }).click();
    await page
        .getByRole("textbox", {
            name: mobile ? "Rules" : "Anything members should know before they join",
        })
        .fill("Be brief.");
    await expect((await saved()).done).toHaveCount(0);

    await expect(async () => {
        await openCommunityDetails(b, communityId);
        await expect(shown.getByText(renamed, { exact: true }).first()).toBeVisible({
            timeout: 5_000,
        });
        await expect(shown.getByText(described)).toBeVisible({ timeout: 5_000 });
        await expect(b.page.getByText(/^Public/).first()).toBeVisible({ timeout: 5_000 });
        await b.page.getByRole("button", { name: /^Rules/ }).click();
        await expect(shown.getByText("Be brief.")).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    const changed = await communityLook(b, communityId);
    expect(changed).toEqual({
        avatar: expect.any(String),
        banner: expect.any(String),
        language: "fr",
    });
    expect(changed.avatar).not.toBe(made.avatar);
    expect(changed.banner).not.toBe(made.banner);

    // private again, which is asked first
    await openCommunitySettings(owner, communityId);
    await page.getByRole("switch", { name: /^Public community/ }).click();
    const closing = await saved();
    await expect(
        page.getByText("Do you definitely want to make this community private?"),
    ).toBeVisible();
    await closing.yes.click();
    await expect(closing.done).toHaveCount(0);
    await expect(async () => {
        await openCommunityDetails(b, communityId);
        await expect(shown.getByText(/^Private/).first()).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });

    // last, as it lets members change what they were only shown
    await openCommunityDetails(owner, communityId);
    await page.getByRole("button", { name: /^Permissions/ }).click();
    const opened = [
        mobile ? "Invite people" : "Invite users",
        "Create private channels",
        "Manage user groups",
        "Edit community info",
        mobile ? "Remove or block members" : "Remove / block members",
        "Change member roles",
    ];
    for (const label of opened) await setPermission(owner, label, "everyone");
    await expect((await saved()).done).toHaveCount(0);

    await expect(async () => {
        await openCommunityDetails(owner, communityId);
        await page.getByRole("button", { name: /^Permissions/ }).click();
        for (const label of ["Create public channels", ...opened]) {
            await expect(permission(owner, label)).toContainText("Everyone", { timeout: 5_000 });
        }
    }).toPass({ timeout: 60_000 });
});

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
        await pickLanguage(owner, "English", "Français");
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

/** The channel's row in the open community's list, whatever its name starts with (Private, #). */
const channelRow = ({ page }: User, channel: string) =>
    page.getByRole("button", { name: new RegExp(`^(Private )?#?\\s*${channel}\\b`) });

test("a channel its maker adds, with who may do what in it, can be found by the community's members, joined, left and deleted", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const { page } = owner;
    const mobile = owner.tree === "mobile";
    const name = unique("channels");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    const stamp = Date.now().toString(36);
    const open = `lobby-${stamp}`;

    // its owner makes one, open to the community's members
    await openCommunityDetails(owner, communityId);
    await page.getByRole("button", { name: /^Channels/ }).click();
    if (mobile) {
        await page.getByRole("button", { name: "Add channel", exact: true }).click();
        await page.getByPlaceholder("Channel name").fill(open);
        await pickCropped(owner, "Change photo");
        const isPublic = page.getByRole("switch", { name: /^Public channel/ });
        if (!(await isPublic.isChecked())) await isPublic.click();
        // the community's own Permissions are under this screen
        await page
            .getByRole("button", { name: /^Permissions/ })
            .last()
            .click();
        await setPermission(owner, "Pin messages", "everyone");
        await page.getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: "Create channel" }).click();
    } else {
        await page.getByRole("button", { name: "New channel" }).click();
        const dialog = page.getByRole("dialog").last();
        await dialog.getByPlaceholder("channel-name").fill(open);
        await dialog.getByRole("switch", { name: "Public channel" }).click();
        await dialog.getByRole("button", { name: "More options" }).click();
        await dialog.getByRole("tab", { name: "Permissions" }).click();
        await setPermission(owner, "Pin messages", "everyone");
        await dialog.getByRole("button", { name: "Create channel" }).click();
    }
    await expect(async () => {
        await page.goto(`/community/${communityId}`);
        await expect(channelRow(owner, open).first()).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });

    if (mobile) {
        const pictured = () =>
            page.evaluate(
                async ({ communityId, open }) => {
                    const community = await window.__ocTest!.client.getCommunitySummary({
                        kind: "community",
                        communityId,
                    });
                    return community?.channels.find((c) => c.name === open)?.blobReference;
                },
                { communityId, open },
            );
        await expect.poll(pictured, { timeout: 60_000 }).toBeDefined();
    }

    // a public community's members are put in its new public channels
    const join = b.page.getByRole("button", { name: /^Join/ }).first();
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await channelRow(b, open).first().click({ timeout: 5_000 });
        await expect(composer(b)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    const text = unique("found it");
    await sendText(b, text);
    await expectConfirmed(b, text);
    // they see who may do what in it, as it was made, and can do what it says
    await openPermissions(b);
    const theirs = mobile ? b.page : b.page.getByRole("dialog");
    await expect(theirs.getByText(/Pin messages\s*Everyone/).first()).toBeVisible();
    await expect(theirs.getByRole("button", { name: /^(Everyone|Pin messages)/ })).toHaveCount(0);
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await channelRow(b, open).first().click({ timeout: 5_000 });
        await expectMessage(b, text);
    }).toPass({ timeout: 60_000 });
    await messageAction(b, text, "pin");

    if (mobile) {
        await openGroupDetails(b);
        await b.page.getByRole("button", { name: "Leave channel" }).click();
    } else {
        await chatMenuItem(b, "Leave channel");
        await b.page.getByRole("dialog").getByRole("button", { name: "Leave channel" }).click();
    }
    // still in the community, where it's among the channels to join (a phone's Leave waits out an Undo)
    await expect(async () => {
        const inIt = await b.page.evaluate(
            async ({ communityId, open }) => {
                const community = await window.__ocTest!.client.getCommunitySummary({
                    kind: "community",
                    communityId,
                });
                return community?.channels?.some((c) => c.name === open);
            },
            { communityId, open },
        );
        expect(inIt).toBe(false);
    }).toPass({ timeout: 60_000 });
    await b.page.goto(`/community/${communityId}`);
    await expect(channelRow(b, "general").first()).toBeVisible();
    await channelRow(b, open).first().click();
    await expect(join).toBeVisible();
    // desktop's menu copies its link, before they've joined and after
    const url = new RegExp(`^http.*/community/${communityId}/channel/\\d+`);
    const copyUrl = () => copied(b, () => chatMenuItem(b, "Copy URL"));
    if (!mobile) expect(await copyUrl()).toMatch(url);
    await join.click();
    await expect(composer(b)).toBeVisible();
    if (!mobile) expect(await copyUrl()).toMatch(url);

    // and its owner deletes the first, once they've typed its name
    await page.goto(`/community/${communityId}`);
    await channelRow(owner, open).first().click();
    await expect(composer(owner)).toBeVisible();
    await openGroupDetails(owner);
    await page.getByRole("button", { name: "Delete channel" }).click();
    await page.getByPlaceholder(open).fill(open);
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(channelRow(owner, open)).toHaveCount(0);
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await expect(channelRow(b, "general").first()).toBeVisible({ timeout: 10_000 });
        await expect(channelRow(b, open)).toHaveCount(0, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("a private channel in a private community has the members its maker gives it", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { a, b, idA, idB, nameB } = pair;
    const { page } = owner;
    const mobile = owner.tree === "mobile";
    const name = unique("vaults");
    const communityId = await createCommunity(owner, name, {
        public: false,
        invitees: [idA, idB],
    });
    await joinCommunity(b, communityId, name);
    const hidden = `vault-${Date.now().toString(36)}`;

    // desktop's dialog picks its members as it's made, and a phone adds them after
    await openCommunityDetails(owner, communityId);
    await page.getByRole("button", { name: /^Channels/ }).click();
    if (mobile) {
        await page.getByRole("button", { name: "Add channel", exact: true }).click();
        await page.getByPlaceholder("Channel name").fill(hidden);
        const isPublic = page.getByRole("switch", { name: /^Public channel/ });
        if (await isPublic.isChecked()) await isPublic.click();
        await page.getByRole("button", { name: "Create channel" }).click();
        await expect(page.getByRole("button", { name: "Channel details" })).toContainText(hidden);
        await openGroupDetails(owner);
        await page.getByRole("button", { name: "Invite", exact: true }).last().click();
        await page.getByPlaceholder("Search name or @username").fill(nameB);
        await page.getByRole("checkbox", { name: new RegExp(nameB) }).click();
        await page.getByRole("button", { name: "Add 1 person" }).click();
        await expect(page.getByText(/^(Added |1 person added)/).first()).toBeVisible();
    } else {
        await page.getByRole("button", { name: "New channel" }).click();
        const dialog = page.getByRole("dialog").last();
        await dialog.getByPlaceholder("channel-name").fill(hidden);
        await dialog.getByRole("button", { name: "More options" }).click();
        await dialog.getByRole("tab", { name: "Members" }).click();
        await dialog.getByPlaceholder(/^Search .* members$/).fill(nameB);
        await dialog.getByRole("button", { name: new RegExp(`^${nameB}`) }).click();
        await dialog.getByRole("button", { name: "Create channel" }).click();
    }
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await channelRow(b, hidden).first().click({ timeout: 5_000 });
        await expect(composer(b)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });

    // and it's hidden from a member who wasn't given it, who joins once it's there
    await joinCommunity(a, communityId, name);
    await a.page.goto(`/community/${communityId}`);
    await expect(channelRow(a, "general").first()).toBeVisible();
    await expect(channelRow(a, hidden)).toHaveCount(0);
});

test("a channel's own rules are accepted before the first message there, as its community's were on joining", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("two sets of rules");
    const communityId = await createCommunity(owner, name, { rules: "Be kind." });
    await joinCommunity(b, communityId, name, true);
    // made since, as desktop asks someone joining to agree to the rules of the channel shown too
    await createChannel(owner, communityId, "library", {
        rules: { text: "Whisper.", enabled: true, newVersion: false },
    });
    await expect(async () => {
        await b.page.goto(`/community/${communityId}`);
        await channelRow(b, "library").first().click({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    const text = unique("shh");
    await sendText(b, text);
    const prompt = b.page.getByRole("dialog", { name: "Chat rules" });
    await expect(prompt).toContainText("Whisper.");
    await prompt.getByRole("button", { name: "Accept", exact: true }).click();
    await owner.page.goto(`/community/${communityId}`);
    await channelRow(owner, "library").first().click();
    await expectMessage(owner, text);
});

// #11235 invariant 1, as group.spec has it for a group
test("a member can follow links in the description and rules of a community, and of its channel", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const desktop = b.tree === "desktop";
    const name = unique("linked");
    const texts = (of: string) => ({
        description: `Read [the ${of} guide](https://example.com/${of}).`,
        rules: `Keep to https://example.com/${of}-rules`,
    });
    const communityId = await createCommunity(owner, name, texts("community"));
    const { description, rules } = texts("channel");
    await createChannel(owner, communityId, "library", {
        description,
        rules: { text: rules, enabled: true, newVersion: false },
    });
    await joinCommunity(b, communityId, name, true);

    const details = desktop ? b.page.getByRole("dialog") : b.page;
    const expectLinks = async (of: string, rulesPage: RegExp | undefined) => {
        const guide = details.getByRole("link", { name: `the ${of} guide` });
        await expect(guide).toHaveAttribute("href", `https://example.com/${of}`);
        // the page takes no other input, but its link does
        await guide.click({ trial: true });
        if (rulesPage) await details.getByRole("button", { name: rulesPage }).click();
        const link = details.getByRole("link", { name: `https://example.com/${of}-rules` });
        await expect(link).toHaveAttribute("href", new RegExp(`^https://example.com/${of}-rules`));
        await link.click({ trial: true });
    };
    await openCommunityDetails(b, communityId);
    await expectLinks("community", /^Rules/);
    await b.page.goto(`/community/${communityId}`);
    await channelRow(b, "library").first().click();
    await openGroupDetails(b);
    // a phone's channel details show the rules too
    await expectLinks("channel", desktop ? /^1 rule\b/ : undefined);
});

test("people are let into a private community by an invite or by its link while that's on, and are listed in it", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { a, b, nameA, nameB } = pair;
    const { page } = owner;
    const mobile = owner.tree === "mobile";
    const name = unique("by invite");
    const communityId = await createCommunity(owner, name, { public: false });
    const elsewhere = unique("shared to");
    const elsewhereId = await createPrivateGroup(owner, elsewhere, []);
    const join = (user: User) =>
        user.page.getByRole("button", { name: "Join community", exact: true });
    const openInvite = async () => {
        await openCommunityDetails(owner, communityId);
        await page
            .getByRole("button", { name: mobile ? /^Invite and share/ : "Invite & share" })
            .click();
    };

    await openInvite();
    if (mobile) await page.getByRole("tab", { name: "People" }).click();
    await page
        .getByPlaceholder(mobile ? "Search name or @username" : "Search people by name or @handle")
        .fill(nameB);
    if (mobile) await page.getByRole("checkbox", { name: new RegExp(nameB) }).click();
    else {
        await page
            .getByRole("dialog")
            .getByRole("button", { name: new RegExp(`^${nameB}`) })
            .click();
    }
    await page.getByRole("button", { name: /^Send invites?$/ }).click();
    await expect(page.getByText(/^(Invite sent|1 invite sent)/).first()).toBeVisible();
    await joinCommunity(b, communityId, name);

    // the link, for someone who wasn't invited
    const openLink = async () => {
        await openInvite();
        await page.getByRole("tab", { name: mobile ? "Invite link" : "Share link" }).click();
    };
    await openLink();
    const share = page.getByRole("switch", {
        name: mobile ? "Share via link" : "Enable sharing via link",
    });
    const copyLink = page.getByRole("button", { name: "Copy link", exact: true });
    await expect(copyLink).toHaveCount(0);
    await share.click();
    const link = await copied(owner, () => copyLink.click());
    expect(link).toContain(communityId);
    // a phone's Share hands it to the browser or the system
    if (!mobile) await shareLinkToChat(owner, elsewhere);
    await a.page.goto(link);
    await expect(join(a).first()).toBeVisible();
    await share.click();
    await expect(copyLink).toHaveCount(0);
    await expect(async () => {
        await a.page.goto(link);
        await expect(a.page.getByText("No access", { exact: true })).toBeVisible({
            timeout: 10_000,
        });
    }).toPass({ timeout: 60_000 });
    await openLink();
    await expect(share).not.toBeChecked();
    await share.click();
    await a.page.goto(await copied(owner, () => copyLink.click()));
    await join(a).last().click();
    await expect(join(a)).toHaveCount(0);

    // both are members, and searching them leaves the one searched for
    const within = mobile ? page : page.getByRole("dialog");
    const row = (username: string) =>
        within.getByRole("button", { name: new RegExp(username) }).first();
    await expect(async () => {
        await openCommunityDetails(owner, communityId);
        await page.getByRole("button", { name: /^Members/ }).click();
        await expect(row(nameA)).toBeVisible({ timeout: 5_000 });
        await expect(row(nameB)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await page.getByPlaceholder("Search members").fill(nameB);
    await expect(row(nameA)).toHaveCount(0);
    await expect(row(nameB)).toBeVisible();
    if (!mobile) {
        await openGroup(owner, elsewhereId);
        await expectMessage(owner, communityId);
    }
});

test("a community's user group can be made, mentioned in its channels, renamed and deleted", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b, nameB } = pair;
    const { page } = owner;
    const mobile = owner.tree === "mobile";
    const name = unique("user groups");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    const stamp = Date.now().toString(36);
    const [made, renamed] = [`devs_${stamp}`, `crew_${stamp}`];
    const openGroups = async () => {
        await openCommunityDetails(owner, communityId);
        await page.getByRole("button", { name: /^User groups/ }).click();
    };
    const nameBox = page.getByPlaceholder(mobile ? "name" : "e.g. Developers", { exact: true });
    // not a channel's row, or a mention in it, which have the group's name too
    const row = (group: string) =>
        mobile
            ? page.getByRole("button", { name: new RegExp(`^@?\\s*${group}\\s*1 member`) })
            : page.getByRole("dialog").getByRole("button", { name: new RegExp(`@?${group}`) });

    await openGroups();
    await page.getByRole("button", { name: "New user group" }).click();
    await nameBox.fill(made);
    await page
        .getByPlaceholder(
            mobile ? "Search the community's members" : "Add people by name or @handle",
        )
        .fill(nameB);
    await page.getByRole(mobile ? "checkbox" : "option", { name: new RegExp(nameB) }).click();
    await page.getByRole("button", { name: "Create user group" }).click();
    await expect(nameBox).toHaveCount(0);

    // mentioned, in the community's channel
    await expect(async () => {
        await page.goto(`/community/${communityId}`);
        await channelRow(owner, "general").first().click({ timeout: 5_000 });
        await composer(owner).fill("");
        await composer(owner).pressSequentially(`@${made.slice(0, 6)}`);
        await page
            .getByRole("listbox", { name: "People to mention" })
            .getByRole("option", { name: new RegExp(made) })
            .click({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    const text = unique("all of you");
    await composer(owner).pressSequentially(text);
    await composer(owner).press("Enter");
    if (mobile) await page.getByRole("button", { name: "Send message" }).click();
    await b.page.goto(`/community/${communityId}`);
    await channelRow(b, "general").first().click();
    await expectMessage(b, text);
    await expect(messageRow(b, text)).toContainText(`@${made}`);

    await openGroups();
    if (mobile) await row(made).click();
    else {
        await page.getByPlaceholder("Search user groups").fill("nothing like it");
        await expect(row(made)).toHaveCount(0);
        await page.getByPlaceholder("Search user groups").fill(made);
        await row(made).first().hover();
        await row(made).first().getByRole("button").last().click();
        await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
    }
    await nameBox.fill(renamed);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(nameBox).toHaveCount(0);
    await expect(async () => {
        await openGroups();
        await expect(row(renamed).first()).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });

    if (mobile) {
        await row(renamed).click();
        await page.getByRole("button", { name: "Delete user group" }).click();
    } else {
        await row(renamed).first().hover();
        await row(renamed).first().getByRole("button").last().click();
        await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    }
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(async () => {
        await openGroups();
        await expect(page.getByRole("button", { name: "New user group" })).toBeVisible({
            timeout: 5_000,
        });
        await expect(row(renamed)).toHaveCount(0, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("the name someone goes by in a community, set in their settings, is on their messages there", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const { page } = b;
    const name = unique("known here as");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    const captain = unique("Captain");

    const saved = page.waitForResponse((r) =>
        Boolean(r.request().postDataBuffer()?.includes("set_member_display_name")),
    );
    if (b.tree === "desktop") {
        await page.getByRole("button", { name: new RegExp(`@${b.username}$`) }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByRole("button", { name: "Communities", exact: true }).click();
        await dialog.getByRole("button", { name: new RegExp(`^${name}`) }).click();
        await dialog.getByRole("textbox").last().fill(captain);
        await dialog.getByRole("textbox").last().press("Enter");
    } else {
        await page.goto("/profile_summary");
        await page.getByRole("button", { name: /^Communities/ }).click();
        await page
            .getByRole("button", { name: new RegExp(name) })
            .last()
            .click();
        await page.getByRole("textbox", { name: "Your name in this community" }).fill(captain);
        await page.getByRole("button", { name: "Save", exact: true }).click();
    }
    await saved;

    await page.goto(`/community/${communityId}`);
    await channelRow(b, "general").first().click();
    const text = unique("ahoy");
    await sendText(b, text);
    await owner.page.goto(`/community/${communityId}`);
    await channelRow(owner, "general").first().click();
    await expectMessage(owner, text);
    await expect(owner.page.getByRole("button", { name: captain }).first()).toBeVisible();
});

test("a community with something unread is marked in the list of communities, until all of it is marked read", async ({
    users,
    pair,
}) => {
    // whoever makes a community isn't muted in it, as someone who joins one is
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const { page } = owner;
    const name = unique("unread");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);
    // a community for the owner to have open meanwhile: the open channel's messages are read
    const elsewhereId = await createCommunity(owner, unique("open meanwhile"));
    const mobile = owner.tree === "mobile";
    const pin = page.getByRole("button", { name: new RegExp(`^${name}`) }).first();
    const markRead = page.getByRole("menuitem", { name: /^Mark all (as )?read$/ });
    // the web marks its pin with a dot that has no name, so there it's its menu that tells
    const unread = mobile
        ? page.getByRole("button", { name: new RegExp(`^${name}, .*(unread|new)`) })
        : markRead;
    const openElsewhere = async () => {
        await page.goto(`/community/${elsewhereId}`);
        if (mobile) return;
        await pin.click({ button: "right", timeout: 10_000 });
        await expect(page.getByRole("menuitem").first()).toBeVisible({ timeout: 5_000 });
    };
    const tab = page.getByRole("tab", { name: /^Communities, / });

    await channelRow(b, "general").first().click();
    await sendText(b, unique("something new"));
    await expect(async () => {
        await openElsewhere();
        await expect(unread.first()).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 90_000 });
    if (mobile) {
        await expect(tab).toBeVisible();
        await openCommunityMenu(owner, communityId);
    }
    await markRead.click();
    await expect(async () => {
        await openElsewhere();
        await expect(channelRow(owner, "general").first()).toBeVisible({ timeout: 10_000 });
        await expect(unread).toHaveCount(0, { timeout: 5_000 });
        await expect(tab).toHaveCount(0, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test(
    "a community's Threads row counts replies in a muted channel",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const owner = await users.signedIn("owner", { diamond: true });
        const { b } = pair;
        const { page } = owner;
        const name = unique("muted threads");
        const communityId = await createCommunity(owner, name);
        await createChannel(owner, communityId, "elsewhere");
        await joinCommunity(b, communityId, name);
        await page.goto(`/community/${communityId}`);
        await channelRow(owner, "general").first().click();
        const text = unique("ask me");
        await sendText(owner, text);
        await expectConfirmed(owner, text);
        await chatMenuItem(owner, "Mute notifications");
        await channelRow(owner, "elsewhere").first().click();

        await channelRow(b, "general").first().click();
        await expectMessage(b, text);
        await messageAction(b, text, "thread");
        const reply = unique("asking");
        const thread = b.page.getByRole("textbox", { name: /^Reply to/ });
        await thread.fill(reply);
        await thread.press("Enter");
        await expect(async () => {
            await page.goto(`/community/${communityId}`);
            await channelRow(owner, "elsewhere").first().click({ timeout: 5_000 });
            await expect(
                page.getByRole("button", { name: /^(Threads|Thread replies)\s*1/ }),
            ).toBeVisible({ timeout: 10_000 });
        }).toPass({ timeout: 90_000 });
    },
);

test("the order someone drags their communities into is kept", async ({ users }) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { page } = owner;
    const names = [unique("first"), unique("second")];
    const ids = [await createCommunity(owner, names[0]), await createCommunity(owner, names[1])];
    const list = page.getByRole("button", {
        name: new RegExp(`^(${names.join("|")})(,.*)?$`),
    });
    const show = async () => {
        await page.goto(`/community/${ids[0]}`);
        await expect(list).toHaveCount(2, { timeout: 10_000 });
    };
    await show();
    const after = (await list.last().getAttribute("aria-label"))!;

    const saved = page.waitForResponse((r) =>
        Boolean(r.request().postDataBuffer()?.includes("set_community_indexes")),
    );
    // the web drags the community itself, a phone the grip of its row in the sheet
    let held = list.last();
    if (owner.tree === "mobile") {
        await page.getByRole("button", { name: "Expand communities" }).click();
        held = page.getByRole("button", { name: `Move ${after} up` });
    }
    await held.hover();
    const { x, y, width, height } = (await held.boundingBox())!;
    await page.mouse.down();
    await page.mouse.move(x + width / 2, y + height / 2 - 70, { steps: 10 });
    await page.mouse.up();
    await saved;
    await expect(async () => {
        await show();
        await expect(list.first()).toHaveAttribute("aria-label", after, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("Explore can be filtered by language, and marks a community that's verified, as its page does", async ({
    users,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    // their own person: the languages picked stay picked
    const { page, tree } = await users.signedIn("reader");
    const stamp = unique("").trim();
    const [english, french] = [`english ${stamp}`, `french ${stamp}`];
    const englishId = await createCommunity(owner, english);
    await createCommunity(owner, french, { language: "fr" });
    const card = (name: string) => page.getByRole("button", { name: new RegExp(name) }).first();

    setVerified("community", englishId, english);
    const search = page.getByPlaceholder(
        tree === "desktop" ? "Search by name or description" : "Search communities",
    );
    await expect(async () => {
        await page.goto("/communities");
        await search.fill(stamp);
        await expect(card(english)).toBeVisible({ timeout: 10_000 });
        await expect(card(french)).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    if (tree === "mobile")
        await expect(card(english).getByRole("img", { name: "Verified" })).toBeVisible();

    if (tree === "desktop") {
        await page.getByRole("button", { name: "Any language" }).click();
        await page.getByRole("option", { name: /French|Français/ }).click();
        await page.keyboard.press("Escape");
    } else {
        await page.getByRole("button", { name: "Filter by language" }).click();
        await page.getByRole("checkbox", { name: /Français/ }).click();
        await page.getByRole("button", { name: /^Show / }).click();
    }
    await expect(card(english)).toHaveCount(0);
    await expect(card(french)).toBeVisible();

    await owner.page.goto(`/community/${englishId}`);
    await expect(owner.page.getByRole("img", { name: "Verified" }).first()).toBeVisible();
});

test("a community its owner deletes, typing its name, is gone from its members", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const { page } = owner;
    const name = unique("deleting");
    const communityId = await createCommunity(owner, name);
    await joinCommunity(b, communityId, name);

    await openCommunityDetails(owner, communityId);
    await page.getByRole("button", { name: "Delete community" }).click();
    const confirm = page
        .getByRole("dialog")
        .last()
        .getByRole("button", { name: "Delete", exact: true });
    await expect(confirm).toBeDisabled();
    await page.getByPlaceholder(name).fill(name);
    await confirm.click();

    await expect(async () => {
        await b.page.goto("/communities");
        await expect(
            b.page.getByPlaceholder(
                b.tree === "desktop" ? "Search by name or description" : "Search communities",
            ),
        ).toBeVisible({ timeout: 10_000 });
        const there = await b.page.evaluate(
            async (communityId) =>
                (await window.__ocTest!.client.getCommunitySummary({
                    kind: "community",
                    communityId,
                })) !== undefined,
            communityId,
        );
        expect(there).toBe(false);
    }).toPass({ timeout: 90_000 });
    await expect(b.page.getByRole("button", { name: new RegExp(`^${name}`) })).toHaveCount(0);
});

test(
    "someone without Diamond who asks to create a community is offered it",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { page } = pair.b;
        await page.goto("/communities");
        await page.getByRole("button", { name: "create your own community" }).click();
        await expect(page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
        await expect(page.getByPlaceholder("Community name")).toHaveCount(0);
    },
);
