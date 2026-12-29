import { installBot } from "../fixtures/bots";
import { chatMenuItem, openChatMenu } from "../fixtures/chatMenu";
import { createCommunity, joinCommunity } from "../fixtures/communities";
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
} from "../fixtures/messages";
import {
    createGroupWithRules,
    createPrivateGroup,
    createPublicGroup,
    groupMemberRow,
    groupOfTwo,
    openGroupDetails,
    setGroupDescription,
    setGroupRules,
} from "../fixtures/groups";
import { setPermission } from "../fixtures/permissions";
import { followLink, openGroup } from "../fixtures/routes";
import { expect, test } from "../fixtures/pair";
import { freshUsername, signUp, userIdOf, type User } from "../fixtures/users";
import { registerWebhook } from "../fixtures/webhooks";
import { setVerified } from "../replica/replica.mjs";

test("someone invited to a private group joins it, and the members see what they send", async ({
    users,
}) => {
    const [owner, guest] = await Promise.all([users.signedIn("owner"), users.signedIn("guest")]);
    const guestId = await userIdOf(guest);
    const groupId = await createPrivateGroup(owner, `e2e ${Date.now().toString(36)}`, [guestId!]);

    await openGroup(guest, groupId);
    await guest.page.getByRole("button", { name: /^Join/ }).first().click();
    const text = `joined ${Date.now().toString(36)}`;
    await sendText(guest, text);

    await openGroup(owner, groupId);
    await expectMessage(owner, text);
});

// #11124: nothing else tells someone who isn't in the group about a message sent to it
test("a message sent while someone previews a public group shows without a reload", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b: guest } = pair;
    const name = `e2e ${Date.now().toString(36)}`;
    const groupId = await createPublicGroup(owner, name, undefined, true);
    await openGroup(owner, groupId);
    const before = `before ${Date.now().toString(36)}`;
    await sendText(owner, before);
    await expectConfirmed(owner, before);

    await openGroup(guest, groupId);
    await expectMessage(guest, before);
    await expect(guest.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();

    const during = `during ${Date.now().toString(36)}`;
    await sendText(owner, during);
    await expectMessage(guest, during);
});

// #10579 invariant 1: a member who loads a group they belong to sees it as a member, never as a
// preview. A group joined just before a reload may not be in the cached chat list the page starts
// from, so the page previews it while the chat list's updates bring it in. The race is forced: the
// updates are kept from the page until it reloads, then held until it has asked for the preview,
// whose answer is held until they're in.
test("a group joined just before a reload opens as a member, not a preview", async ({ users }) => {
    const [owner, guest] = await Promise.all([users.signedIn("owner"), users.signedIn("guest")]);
    const guestId = await userIdOf(guest);

    let reloading = false;
    let releaseUpdates!: () => void;
    const updatesReleased = new Promise<void>((resolve) => (releaseUpdates = resolve));
    let releasePreview!: () => void;
    const previewReleased = new Promise<void>((resolve) => (releasePreview = resolve));
    let held = 0;
    await guest.context.route("**/canister/**", async (route) => {
        const body = route.request().postDataBuffer();
        if (body?.includes("updates_msgpack")) {
            if (!reloading) return route.abort();
            await updatesReleased;
        } else if (reloading && body?.includes("public_summary")) {
            held++;
            await previewReleased;
        }
        await route.continue();
    });
    const groupId = await groupOfTwo(owner, guest, guestId!, `e2e ${Date.now().toString(36)}`);

    // Keeps the app's last call to open the chat the URL names, so the test can wait for it
    await guest.page.addInitScript(() => {
        let hook: Window["__ocTest"];
        Object.defineProperty(window, "__ocTest", {
            get: () => hook,
            set: (value: NonNullable<Window["__ocTest"]>) => {
                hook = value;
                const select = value.client.setSelectedChat.bind(value.client);
                value.client.setSelectedChat = (...args) =>
                    (window.__ocSelecting = select(...args));
            },
        });
    });
    reloading = true;
    await openGroup(guest, groupId);
    await expect.poll(() => held).toBeGreaterThan(0);
    releaseUpdates();

    // the chat list's updates have brought the group in, with the guest a member. The loading
    // skeleton's composer, which is inert, is there before they have
    const composer = guest.page
        .getByRole("textbox", { name: /message/i })
        .and(guest.page.locator(":not([inert] *)"));
    await expect(composer).toBeVisible();
    releasePreview();
    await guest.page.evaluate(() => window.__ocSelecting);

    const previewing = await guest.page.evaluate(
        (groupId) => window.__ocTest!.client.isPreviewing({ kind: "group_chat", groupId }),
        groupId,
    );
    expect(previewing).toBe(false);
    await expect(composer).toBeVisible();
});

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * The chat list's row for the group named `name`: its name first (after "Private"), so not
 * OpenChatBot's row, whose invite message names the group.
 */
function chatRow(user: User, name: string) {
    return user.page.getByRole("button", { name: new RegExp(`^(Private )?${name}`) });
}

