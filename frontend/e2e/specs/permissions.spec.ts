import { createCommunity } from "../fixtures/communities";
import {
    createPrivateGroup,
    createPublicGroup,
    groupOfTwo,
    openGroupDetails,
} from "../fixtures/groups";
import {
    composer,
    confirmDelete,
    expectMessage,
    messageAction,
    messageRow,
    openMessage,
    sendText,
    submit,
} from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openPermissions, permission, setPermission } from "../fixtures/permissions";
import { openDirectChat, openGroup } from "../fixtures/routes";
import { userIdOf, type Tree, type User } from "../fixtures/users";

// Roles and permissions (#10550 phase 3): what a role lets someone do, and what the group's
// permissions keep from them. The rules themselves are shared predicates (openchat-client), so
// these check that each tree applies them, end to end.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// the client's roles, as numbers (openchat-shared)
const MEMBER = 1;
const MODERATOR = 2;
const ADMIN = 3;
const OWNER = 4;

/** Opens the open group's members list. */
async function openMembers(user: User) {
    await openGroupDetails(user);
    const within = user.tree === "mobile" ? user.page : user.page.getByRole("dialog");
    await within.getByRole("button", { name: /^Members/ }).click();
}

/** The ⋯ of `name`'s row in the open members list, which someone who can't act on them doesn't have. */
async function memberOptions({ page, tree }: User, name: string) {
    if (tree === "mobile") return page.getByRole("button", { name: `${name} options` });
    // the button in the member's row with no name of its own: a badge there has one
    const row = page
        .getByRole("dialog")
        .getByRole("button", { name: new RegExp(name) })
        .first();
    await row.hover();
    return row.getByRole("button", { name: /^$/ });
}

/** Picks an item, as each tree labels it, from `name`'s ⋯ in the open group's members list. */
async function memberAction(user: User, name: string, item: Record<Tree, string>) {
    await openMembers(user);
    await (await memberOptions(user, name)).click();
    await user.page.getByRole("menuitem", { name: item[user.tree], exact: true }).click();
}

/** Gives a member of `owner`'s group a role, through the owner's client: the members list has its own tests. */
async function changeRole(owner: User, groupId: string, userId: string, to: number, from: number) {
    const changed = await owner.page.evaluate(
        ({ groupId, userId, to, from }) =>
            window.__ocTest!.client.changeRole({ kind: "group_chat", groupId }, userId, to, from),
        { groupId, userId, to, from },
    );
    expect(changed).toBe(true);
}

test("a member the owner makes an admin can pin messages", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const text = unique("pin it");
    const groupId = await groupOfTwo(a, b, idB, unique("roles"));
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);

    await memberAction(a, nameB, { desktop: "Admin", mobile: "Make admin" });

    await openGroup(b, groupId);
    await messageAction(b, text, "pin");
    await openGroup(a, groupId);
    await expect(
        a.tree === "desktop"
            ? a.page.getByRole("main").getByRole("button", { name: "Pinned messages", exact: true })
            : a.page.getByRole("button", { name: "All pinned messages" }),
    ).toBeVisible();
});

test("a member can't send in a group only admins may send in, until they're made one", async ({
    pair,
}) => {
    const { a, b, idB } = pair;
    const groupId = await createPrivateGroup(a, unique("admins only"), [idB], {
        messagePermissions: { default: ADMIN },
    });
    await openGroup(b, groupId);
    await b.page.getByRole("button", { name: /^Join/ }).first().click();
    await expect(b.page.getByText("This chat is read-only")).toBeVisible();
    await expect(composer(b)).toHaveCount(0);

    await changeRole(a, groupId, idB, ADMIN, MEMBER);

    await openGroup(b, groupId);
    const text = unique("now I can");
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
});