// #11094 invariant 1: the group's rules come with its details, which are held back here
test(
    "saving in Manage before the group's rules load leaves them as they were",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner");
        const { page } = owner;
        const name = unique("slow rules");
        const description = `${name}, edited`;
        const groupId = await createGroupWithRules(owner, name, "Be kind.");
        const dialog = page.getByRole("dialog");
        const rules = dialog.getByPlaceholder("Anything members should know before they join");
        const about = dialog.getByPlaceholder("Tell people what your group is about");
        const openRules = () => dialog.getByRole("button", { name: "Rules", exact: true }).click();

        let releaseDetails!: () => void;
        const detailsReleased = new Promise<void>((resolve) => (releaseDetails = resolve));
        await owner.context.route(`**/canister/${groupId}/**`, async (route) => {
            if (route.request().postDataBuffer()?.includes("selected_initial")) {
                await detailsReleased;
            }
            await route.continue();
        });
        await openGroup(owner, groupId);
        await openGroupDetails(owner);
        await openRules();
        await expect(dialog.getByRole("status", { name: /^Loading/ })).toBeVisible();
        await expect(dialog.getByRole("switch", { name: /^Enable rules/ })).toHaveCount(0);
        await dialog.getByRole("button", { name: "Overview", exact: true }).click();
        await about.fill(description);
        await dialog.getByRole("button", { name: "Save changes" }).click();
        await expect(dialog.getByRole("button", { name: "Discard changes" })).toHaveCount(0);

        // they come in to the dialog still open
        releaseDetails();
        await openRules();
        await expect(rules).toHaveValue("Be kind.");

        // a page just loaded can open on what it had cached, from before the save
        await expect(async () => {
            await openGroup(owner, groupId);
            await openGroupDetails(owner);
            await expect(about).toHaveValue(description, { timeout: 5_000 });
            await openRules();
            await expect(rules).toHaveValue("Be kind.", { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    },
);

const MEMBER = 1;
const ADMIN = 3;

// #11100 invariant 1: rules another admin changes while Manage is open are the ones it shows and
// saves against, and the owner's other edits stay
test(
    "rules another admin changes while Manage is open replace the ones it shows",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const [owner, admin] = await Promise.all([
            users.signedIn("owner"),
            users.signedIn("admin"),
        ]);
        const { page } = owner;
        const name = unique("newer rules");
        const description = `${name}, edited`;
        const adminId = (await userIdOf(admin))!;
        const groupId = await groupOfTwo(owner, admin, adminId, name);
        const promoted = await page.evaluate(
            ({ groupId, adminId, ADMIN, MEMBER }) =>
                window.__ocTest!.client.changeRole(
                    { kind: "group_chat", groupId },
                    adminId,
                    ADMIN,
                    MEMBER,
                ),
            { groupId, adminId, ADMIN, MEMBER },
        );
        expect(promoted).toBe(true);
        await setGroupRules(admin, groupId, "Be kind.");

        const dialog = page.getByRole("dialog");
        const rules = dialog.getByPlaceholder("Anything members should know before they join");
        const about = dialog.getByPlaceholder("Tell people what your group is about");
        const openRules = () => dialog.getByRole("button", { name: "Rules", exact: true }).click();

        await openGroup(owner, groupId);
        await openGroupDetails(owner);
        await about.fill(description);
        await openRules();
        // the other admin's rules come with a later sync of the chats
        await expect(rules).toHaveValue("Be kind.", { timeout: 60_000 });
        await setGroupRules(admin, groupId, "Be kind. Be brief.");
        await expect(rules).toHaveValue("Be kind. Be brief.", { timeout: 60_000 });

        // the rules it showed before are now a change to save
        await rules.fill("Be kind.");
        await dialog.getByRole("button", { name: "Save changes" }).click();
        await expect(dialog.getByRole("button", { name: "Discard changes" })).toHaveCount(0);
        await expect(rules).toHaveValue("Be kind.");

        // a page just loaded can open on what it had cached, from before the save
        await expect(async () => {
            await openGroup(owner, groupId);
            await openGroupDetails(owner);
            await expect(about).toHaveValue(description, { timeout: 5_000 });
            await openRules();
            await expect(rules).toHaveValue("Be kind.", { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    },
);

// #10819 invariants 1 and 3: a photo goes only when it's removed, and a new group's permissions
// show as the defaults
test(
    "a group's photo set in Manage stays until it's removed there",
    { tag: "@desktop-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner");
        const { page } = owner;
        const name = unique("photo");
        // with the permissions the app's own Create starts with
        const groupId = await createPrivateGroup(owner, name, [], { mentionAllMembers: ADMIN });
        const dialog = page.getByRole("dialog");
        const about = dialog.getByPlaceholder("Tell people what your group is about");
        const removePhoto = dialog.getByRole("button", { name: "Remove photo", exact: true });
        const discard = dialog.getByRole("button", { name: "Discard changes" });
        const pickPhoto = async () => {
            await dialog.locator('input[type="file"]').setInputFiles(PHOTO);
            const crop = page.getByRole("dialog", { name: "Crop image" });
            await crop.getByRole("button", { name: "Apply", exact: true }).click();
            await expect(crop).toHaveCount(0);
            await expect(discard).toBeVisible();
        };
        const save = async (description: string) => {
            await about.fill(description);
            await dialog.getByRole("button", { name: "Save changes" }).click();
            await expect(discard).toHaveCount(0);
        };
        // a page just loaded can open on what it had cached, from before the save
        const expectSaved = (description: string, photos: number) =>
            expect(async () => {
                await openGroup(owner, groupId);
                await openGroupDetails(owner);
                await expect(about).toHaveValue(description, { timeout: 5_000 });
                await expect(removePhoto).toHaveCount(photos, { timeout: 5_000 });
            }).toPass({ timeout: 60_000 });

        await openGroup(owner, groupId);
        await openGroupDetails(owner);
        await dialog.getByRole("button", { name: "Permissions", exact: true }).click();
        await expect(dialog.getByText("Who can do what", { exact: true })).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Reset to defaults" })).toHaveCount(0);
        await dialog.getByRole("button", { name: "Overview", exact: true }).click();

        await pickPhoto();
        await save(`${name}, with a photo`);
        // another picked and given up leaves the one saved, which the next save doesn't remove
        await pickPhoto();
        await discard.click();
        await save(`${name}, still with a photo`);
        await expectSaved(`${name}, still with a photo`, 1);

        await removePhoto.click();
        await save(`${name}, without a photo`);
        await expectSaved(`${name}, without a photo`, 0);
    },
);

test("someone who leaves a group is gone from it, and from its members", async ({ pair }) => {
    const { a, b, idB } = pair;
    const name = unique("leaving");
    const groupId = await groupOfTwo(a, b, idB, name);
    // A's page has both members before B leaves: until B's join reaches it, it has one too
    await openGroup(a, groupId);
    await expect(a.page.getByText(/\b2 members\b/)).toBeVisible();

    if (b.tree === "desktop") {
        await b.page.getByRole("main").getByRole("button", { name: "More options" }).click();
        await b.page.getByRole("menuitem", { name: "Leave group" }).click();
        await b.page.getByRole("dialog").getByRole("button", { name: "Leave group" }).click();
    } else {
        await openGroupDetails(b);
        await b.page.getByRole("button", { name: "Leave group" }).click();
    }

    // the header counts the members (a timeline line wouldn't show: a join and a leave close together
    // cancel out, in every tree). B's page is left alone meanwhile: a phone's Leave waits out an Undo
    await expect(a.page.getByText(/\b1 member\b/)).toBeVisible({ timeout: 60_000 });

    await b.page.goto("/");
    await expect(b.page.getByRole("button", { name: /^OpenChatBot \d/ })).toBeVisible();
    await expect(chatRow(b, name)).toHaveCount(0);
});

// #11206 invariant 2
// #11308 invariant 1: B is removed within seconds of joining, before a sync has the group
test("someone removed from the group they have open is taken out of it", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("removing"));
    await expect(b.page).toHaveURL(new RegExp(groupId));

    const outcome = await a.page.evaluate(
        ({ groupId, userId }) =>
            window.__ocTest!.client.removeMember({ kind: "group_chat", groupId }, userId),
        { groupId, userId: idB },
    );
    expect(outcome.kind).toBe("success");

    await expect(b.page).not.toHaveURL(new RegExp(groupId), { timeout: 60_000 });
    await expect(b.page.getByRole("textbox", { name: /message/i })).toHaveCount(0);
});

// #11223 invariant 1: a member's row opens their profile card
test("a member clicked in a group's members list opens their profile", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("members"));
    await openGroup(a, groupId);

    await (await groupMemberRow(a, nameB)).click();

    // their card: who they are, and the way to message them
    const card = a.page
        .getByRole("dialog")
        .filter({ has: a.page.getByRole("button", { name: "Message", exact: true }) });
    await expect(card).toContainText(nameB);
});

test("a group its owner deletes is gone from its members' chats", async ({ pair }) => {
    const { a, b, idB } = pair;
    const name = unique("deleting");
    const groupId = await groupOfTwo(a, b, idB, name);
    // B's list has it before it's deleted: one that hasn't loaded yet doesn't show it either
    await b.page.goto("/");
    await expect(chatRow(b, name)).toBeVisible({ timeout: 60_000 });

    await openGroup(a, groupId);
    await openGroupDetails(a);
    await a.page.getByRole("button", { name: "Delete group" }).click();
    await a.page.getByPlaceholder(name).fill(name);
    await a.page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();

    // A's page is left alone: a phone's Delete waits out an Undo
    await expect(chatRow(b, name)).toHaveCount(0, { timeout: 60_000 });
});

test("a group's new name reaches its members", async ({ pair }) => {
    const { a, b, idB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("old name"));
    const renamed = unique("new name");
    await openGroup(a, groupId);

    await openGroupDetails(a);
    if (a.tree === "desktop") {
        // its name box has no name of its own: it's Overview's first
        await a.page.getByRole("dialog").getByRole("textbox").first().fill(renamed);
        await a.page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
    } else {
        await a.page.getByRole("button", { name: "Edit group" }).click();
        await a.page.getByRole("textbox", { name: "Name" }).fill(renamed);
        await a.page.getByRole("button", { name: "Save changes" }).click();
    }

    await openGroup(b, groupId);
    await expect(b.page.getByText(renamed).first()).toBeVisible();
});

test("a group made in the app reaches the person invited to it", async ({ pair }) => {
    const { a, b, nameB } = pair;
    const name = unique("made here");
    await a.page.goto("/");

    if (a.tree === "desktop") {
        await a.page.getByRole("button", { name: "More options" }).first().click();
        await a.page.getByRole("menuitem", { name: "Create new group" }).click();
        await a.page.getByPlaceholder("Group name").fill(name);
        await a.page.getByRole("dialog").getByRole("tab", { name: "Invite" }).click();
        await a.page.getByPlaceholder("Search people by name or @handle").fill(nameB);
        await a.page
            .getByRole("dialog")
            .getByRole("button", { name: new RegExp(`^${nameB}`) })
            .click();
        await expect(a.page.getByRole("dialog")).toContainText(/Invited\s*·\s*1/i);
        await a.page.getByRole("button", { name: "Create group" }).click();
    } else {
        await a.page.getByRole("button", { name: "Chats options" }).click();
        await a.page.getByRole("menuitem", { name: "New group" }).click();
        await a.page.getByPlaceholder("Search name or @username").fill(nameB);
        // not a chat under the screen, which can have the name in its last message
        await a.page.getByRole("checkbox", { name: nameB }).click();
        await a.page.getByRole("button", { name: "Next" }).click();
        await a.page.getByPlaceholder("Group name").fill(name);
        await a.page.getByRole("button", { name: "Create group" }).click();
    }

    // an invite comes as OpenChatBot's message, naming the group
    await b.page.goto("/");
    await expect(b.page.getByRole("button", { name: /^OpenChatBot \d/ })).toContainText(name);

    // #11235: only admins can use @everyone in it. Found by its name: desktop opens another chat at
    // "/", which can be an older group, until this one is made
    await expect
        .poll(() =>
            a.page.evaluate(() => {
                const groupId = /\/group\/([^/?]+)/.exec(window.location.pathname)?.[1];
                if (groupId === undefined) return undefined;
                const chat = window.__ocTest!.client.lookupChatSummary({
                    kind: "group_chat",
                    groupId,
                });
                return { name: chat?.name, everyone: chat?.permissions?.mentionAllMembers };
            }),
        )
        .toEqual({ name, everyone: ADMIN });
});

/** Presses Create group, for the group named `name` made in the app, and returns its id. */
async function createStartedGroup({ page, tree }: User, name: string): Promise<string> {
    await page.getByRole("button", { name: "Create group" }).click();
    // desktop opens another chat at "/", which can be an older group, until this one is made
    await expect(
        tree === "mobile"
            ? page.getByRole("button", { name: "Group details" })
            : page.getByRole("main").getByRole("button", { name: "Manage group" }),
    ).toContainText(name);
    return /\/group\/([^/?]+)/.exec(page.url())![1];
}

test("a group can be made open to anyone, and closed again once its owner says they mean to", async ({
    pair,
}) => {
    const { a, b } = pair;
    const { page } = a;
    const mobile = a.tree === "mobile";
    const name = unique("open first");
    await page.goto("/");
    if (mobile) {
        await page.getByRole("button", { name: "Chats options" }).click();
        await page.getByRole("menuitem", { name: "New group" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByPlaceholder("Group name").fill(name);
        await page.getByRole("switch", { name: /^Public group/ }).click();
    } else {
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Create new group" }).click();
        await page.getByPlaceholder("Group name").fill(name);
        await page.getByRole("dialog").getByRole("switch", { name: "Public group" }).click();
    }
    const groupId = await createStartedGroup(a, name);
    await openGroup(b, groupId);
    await expect(b.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();

    await openGroupDetails(a);
    if (mobile) await page.getByRole("button", { name: "Edit group" }).click();
    await page.getByRole("switch", { name: /^Public group/ }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
        page.getByText("Do you definitely want to make this group private?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Yes please", exact: true }).click();
    await expect(async () => {
        await openGroup(b, groupId);
        await expect(
            b.page.getByText(mobile ? "No access" : "Page not found", { exact: true }),
        ).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
});

test("a group made in the app has the settings it's given, which its member sees, and can be opened up later", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const { page } = a;
    const mobile = a.tree === "mobile";
    const name = unique("all set");
    const about = `${name}, for a few of us`;
    test.setTimeout(300_000);
    const [first, early, late] = ["hello", "before you came", "now you're here"].map(unique);

    await page.goto("/");
    if (mobile) {
        await page.getByRole("button", { name: "Chats options" }).click();
        await page.getByRole("menuitem", { name: "New group" }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByPlaceholder("Group name").fill(name);
        await page.getByRole("textbox", { name: "Description" }).fill(about);
        // on unless it's switched off
        await page.getByRole("switch", { name: /^Message history/ }).click();
        await page.getByRole("switch", { name: "Disappearing messages" }).click();
        await page.getByRole("button", { name: /^Rules/ }).click();
        await page.getByRole("switch", { name: "Enable rules" }).click();
        await page.getByRole("textbox", { name: "Rules" }).fill("Be kind.");
        await page.getByRole("button", { name: "Done" }).click();
        await page.getByRole("button", { name: /^Permissions/ }).click();
        await setPermission(a, "Pin messages", "everyone");
        await page.getByRole("button", { name: "Done" }).click();
    } else {
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Create new group" }).click();
        const dialog = page.getByRole("dialog");
        await dialog.getByPlaceholder("Group name").fill(name);
        await dialog.getByPlaceholder("Tell people what your group is about").fill(about);
        await dialog.getByRole("button", { name: "More options" }).click();
        // off unless it's switched on
        await expect(
            dialog.getByRole("switch", { name: "Visible chat history" }),
        ).not.toBeChecked();
        await dialog.getByRole("switch", { name: "Disappearing messages" }).click();
        await dialog.getByRole("tab", { name: "Rules" }).click();
        await dialog.getByRole("switch", { name: "Enable rules" }).click();
        await dialog
            .getByPlaceholder("Anything members should know before they join")
            .fill("Be kind.");
        await dialog.getByRole("tab", { name: "Permissions" }).click();
        await setPermission(a, "Pin messages", "everyone");
    }
    const groupId = await createStartedGroup(a, name);
    // its owner is asked to agree to the rules too, once they've loaded
    const accept = page
        .getByRole("dialog", { name: "Chat rules" })
        .getByRole("button", { name: "Accept", exact: true });
    for (const text of [first, early]) {
        await sendText(a, text);
        const sent = page.getByRole("group").filter({ hasText: text });
        await expect(accept.or(sent).first()).toBeVisible();
        if (await accept.isVisible()) await accept.click();
        await expectConfirmed(a, text);
    }
    await expect(messageRow(a, early)).toContainText(/\d+[dh] left/);

    // the member agrees to its rules, and has only what's sent from their invite on
    const invited = await page.evaluate(
        ({ groupId, idB }) =>
            window.__ocTest!.client.inviteUsers({ kind: "group_chat", groupId }, [idB]),
        { groupId, idB },
    );
    expect(invited).toBe(true);
    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: /^Join/ }).first().click();
    await b.page.getByRole("button", { name: "Agree and join", exact: true }).click();
    await expect(composer(b)).toBeVisible();
    await openGroup(a, groupId);
    await sendText(a, late);
    await expectMessage(b, late);
    await expect(b.page.getByRole("group").filter({ hasText: early })).toHaveCount(0);
    // admins alone could by default. On a phone the app then goes back over the menu's entry in the
    // history, which would abort the next load (closeSheet)
    const layer = () => b.page.evaluate((): number => history.state?.layer ?? 0);
    const under = await layer();
    await messageAction(b, late, "pin");
    await expect.poll(layer).toBe(under);

    const seen = b.tree === "mobile" ? b.page : b.page.getByRole("dialog");
    await openGroup(b, groupId);
    await openGroupDetails(b);
    await expect(seen.getByText(about)).toBeVisible();
    if (mobile) {
        await expect(seen.getByText(/^Private group/).first()).toBeVisible();
        await expect(seen.getByText("Hidden from new members")).toBeVisible();
        await expect(seen.getByText("Be kind.")).toBeVisible();
        await expect(seen.getByText(/^Disappearing messages\s*(?!.*Off)/).first()).toBeVisible();
    } else {
        await expect(seen.getByText(/Private/).first()).toBeVisible();
        await expect(seen.getByText(/only see messages from when they join/)).toBeVisible();
        await expect(seen.getByText(/^Messages disappear after/)).toBeVisible();
        await seen.getByRole("button", { name: "Rules" }).click();
        await expect(seen.getByText("Be kind.")).toBeVisible();
    }

    // its owner opens it to anyone, once they've said they mean to, and stops the messages going
    await openGroup(a, groupId);
    await openGroupDetails(a);
    if (mobile) await page.getByRole("button", { name: "Edit group" }).click();
    // the phone's page before it has the second one too
    await page.getByRole("switch", { name: /^Public group/ }).click();
    await page.getByRole("switch", { name: "Disappearing messages" }).last().click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Do you definitely want to make this group public?")).toBeVisible();
    await page.getByRole("button", { name: "Yes please", exact: true }).click();
    await expect(async () => {
        await openGroup(b, groupId);
        await openGroupDetails(b);
        await expect(
            b.page.getByText(mobile ? /^Public group/ : /^Public: anyone can find/).first(),
        ).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    if (!mobile) await expect(b.page.getByText(/^Messages disappear after/)).toHaveCount(0);

    // and new rules, which it asks members to accept before they send again
    await openGroup(a, groupId);
    await openGroupDetails(a);
    await page.getByRole("button", { name: "Rules", exact: true }).click();
    await page
        .getByRole("textbox", {
            name: mobile ? "Rules" : "Anything members should know before they join",
        })
        .fill("Be brief.");
    await page
        .getByRole("switch", {
            name: mobile
                ? /^Ask members to accept them again/
                : "Ask members to accept the new rules",
        })
        .click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
        page.getByRole("button", { name: mobile ? /^(Save changes|Saving)/ : "Discard changes" }),
    ).toHaveCount(0);
    const text = unique("agreed");
    await openGroup(b, groupId);
    await sendText(b, text);
    const prompt = b.page.getByRole("dialog", { name: "Chat rules" });
    await expect(prompt).toContainText("Be brief.");
    await prompt.getByRole("button", { name: "Accept", exact: true }).click();
    await openGroup(a, groupId);
    await expectMessage(a, text);
    // it's from after they stopped disappearing
    await expect(messageRow(a, text)).not.toContainText(/\d+[mdh] left/);
});

// #11235 and #11215: the backend converts a group for a Diamond member only, so nobody else is
// asked to confirm a conversion that can't happen
test("someone without Diamond who asks to convert a group to a community is offered Diamond", async ({
    users,
}) => {
    const owner = await users.signedIn("owner");
    const { page } = owner;
    const groupId = await createPrivateGroup(owner, unique("to convert"), []);
    await openGroup(owner, groupId);
    await openGroupDetails(owner);
    await page.getByRole("button", { name: "Convert to community" }).click();

    await expect(page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
    // neither tree's confirm step is there
    await expect(page.getByText(/This is irreversible|This can't be undone/)).toHaveCount(0);
});

// #11222 invariants 1 to 3: the chat list's own menu marks its chats read, in Chats and in
// Favourites, and has the item only while something there is unread
test(
    "Mark all as read clears what's unread in Chats, then in Favourites, and is offered only while something is",
    { tag: "@desktop-only" },
    async ({ users }) => {
        // their own people: everything of a's is marked read, which the pair's tests would see
        const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
        const idB = (await userIdOf(b))!;
        const name = unique("unread here");
        const groupId = await groupOfTwo(a, b, idB, name);
        // a chat for a to have open meanwhile: the open chat's messages are read as they come
        const elsewhereId = await createPrivateGroup(a, unique("open meanwhile"), []);

        const menu = a.page.getByRole("button", { name: "More options" }).first();
        const markAll = a.page.getByRole("menuitem", { name: "Mark all as read" });
        const createGroup = a.page.getByRole("menuitem", { name: "Create new group" });
        // the list's Unread filter: the chats with something unread, and no others
        const unreadTab = a.page.getByRole("tab", { name: "Unread" });

        // b's message is unread in a's list, until a marks the list read
        const unreadThenMarkedRead = async (text: string) => {
            await sendText(b, text);
            await unreadTab.click();
            await expect(chatRow(a, name)).toBeVisible({ timeout: 60_000 });
            await menu.click();
            await markAll.click();
            await expect(chatRow(a, name)).toHaveCount(0);
            // and with nothing left unread the menu doesn't offer it
            await menu.click();
            await expect(createGroup).toBeVisible();
            await expect(markAll).toHaveCount(0);
            await a.page.keyboard.press("Escape");
        };

        await openGroup(a, elsewhereId);
        await unreadThenMarkedRead(unique("for chats"));

        // the same two chats as favourites, in Favourites: from inside the app, which has them
        // as favourites already
        const favourites = await a.page.evaluate(
            (groupIds) =>
                Promise.all(
                    groupIds.map((groupId) =>
                        window.__ocTest!.client.addToFavourites({ kind: "group_chat", groupId }),
                    ),
                ),
            [groupId, elsewhereId],
        );
        expect(favourites).toEqual([true, true]);
        await followLink(a, `/favourite/group/${elsewhereId}`);
        await expect(a.page).toHaveURL(new RegExp(`/favourite/group/${elsewhereId}`));
        await unreadThenMarkedRead(unique("for favourites"));
        await expect(a.page).toHaveURL(new RegExp(`/favourite/group/${elsewhereId}`));
    },
);

// a phone lists favourites under a scope of its own, and marks what the list shows
test("Mark all as read clears what's unread in the Chats tab, then in Favourites @mobile-only", async ({
    users,
}) => {
    // their own people: everything of a's is marked read
    const [a, b] = await Promise.all([users.signedIn("a"), users.signedIn("b")]);
    const { page } = a;
    const name = unique("unread here");
    const groupId = await groupOfTwo(a, b, (await userIdOf(b))!, name);
    const row = chatRow(a, name).filter({ visible: true });
    const unreadThenMarkedRead = async () => {
        await sendText(b, unique("unread"));
        // the row's name ends in how many are unread
        await expect(row).toHaveAccessibleName(/ 1$/, { timeout: 60_000 });
        const saved = page.waitForResponse(
            (r) => r.ok() && (r.request().postDataBuffer()?.includes("mark_read") ?? false),
            { timeout: 60_000 },
        );
        await page.getByRole("button", { name: "Chats options" }).filter({ visible: true }).click();
        await page.getByRole("menuitem", { name: "Mark all as read" }).click();
        await expect(row).not.toHaveAccessibleName(/ 1$/);
        await saved;
    };

    await page.goto("/");
    await unreadThenMarkedRead();
    // OpenChatBot's messages were unread too
    const tab = page.getByRole("tab", { name: /^Chats$/ });
    await expect(tab).toBeVisible();
    // and it holds for the next load
    await page.reload();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await expect(tab).toBeVisible();
    await expect(row).not.toHaveAccessibleName(/ 1$/);

    const favourited = await page.evaluate(
        (groupId) => window.__ocTest!.client.addToFavourites({ kind: "group_chat", groupId }),
        groupId,
    );
    expect(favourited).toBe(true);
    // from inside the app, which has it as a favourite already
    await followLink(a, "/favourite");
    await expect(page.getByText("Favourites", { exact: true }).first()).toBeVisible();
    await unreadThenMarkedRead();
});

// #10906: on a phone, New group opened while the app is still starting stays open once the chats
// are in and "/" has gone on to the chat list. The chats are kept from loading until it's open:
// the device's copy of them is deleted, and their first load from the user's canister held
test("New group opened while the app is starting stays open once the chats are in @mobile-only", async ({
    users,
    pair,
}) => {
    const { nameB } = pair;
    const owner = await users.signedIn("owner");
    const cached = await owner.page.evaluate(async () =>
        (await indexedDB.databases())
            .map((db) => db.name)
            .filter((name) => name?.startsWith("openchat_db_")),
    );
    await owner.page.addInitScript((names) => {
        for (const name of names) if (name !== undefined) indexedDB.deleteDatabase(name);
    }, cached);
    let releaseChats!: () => void;
    const chatsReleased = new Promise<void>((resolve) => (releaseChats = resolve));
    await owner.context.route("**/canister/**", async (route) => {
        if (route.request().postDataBuffer()?.includes("initial_state")) await chatsReleased;
        await route.continue();
    });

    await owner.page.goto("/");
    await owner.page.getByRole("button", { name: "Chats options" }).click();
    await owner.page.getByRole("menuitem", { name: "New group" }).click();
    const search = owner.page.getByPlaceholder("Search name or @username");
    await expect(search).toBeVisible();
    await expect(owner.page).toHaveURL(/\/$/);

    releaseChats();
    await expect(owner.page).toHaveURL(/\/chats$/);
    await search.fill(nameB);
    await owner.page.getByText(nameB).first().click();
    await owner.page.getByRole("button", { name: "Next" }).click();
    await expect(owner.page.getByPlaceholder("Group name")).toBeVisible();
});

test("an invite its sender cancels is gone", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const groupId = await createPrivateGroup(a, unique("uninvited"), [idB]);
    await openGroup(b, groupId);
    await expect(b.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();

    await openGroup(a, groupId);
    await openGroupDetails(a);
    if (a.tree === "desktop") {
        const dialog = a.page.getByRole("dialog");
        await dialog.getByRole("button", { name: "Invite & share" }).click();
        await expect(dialog.getByText("PENDING · 1")).toBeVisible();
        await dialog
            .getByRole("button", { name: new RegExp(nameB) })
            .getByRole("button", { name: "Cancel invite" })
            .click();
        await expect(a.page.getByText("Invite cancelled")).toBeVisible();
        await expect(dialog.getByText(/^PENDING/)).toHaveCount(0);
    } else {
        await a.page.getByRole("button", { name: "Invite", exact: true }).click();
        await expect(a.page.getByText("Pending · 1")).toBeVisible();
        // sent once the Undo has gone
        const sent = a.page.waitForResponse((r) =>
            Boolean(r.request().postDataBuffer()?.includes("cancel_invites")),
        );
        await a.page.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(a.page.getByText(/^Pending/)).toHaveCount(0);
        await sent;
        // the group, loaded afresh, offers them as someone to invite
        await expect(async () => {
            await openGroup(a, groupId);
            await openGroupDetails(a);
            await a.page.getByRole("button", { name: "Invite", exact: true }).click();
            await a.page.getByPlaceholder("Search name or @username").fill(nameB);
            await expect(a.page.getByRole("checkbox", { name: new RegExp(nameB) })).toBeVisible({
                timeout: 10_000,
            });
        }).toPass({ timeout: 60_000 });
    }

    // for them it's a group they can't see, let alone join, and the app says so (#11059)
    const unseen = b.tree === "desktop" ? "Page not found" : "No access";
    await expect(async () => {
        await openGroup(b, groupId);
        await expect(b.page.getByText(unseen, { exact: true })).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    // a link to it among the favourites goes on to the same
    await b.page.goto(`/favourite/group/${groupId}`);
    await expect(b.page.getByText(unseen, { exact: true })).toBeVisible();
});

// #11059: the app looks the group up as the guest first, and again as the account they make
test(
    "someone who signs up at the URL of a group they can't see is told so",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner");
        const groupId = await createPrivateGroup(owner, unique("not for you"), []);
        const late = await users.add("late");
        await signUp(late, freshUsername("late"), `/group/${groupId}`);
        await expect(late.page.getByText("No access", { exact: true })).toBeVisible({
            timeout: 60_000,
        });
    },
);

// #11105 invariant 1: the group's bots and webhooks come with its details, which fail to load here
test(
    "Bots and webhooks says the group's details failed to load, not that there are none",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner");
        const { page } = owner;
        const groupId = await createPrivateGroup(owner, unique("bots fail"), []);
        await installBot(owner, groupId, "EchoBot");
        const hook = `hook_${Date.now().toString(36)}`; // webhook names are 3 to 15 characters
        await registerWebhook(owner, groupId, hook);
        let failing = true;
        await owner.context.route(`**/canister/${groupId}/**`, async (route) => {
            if (failing && route.request().postDataBuffer()?.includes("selected_initial")) {
                await route.fulfill({ status: 400, body: "failed by the test" });
            } else {
                await route.continue();
            }
        });
        await openGroup(owner, groupId);
        await openGroupDetails(owner);
        await page.getByRole("button", { name: /^Bots and webhooks/ }).click();

        // the app tries the query several times before it gives up
        const retry = page.getByRole("button", { name: "Retry", exact: true });
        await expect(retry).toBeVisible({ timeout: 60_000 });
        await expect(page.getByText("No bots yet.")).toHaveCount(0);
        await expect(page.getByText("No webhooks yet.")).toHaveCount(0);

        // pressed while it still fails, or the app's own next try can take the button away first
        await retry.click();
        failing = false;
        await expect(page.getByRole("button", { name: "Options for EchoBot" })).toBeVisible();
        await expect(page.getByRole("button", { name: new RegExp(`^${hook}`) })).toBeVisible();
    },
);

test("a public group a Diamond member makes can be found and joined by anyone", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { b } = pair;
    const name = unique("open to all");
    const groupId = await createPublicGroup(owner, name);

    // by the name's unique part: the group index takes terms of 20 characters at most
    const term = name.split(" ").pop()!;
    await b.page.goto("/");
    if (b.tree === "desktop") {
        await b.page.getByPlaceholder("Search conversations").fill(term);
    } else {
        await b.page.getByRole("button", { name: "Search chats, people and groups" }).click();
        await b.page.getByPlaceholder("Search chats, people and groups").fill(term);
    }
    await b.page
        .getByRole("button", { name: new RegExp(name) })
        .first()
        .click();
    await b.page.getByRole("button", { name: /^Join/ }).first().click();

    const text = unique("found it");
    await sendText(b, text);
    await openGroup(owner, groupId);
    await expectMessage(owner, text);
});

// #11101 invariant 1: the group's rules come with its details, which fail to load here
test(
    "Rules says the group's details failed to load, and Retry loads them",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const owner = await users.signedIn("owner");
        const { page } = owner;
        const groupId = await createGroupWithRules(owner, unique("details fail"), "Be kind.");
        let failing = true;
        await owner.context.route(`**/canister/${groupId}/**`, async (route) => {
            if (failing && route.request().postDataBuffer()?.includes("selected_initial")) {
                await route.fulfill({ status: 400, body: "failed by the test" });
            } else {
                await route.continue();
            }
        });
        await openGroup(owner, groupId);
        await openGroupDetails(owner);
        await page.getByRole("button", { name: /^Rules/ }).click();

        // the app tries the query several times before it gives up
        const retry = page.getByRole("button", { name: "Retry", exact: true });
        await expect(retry).toBeVisible({ timeout: 60_000 });
        await expect(page.getByRole("switch", { name: "Enable rules" })).toHaveCount(0);

        // pressed while it still fails, or the app's own next try can take the button away first
        await retry.click();
        failing = false;
        await expect(page.getByRole("textbox", { name: "Rules" })).toHaveValue("Be kind.");
    },
);

// #11235 invariant 1: links in a description and in rules someone can only read are links to follow
test("a member can follow links in the group's description and rules", async ({ pair }) => {
    const { a: owner, b: member, idB } = pair;
    const groupId = await groupOfTwo(owner, member, idB, unique("linked details"));
    await setGroupDescription(owner, groupId, "Read [our guide](https://example.com/guide).");
    await setGroupRules(owner, groupId, "Keep to https://example.com/rules");

    const desktop = member.tree === "desktop";
    const details = desktop ? member.page.getByRole("dialog") : member.page;
    const guide = details.getByRole("link", { name: "our guide" });
    const rules = details.getByRole("link", { name: "https://example.com/rules" });
    // a page just loaded can open on what it had cached, from before the changes
    await expect(async () => {
        await openGroup(member, groupId);
        await openGroupDetails(member);
        await expect(guide).toHaveAttribute("href", "https://example.com/guide", {
            timeout: 5_000,
        });
        // a phone's details show the rules too
        if (desktop) {
            await details.getByRole("button", { name: /^1 rule\b/ }).click({ timeout: 5_000 });
        }
        await expect(rules).toHaveAttribute("href", /^https:\/\/example\.com\/rules/, {
            timeout: 5_000,
        });
    }).toPass({ timeout: 60_000 });

    // the page takes no other input, but its link does
    await rules.click({ trial: true });
});

test("a group can be pinned, made a favourite, muted and archived from the chat list, and put back", async ({
    pair,
}) => {
    const { a } = pair;
    const { page } = a;
    const [older, newer] = [unique("older"), unique("newer")];
    const [olderId, newerId] = [
        await createPrivateGroup(a, older, []),
        await createPrivateGroup(a, newer, []),
    ];
    for (const groupId of [olderId, newerId]) {
        await openGroup(a, groupId);
        const text = unique("here");
        await sendText(a, text);
        await expectConfirmed(a, text);
    }
    const either = page.getByRole("button", {
        name: new RegExp(`^(Private )?(${older}|${newer})`),
    });
    // a page just loaded can open on what it had cached, from before the change
    const expectFirst = (name: string) =>
        expect(async () => {
            await page.goto("/");
            await expect(either).toHaveCount(2, { timeout: 5_000 });
            await expect(either.first()).toContainText(name, { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
    const answered = (call: string) =>
        page.waitForResponse((r) => Boolean(r.request().postDataBuffer()?.includes(call)));
    // waits for the change to be taken, as the page is reloaded next
    const pick = async (item: string, call: string) => {
        const taken = answered(call);
        await chatRow(a, older).click({ button: "right" });
        await page.getByRole("menuitem", { name: item, exact: true }).click();
        await taken;
    };
    const expectOffered = async (item: string) => {
        await expect(async () => {
            await page.goto("/");
            await chatRow(a, older).click({ button: "right", timeout: 5_000 });
            await expect(page.getByRole("menuitem", { name: item, exact: true })).toBeVisible({
                timeout: 5_000,
            });
        }).toPass({ timeout: 60_000 });
        // closes the menu: a phone's Escape goes back in history, sometimes to the page before
        await page.goto("/");
    };

    await expectFirst(newer);
    await pick("Pin chat", "pin_chat_v2");
    await expectFirst(older);
    await pick("Unpin chat", "unpin_chat_v2");
    await expectFirst(newer);

    await pick("Mute notifications", "toggle_mute_notifications");
    await expectOffered("Unmute notifications");
    await pick("Unmute notifications", "toggle_mute_notifications");
    await expectOffered("Mute notifications");

    await pick("Add to favourites", "manage_favourite_chats");
    await expect(async () => {
        await page.goto("/favourite");
        await expect(chatRow(a, older)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await expect(chatRow(a, newer)).toHaveCount(0);
    await pick("Remove from favourites", "manage_favourite_chats");
    // with none left, Favourites goes back to the chats
    await expectOffered("Add to favourites");

    // archived, it's found by searching for it, and back in the list once it's opened
    await pick("Archive chat", "archive_unarchive_chats");
    await expect(chatRow(a, older)).toHaveCount(0);
    await expect(chatRow(a, newer)).toBeVisible();
    if (a.tree === "mobile") {
        await page.getByRole("button", { name: "Search chats, people and groups" }).click();
    }
    await page
        .getByPlaceholder(
            a.tree === "desktop" ? "Search conversations" : "Search chats, people and groups",
        )
        .fill(older.split(" ").pop()!);
    const unarchived = answered("archive_unarchive_chats");
    await page
        .getByRole("button", { name: new RegExp(older) })
        .first()
        .click();
    await expect(composer(a)).toBeVisible();
    await unarchived;
    await expect(async () => {
        await page.goto("/");
        await expect(chatRow(a, older)).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
});

test("a group's @everyone mentions can be muted, and unmuted", async ({ pair }) => {
    const { a } = pair;
    const { page } = a;
    const groupId = await createPrivateGroup(a, unique("everyone muted"), []);
    // desktop's is in the chat's menu, a phone's is a switch in the group's details
    const expectMuted = (muted: boolean) =>
        expect(async () => {
            await openGroup(a, groupId);
            if (a.tree === "desktop") {
                await (
                    await openChatMenu(a)
                )
                    .getByRole("menuitem", {
                        name: muted ? "Unmute @everyone" : "Mute @everyone",
                        exact: true,
                    })
                    .click({ trial: true, timeout: 5_000 });
            } else {
                await openGroupDetails(a);
                await expect(page.getByRole("switch", { name: "Mute @everyone" })).toBeChecked({
                    checked: muted,
                    timeout: 5_000,
                });
            }
        }).toPass({ timeout: 60_000 });
    const change = () =>
        a.tree === "desktop"
            ? page.getByRole("menuitem", { name: /mute @everyone$/i }).click()
            : page.getByRole("switch", { name: "Mute @everyone" }).click();

    await expectMuted(false);
    await change();
    await expectMuted(true);
    await change();
    await expectMuted(false);
});

test("a private group's link lets someone in while it's on, and an old one doesn't once it's reset", async ({
    pair,
}) => {
    const { a, b } = pair;
    const desktop = a.tree === "desktop";
    const groupId = await createPrivateGroup(a, unique("by link"), []);
    const elsewhere = unique("shared to");
    const elsewhereId = await createPrivateGroup(a, elsewhere, []);
    const link = a.page.getByRole("switch", {
        name: desktop ? "Enable sharing via link" : "Share via link",
    });
    const copyLink = a.page.getByRole("button", { name: "Copy link", exact: true });
    const openLink = async () => {
        await openGroup(a, groupId);
        await openGroupDetails(a);
        await a.page
            .getByRole("button", { name: desktop ? "Invite & share" : "Invite", exact: true })
            .last()
            .click();
        await a.page.getByRole("tab", { name: desktop ? "Share link" : "Invite link" }).click();
    };
    const unseen = b.page.getByText(desktop ? "Page not found" : "No access", { exact: true });

    await openLink();
    await expect(link).not.toBeChecked();
    await expect(copyLink).toHaveCount(0);
    await link.click();
    const first = await copied(a, () => copyLink.click());
    expect(first).toContain(groupId);
    // a phone's Share hands it to the browser or the system
    if (desktop) await shareLinkToChat(a, elsewhere);
    await b.page.goto(first);
    await expect(b.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();

    await link.click();
    await expect(copyLink).toHaveCount(0);
    await expect(async () => {
        await b.page.goto(first);
        await expect(unseen).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });

    await openLink();
    await expect(link).not.toBeChecked();
    await link.click();
    const second = await copied(a, () => copyLink.click());
    await a.page.getByRole("button", { name: /^Reset link/ }).click();
    // desktop asks first, and a phone's waits out an Undo
    if (desktop) {
        await a.page
            .getByRole("dialog", { name: "Are you sure?" })
            .getByRole("button", { name: "Reset link" })
            .click();
    }
    let latest = second;
    await expect(async () => {
        latest = await copied(a, () => copyLink.click({ timeout: 5_000 }));
        expect(latest).not.toBe(second);
    }).toPass({ timeout: 60_000 });
    await b.page.goto(second);
    await expect(unseen).toBeVisible();
    await b.page.goto(latest);
    await b.page.getByRole("button", { name: /^Join/ }).first().click();
    const text = unique("let in");
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
    if (desktop) {
        await openGroup(a, elsewhereId);
        await expectMessage(a, groupId);
    }
});

test(
    "a public group's link can be copied from its menu, while previewing it and as a member",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { a, b } = pair;
        const groupId = await createPublicGroup(a, unique("copy me"));
        const url = new RegExp(`^http.*/group/${groupId}`);
        await openGroup(b, groupId);
        const join = b.page.getByRole("button", { name: "Join group", exact: true });
        await expect(join).toBeVisible();
        expect(await copied(b, () => chatMenuItem(b, "Copy URL"))).toMatch(url);

        await join.click();
        await expect(composer(b)).toBeVisible();
        expect(await copied(b, () => chatMenuItem(b, "Copy URL"))).toMatch(url);
    },
);

test("someone who turns down a private group's invite is no longer invited to it", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await createPrivateGroup(a, unique("no thanks"), [idB]);
    await openGroup(b, groupId);
    await expect(b.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();
    await b.page
        .getByRole("button", { name: b.tree === "desktop" ? "Back" : "Decline", exact: true })
        .last()
        .click();
    await expect(b.page).not.toHaveURL(new RegExp(groupId));
    await expect(async () => {
        await openGroup(b, groupId);
        await expect(
            b.page.getByText(b.tree === "desktop" ? "Page not found" : "No access", {
                exact: true,
            }),
        ).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
});

test("a group its owner converts becomes a community, whose member has what was said in it", async ({
    users,
    pair,
}) => {
    // their own Diamond member: a person can make ten communities at most
    const owner = await users.signedIn("owner", { diamond: true });
    const { page, tree } = owner;
    const { b, idB } = pair;
    const before = unique("said before");
    const convertedId = await groupOfTwo(owner, b, idB, unique("converted"));
    await openGroup(owner, convertedId);
    await sendText(owner, before);
    await expectConfirmed(owner, before);

    await openGroupDetails(owner);
    await page.getByRole("button", { name: "Convert to community" }).click();
    if (tree === "desktop") {
        const dialog = page.getByRole("dialog").filter({ hasText: "This is irreversible" });
        await dialog.getByRole("button", { name: "Convert to community" }).last().click();
        await page.getByRole("button", { name: "Go to the community" }).click({ timeout: 90_000 });
    } else {
        await page.getByRole("button", { name: "Convert", exact: true }).click();
    }
    await expect(page).toHaveURL(/\/community\//, { timeout: 90_000 });
    const communityId = /\/community\/([^/?]+)/.exec(page.url())![1];

    // with nothing sent since, which would load the messages by itself (#11462)
    const channelId = () =>
        page.evaluate(
            async (communityId) =>
                (
                    await window.__ocTest!.client.getCommunitySummary({
                        kind: "community",
                        communityId,
                    })
                )?.channels[0]?.id.channelId,
            communityId,
        );
    await expect.poll(channelId).toBeDefined();
    const channel = `/community/${communityId}/channel/${await channelId()}`;
    for (const user of [owner, b]) {
        await expect(async () => {
            await user.page.goto(channel);
            await expect(messageRow(user, before)).toBeVisible({ timeout: 10_000 });
        }).toPass({ timeout: 90_000 });
    }
});

// #11510: the old group is deleted, so a member not told of the channel would lose sight of it
test("a group imported into a community is a channel there for its members, with what was said in it", async ({
    users,
    pair,
}) => {
    const owner = await users.signedIn("owner", { diamond: true });
    const { page, tree } = owner;
    const { b, idB } = pair;
    const [community, group] = [unique("imported into"), unique("imported")];
    const before = unique("said before");
    const communityId = await createCommunity(owner, community);
    await joinCommunity(b, communityId, community);
    const groupId = await groupOfTwo(owner, b, idB, group);
    await openGroup(owner, groupId);
    await sendText(owner, before);
    await expectConfirmed(owner, before);

    // the member has the community open, and leaves it open
    await b.page.goto(`/community/${communityId}`);
    await expect(b.page.getByRole("button", { name: /\bgeneral\b/ }).first()).toBeVisible();

    await openGroupDetails(owner);
    await page.getByRole("button", { name: "Import into community" }).click();
    await page
        .getByRole("dialog")
        .getByRole("button", { name: new RegExp(community) })
        .last()
        .click();
    await page
        .getByRole("button", { name: tree === "desktop" ? "Yes, proceed" : "Import", exact: true })
        .click();
    await expect(page).toHaveURL(new RegExp(`/community/${communityId}`), { timeout: 90_000 });

    // nothing is sent after the import: that would tell their apps of it by itself
    await b.page
        .getByRole("button", { name: new RegExp(`^(Private )?#?\\s*${group}\\b`) })
        .first()
        .click({ timeout: 90_000 });
    await expect(b.page).toHaveURL(new RegExp(`/community/${communityId}/channel/\\d+`));
    await expect(messageRow(b, before)).toBeVisible();
});

test(
    "someone without Diamond making a group is offered it beside the Public switch",
    { tag: "@desktop-only" },
    async ({ pair }) => {
        const { page } = pair.b;
        await page.goto("/");
        await page.getByRole("button", { name: "More options" }).first().click();
        await page.getByRole("menuitem", { name: "Create new group" }).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByText("Public groups are a Diamond feature.")).toBeVisible();
        await dialog.getByRole("button", { name: "Upgrade", exact: true }).click();
        await expect(page.getByRole("button", { name: "Upgrade to Diamond" })).toBeVisible();
    },
);

test(
    "a photo picked while making a group is cropped first, and the group has it",
    { tag: "@mobile-only" },
    async ({ pair }) => {
        const { a, nameB } = pair;
        const { page } = a;
        const name = unique("pictured");
        await page.goto("/");
        await page.getByRole("button", { name: "Chats options" }).click();
        await page.getByRole("menuitem", { name: "New group" }).click();
        await page.getByPlaceholder("Search name or @username").fill(nameB);
        await page.getByRole("checkbox", { name: nameB }).click();
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByPlaceholder("Group name").fill(name);
        await pickCropped(a, "Change photo");
        await page.getByRole("button", { name: "Create group" }).click();
        await expect(page.getByRole("button", { name: "Group details" })).toContainText(name);

        // the backend has a picture for it
        const hasPicture = () =>
            page.evaluate(() => {
                const groupId = /\/group\/([^/?]+)/.exec(window.location.pathname)![1];
                const chat = window.__ocTest!.client.lookupChatSummary({
                    kind: "group_chat",
                    groupId,
                });
                return chat?.blobReference !== undefined;
            });
        await expect(async () => {
            await page.reload();
            await expect(page.getByRole("button", { name: "Group details" })).toContainText(name);
            expect(await hasPicture()).toBe(true);
        }).toPass({ timeout: 60_000 });
    },
);

test("a verified group shows its badge in the chat's header", async ({ pair }) => {
    const { a } = pair;
    const name = unique("verified");
    const groupId = await createPublicGroup(a, name);
    // desktop's panel beside the chat has one too
    const chat = a.tree === "desktop" ? a.page.getByRole("main") : a.page;
    const badge = chat.getByRole("img", { name: "Verified" });
    await openGroup(a, groupId);
    await expect(composer(a)).toBeVisible();
    await expect(badge).toHaveCount(0);

    setVerified("group", groupId, name);
    await expect(async () => {
        await openGroup(a, groupId);
        await expect(badge).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 90_000 });
});