test("someone blocked from a group loses it, and can't join it again until they're unblocked", async ({
    pair,
}) => {
    const { a, b, nameB } = pair; // a is a Diamond member, who can make a public group
    const groupId = await createPublicGroup(a, unique("blocking"));
    const join = b.page.getByRole("button", { name: "Join group", exact: true });
    await openGroup(b, groupId);
    await join.click();
    await expect(composer(b)).toBeVisible();

    await openGroup(a, groupId);
    await memberAction(a, nameB, { desktop: "Block member", mobile: "Block" });
    await expect(b.page).not.toHaveURL(new RegExp(groupId), { timeout: 60_000 });

    await openGroup(b, groupId);
    await join.click();
    await expect(
        b.page.getByText("Sorry - you have been blocked from this group").first(),
    ).toBeVisible();
    await expect(composer(b)).toHaveCount(0);

    await openGroup(a, groupId);
    await openMembers(a);
    await a.page.getByRole("tab", { name: "Blocked", exact: true }).click();
    await (await memberOptions(a, nameB)).click();
    await a.page.getByRole("menuitem", { name: "Unblock", exact: true }).click();
    await expect(async () => {
        await openGroup(b, groupId);
        await join.click({ timeout: 10_000 });
        await expect(composer(b)).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
});

test("an admin can find and remove a member, but can't change or remove the owner", async ({
    users,
    pair,
}) => {
    const { a, b, idB, nameA } = pair;
    const member = await users.signedIn("member");
    const memberId = (await userIdOf(member))!;
    const groupId = await createPrivateGroup(a, unique("admin reach"), [idB, memberId]);
    for (const invited of [b, member]) {
        await openGroup(invited, groupId);
        await invited.page.getByRole("button", { name: /^Join/ }).first().click();
        await expect(composer(invited)).toBeVisible();
    }
    await changeRole(a, groupId, idB, ADMIN, MEMBER);

    await openGroup(b, groupId);
    await openMembers(b);
    // the member's is there, so the owner's isn't just still to load
    await expect(await memberOptions(b, member.username!)).toBeVisible();
    await expect(await memberOptions(b, nameA)).toHaveCount(0);

    // a search finds them alone
    const listed = (name: string) =>
        b.tree === "mobile"
            ? b.page.getByRole("button", { name: new RegExp(`@${name}$`) })
            : b.page.getByRole("dialog").getByRole("button", { name: new RegExp(name) });
    await expect(listed(nameA).first()).toBeVisible();
    await b.page.getByPlaceholder("Search members").fill(member.username!);
    await expect(listed(nameA)).toHaveCount(0);
    await expect(listed(member.username!).first()).toBeVisible();

    await openGroup(b, groupId);
    await memberAction(b, member.username!, { desktop: "Remove member", mobile: "Remove" });
    await expect(member.page).not.toHaveURL(new RegExp(groupId), { timeout: 60_000 });
});

test("the only owner can't step down or leave, until they've made someone else an owner", async ({
    pair,
}) => {
    const { a, b, idB, nameA, nameB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("handover"));
    const { page } = a;
    const mobile = a.tree === "mobile";
    // desktop's side panel names the owner
    const ownerNamed = (name: string) =>
        page.getByRole("complementary").getByRole("link", { name });

    await openGroup(a, groupId);
    if (!mobile) {
        await expect(ownerNamed(nameA)).toBeVisible();
        await expect(ownerNamed(nameB)).toHaveCount(0);
    }
    await openMembers(a);
    if (mobile) {
        await expect(await memberOptions(a, nameB)).toBeVisible();
        await expect(page.getByRole("button", { name: `${nameA} options` })).toHaveCount(0);
    } else {
        await (await memberOptions(a, nameA)).click();
        await expect(page.getByText("You're the only owner")).toBeVisible();
    }
    await openGroup(a, groupId);
    if (!mobile) {
        // Manage has room for Delete or Leave, never both, so it's the menu that could offer Leave
        await page.getByRole("main").getByRole("button", { name: "More options" }).click();
        await expect(page.getByRole("menuitem", { name: "Manage group" })).toBeVisible();
        await expect(page.getByRole("menuitem", { name: "Leave group" })).toHaveCount(0);
        await page.keyboard.press("Escape");
    }
    await openGroupDetails(a);
    await expect(page.getByRole("button", { name: "Delete group" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Leave group" })).toHaveCount(0);

    await openGroup(a, groupId);
    await memberAction(a, nameB, { desktop: "Owner", mobile: "Make owner" });
    if (!mobile) await page.getByRole("button", { name: "Make owner", exact: true }).click();
    // Delete is an owner's alone
    await expect(async () => {
        await openGroup(b, groupId);
        await openGroupDetails(b);
        await expect(b.page.getByRole("button", { name: "Delete group" })).toBeVisible({
            timeout: 5_000,
        });
    }).toPass({ timeout: 60_000 });

    await openGroup(a, groupId);
    await openMembers(a);
    const mine = await memberOptions(a, nameA);
    if (!mobile) {
        // a page just loaded can start from the members it had cached, with one owner. Badges
        // can come between the name and the role
        await expect(
            page
                .getByRole("dialog")
                .getByRole("button", { name: new RegExp(`${nameB}\\b.* OWNER`) }),
        ).toBeVisible();
    }
    await mine.click();
    await page
        .getByRole("menuitem", { name: mobile ? "Step down to member" : "Member", exact: true })
        .click();
    if (mobile) await page.getByRole("button", { name: "Step down", exact: true }).click();
    // leaving the page any sooner could stop the change on its way
    await expect
        .poll(
            () =>
                page.evaluate(
                    (groupId) =>
                        window.__ocTest!.client.lookupChatSummary({ kind: "group_chat", groupId })
                            ?.membership?.role,
                    groupId,
                ),
            { timeout: 60_000 },
        )
        .toBe(MEMBER);
    if (!mobile) {
        await openGroup(a, groupId);
        await expect(ownerNamed(nameB)).toBeVisible();
        await expect(ownerNamed(nameA)).toHaveCount(0);
    }
    // now an ordinary member, who can leave and can't delete the group
    await expect(async () => {
        await openGroup(a, groupId);
        await openGroupDetails(a);
        await expect(page.getByRole("button", { name: "Leave group" })).toBeVisible({
            timeout: 5_000,
        });
    }).toPass({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Delete group" })).toHaveCount(0);
});

test("an owner can take the owner's role off another owner, or remove them", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const groupId = await groupOfTwo(a, b, idB, unique("two owners"));
    await changeRole(a, groupId, idB, OWNER, MEMBER);
    // Delete is an owner's alone, and Leave anyone else's
    const has = (button: string) => async () => {
        await openGroup(b, groupId);
        await openGroupDetails(b);
        await expect(b.page.getByRole("button", { name: button })).toBeVisible({ timeout: 5_000 });
    };
    await expect(has("Delete group")).toPass({ timeout: 60_000 });

    await openGroup(a, groupId);
    await memberAction(a, nameB, { desktop: "Member", mobile: "Make member" });

    await expect(has("Leave group")).toPass({ timeout: 60_000 });
    await expect(b.page.getByRole("button", { name: "Delete group" })).toHaveCount(0);

    await changeRole(a, groupId, idB, OWNER, MEMBER);
    await expect(has("Delete group")).toPass({ timeout: 60_000 });
    await expect(async () => {
        await openGroup(a, groupId);
        await memberAction(a, nameB, { desktop: "Remove member", mobile: "Remove" });
        await expect(b.page).not.toHaveURL(new RegExp(groupId), { timeout: 20_000 });
    }).toPass({ timeout: 60_000 });
});

test("what someone may manage in a group grows with their role: members, then settings, and never permissions", async ({
    pair,
    moderator: other,
}) => {
    const { a, b, idB, nameB } = pair;
    const { page } = b;
    const mobile = b.tree === "mobile";
    const within = mobile ? page : page.getByRole("dialog");
    const removeAndBlock = mobile ? ["Remove", "Block"] : ["Remove member", "Block member"];
    const groupId = await createPublicGroup(a, unique("growing roles"));
    for (const joining of [b, other]) {
        await openGroup(joining, groupId);
        await joining.page.getByRole("button", { name: "Join group", exact: true }).click();
        await expect(composer(joining)).toBeVisible();
    }

    const details = async () => {
        await openGroup(b, groupId);
        await openGroupDetails(b);
    };
    /** Whether the open group's settings, rules and gates are B's to change. */
    const expectSettings = async (editable: boolean) => {
        const count = editable ? 1 : 0;
        await details();
        if (mobile) {
            await expect(page.getByRole("button", { name: /^Permissions/ })).toBeVisible();
            for (const name of ["Edit group", "Access gates", "Rules"]) {
                await expect(page.getByRole("button", { name, exact: true })).toHaveCount(count);
            }
            return;
        }
        await expect(within.getByRole("button", { name: "Permissions" })).toBeVisible();
        await expect(within.getByRole("textbox", { name: "Group name" })).toHaveCount(count);
        await within.getByRole("button", { name: "Rules" }).click();
        await expect(within.getByText("Enable rules for the group").first()).toBeVisible();
        await expect(within.getByRole("switch")).toHaveCount(count);
        await within.getByRole("button", { name: "Access gates" }).click();
        await expect(within.getByRole("button", { name: "Add requirement" })).toHaveCount(count);
    };
    /** B sees who may do what, with nothing there to press. */
    const expectPermissionsReadOnly = async () => {
        await details();
        await page.getByRole("button", { name: /^Permissions/ }).click();
        await expect(within.getByText(/Change member roles/)).toBeVisible();
        await expect(within.getByText(/Pin messages/)).toBeVisible();
        await expect(
            within.getByRole("button", { name: /^(Admin \+|Admins and up|Pin messages)/ }),
        ).toHaveCount(0);
        // an admin on the web has the dialog's Save, with nothing for it to do
        await expect(
            within.getByRole("button", { name: /^(Save|No) changes/, disabled: false }),
        ).toHaveCount(0);
    };

    // a member manages nobody, and sees the permissions
    await openGroup(b, groupId);
    await openMembers(b);
    await expect(within.getByRole("button", { name: new RegExp(other.username!) })).toBeVisible();
    await expect(await memberOptions(b, other.username!)).toHaveCount(0);
    await expectSettings(false);
    await expectPermissionsReadOnly();

    // a moderator can remove or block a member, which is what the group's permissions say
    await changeRole(a, groupId, idB, MODERATOR, MEMBER);
    await expect(async () => {
        await openGroup(b, groupId);
        await openMembers(b);
        await (await memberOptions(b, other.username!)).click({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    for (const name of removeAndBlock) {
        await expect(page.getByRole("menuitem", { name, exact: true })).toBeVisible();
    }
    await expectSettings(false);

    // an admin can change the settings too, but not who may do what
    await changeRole(a, groupId, idB, ADMIN, MODERATOR);
    await expect(() => expectSettings(true)).toPass({ timeout: 60_000 });
    await expectPermissionsReadOnly();

    // a private group has nobody to block: nobody can come back uninvited
    const privateId = await groupOfTwo(a, b, idB, unique("nobody to block"));
    await openGroup(a, privateId);
    await openMembers(a);
    await (await memberOptions(a, nameB)).click();
    await expect(
        a.page.getByRole("menuitem", { name: removeAndBlock[0], exact: true }),
    ).toBeVisible();
    await expect(
        a.page.getByRole("menuitem", { name: removeAndBlock[1], exact: true }),
    ).toHaveCount(0);
});

test("a member can't delete someone else's message, and a moderator can", async ({ pair }) => {
    const { a, b, idB } = pair;
    const text = unique("not yours");
    const groupId = await groupOfTwo(a, b, idB, unique("moderating"));
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);
    const menu = await openMessage(b, text);
    await expect(menu.getByRole("menuitem", { name: "Copy", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Delete", exact: true })).toHaveCount(0);

    await changeRole(a, groupId, idB, MODERATOR, MEMBER);
    await openGroup(b, groupId);
    await messageAction(b, text, "delete");
    await confirmDelete(b);
    await expect(a.page.getByText(text)).toHaveCount(0);
});

test("reacting, polls and thread replies kept for admins aren't offered to a member, and are once they're one", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const { page } = a;
    const mobile = a.tree === "mobile";
    const text = unique("admins only");
    const groupId = await groupOfTwo(a, b, idB, unique("kept"));
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);
    await openGroup(a, groupId);

    await openPermissions(a);
    const adminsOnly = (label: string) => setPermission(a, label, "admin");
    const reload = async () => {
        await openGroup(a, groupId);
        await openPermissions(a);
    };
    const tab = async (name: string) => {
        if (!mobile) await page.getByRole("tab", { name }).click();
    };
    const [polls, replies] = [
        "Polls",
        mobile ? "Send messages in threads" : "Send messages by default",
    ];
    await adminsOnly("React to messages");
    await tab("Threads");
    await page
        .getByRole("switch", {
            name: mobile ? /^Separate thread permissions/ : "Use different permissions in threads",
        })
        .click();
    await adminsOnly(replies);
    await tab("Messages");
    if (mobile) {
        await page
            .getByRole("switch", { name: /^Customise per message type/ })
            .first()
            .click();
    }
    await adminsOnly(polls);
    await page.getByRole("button", { name: "Save changes" }).click();
    // there until it's saved: a reload any sooner could stop it on its way
    await expect(
        page.getByRole("button", { name: mobile ? /^(Save changes|Saving)/ : "Discard changes" }),
    ).toHaveCount(0);

    const kept = mobile ? "Admins and up" : "Admin +";
    await expect(async () => {
        await reload();
        await expect(permission(a, "React to messages")).toContainText(kept, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await tab("Messages");
    await expect(permission(a, polls)).toContainText(kept);
    await tab("Threads");
    await expect(permission(a, replies)).toContainText(kept);

    // what's offered to B, once the message's menu and the composer's have what everyone gets
    const { page: other } = b;
    const offered = async (count: 0 | 1) => {
        await openGroup(b, groupId);
        const menu = await openMessage(b, text);
        await expect(menu.getByRole("menuitem", { name: "Reply in thread" })).toHaveCount(count);
        await expect(
            other.getByRole(mobile ? "button" : "menuitemcheckbox", { name: /^React \u{1F44D}/u }),
        ).toHaveCount(count);
        await other.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await other.getByRole("button", { name: "Add to message" }).click();
        const attach = mobile
            ? other.getByRole("group", { name: "Attach" })
            : other.getByRole("menu").last();
        const item = (name: string) => attach.getByRole(mobile ? "button" : "menuitem", { name });
        await expect(item("Send crypto")).toBeVisible();
        await expect(item("Poll")).toHaveCount(count);
    };
    await expect(() => offered(0)).toPass({ timeout: 60_000 });

    await changeRole(a, groupId, idB, ADMIN, MEMBER);
    await expect(() => offered(1)).toPass({ timeout: 60_000 });

    // a DM never takes a poll
    await openDirectChat(b, idA);
    await other.getByRole("button", { name: "Add to message" }).click();
    const attach = mobile
        ? other.getByRole("group", { name: "Attach" })
        : other.getByRole("menu").last();
    await expect(attach).toContainText("Send crypto");
    await expect(attach).not.toContainText("Poll");
});

test("tips, calls, pinning, @everyone and polls kept for admins aren't offered to a member, and are once they're one", async ({
    pair,
}) => {
    const { a, b, idA, idB } = pair;
    const { page } = b;
    const mobile = b.tree === "mobile";
    const text = unique("all kept");
    const groupId = await groupOfTwo(a, b, idB, unique("kept for admins"), {
        tipMessages: ADMIN,
        startVideoCall: ADMIN,
        pinMessages: ADMIN,
        mentionAllMembers: ADMIN,
        messagePermissions: { default: MEMBER, poll: ADMIN },
        threadPermissions: { default: MEMBER },
    });
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);

    /** Whether a poll is offered by the composer open last: the chat's, or the open thread's. */
    const expectPoll = async (count: 0 | 1) => {
        await page.getByRole("button", { name: "Add to message" }).last().click();
        const attach = mobile
            ? page.getByRole("group", { name: "Attach" })
            : page.getByRole("menu").last();
        const item = (name: string) => attach.getByRole(mobile ? "button" : "menuitem", { name });
        await expect(item("File")).toBeVisible();
        await expect(item("Poll")).toHaveCount(count);
    };
    const expectOffered = async (count: 0 | 1) => {
        await openGroup(b, groupId);
        const menu = await openMessage(b, text);
        for (const name of ["Tip", "Pin"]) {
            await expect(menu.getByRole("menuitem", { name, exact: true })).toHaveCount(count);
        }
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
        await expect(
            page.getByRole("button", { name: mobile ? "Video call" : "Start video call" }),
        ).toHaveCount(count);

        // A is offered by the same letters, so the list is there without @everyone
        const mentions = page.getByRole("listbox", { name: "People to mention" });
        await composer(b).pressSequentially("@");
        await expect(mentions.getByRole("option").first()).toBeVisible();
        await expect(mentions.getByRole("option", { name: "everyone" })).toHaveCount(count);
        await composer(b).press("Backspace");
        await expect(mentions).toHaveCount(0);

        await expectPoll(count);
    };
    await expect(() => expectOffered(0)).toPass({ timeout: 60_000 });

    // threads have permissions of their own, which let anyone post one
    await openGroup(b, groupId);
    await messageAction(b, text, "thread");
    await expectPoll(1);
    // and nobody can in a direct chat
    await openDirectChat(b, idA);
    await expect(composer(b)).toBeVisible();
    await expectPoll(0);

    await changeRole(a, groupId, idB, ADMIN, MEMBER);
    await expect(() => expectOffered(1)).toPass({ timeout: 60_000 });

    // and @everyone reaches the others by that name
    await openGroup(b, groupId);
    // the rich-text editor, in place of the plain text box it loads behind
    await expect(composer(b)).toHaveJSProperty("tagName", "DIV");
    await composer(b).pressSequentially("@every");
    await page
        .getByRole("listbox", { name: "People to mention" })
        .getByRole("option", { name: "everyone" })
        .click();
    const called = unique("all of you");
    await composer(b).pressSequentially(called);
    await submit(b);
    await expectMessage(a, called);
    await expect(messageRow(a, called)).toContainText("@everyone");
});

// a phone offers new channels in Manage, which is its owner's and admins'
test(
    "a community's member can make a channel only where the community lets members",
    { tag: "@desktop-only" },
    async ({ users, pair }) => {
        const { b } = pair;
        // their own person: a user can only ever make 10 communities
        const owner = await users.signedIn("owner", { diamond: true });
        for (const membersMakePrivateChannels of [true, false]) {
            const name = unique("channels");
            const communityId = await createCommunity(owner, name, { membersMakePrivateChannels });
            await b.page.goto(`/community/${communityId}`);
            await b.page
                .getByRole("region", { name: new RegExp(`^Previewing ${name}`) })
                .getByRole("button", { name: "Join community", exact: true })
                .click();
            await expect(b.page.getByText(`You joined ${name}`).first()).toBeVisible();

            await b.page.getByRole("button", { name: "More options" }).first().click();
            await expect(b.page.getByRole("menuitem", { name: "Leave community" })).toBeVisible();
            await expect(b.page.getByRole("menuitem", { name: "New channel" })).toHaveCount(
                membersMakePrivateChannels ? 1 : 0,
            );
            await expect(b.page.getByRole("menuitem", { name: "New user group" })).toHaveCount(0);
        }
    },
);
