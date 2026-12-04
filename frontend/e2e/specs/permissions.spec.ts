import { createPrivateGroup, groupOfTwo } from "../fixtures/groups";
import { composer, expectMessage, messageAction, sendText } from "../fixtures/messages";
import { expect, test } from "../fixtures/pair";
import { openGroup } from "../fixtures/routes";
import type { User } from "../fixtures/users";

// Roles and permissions (#10550 phase 3): what a role lets someone do, and what the group's
// permissions keep from them. The rules themselves are shared predicates (openchat-client), so
// these check that each tree applies them, end to end.

const unique = (label: string) =>
    `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// the client's roles, as numbers (openchat-shared)
const MEMBER = 1;
const ADMIN = 3;

/** Makes `name` an admin of the open group, through its members list. */
async function makeAdmin(owner: User, name: string) {
    if (owner.tree === "desktop") {
        await owner.page.getByRole("main").getByRole("button", { name: "More options" }).click();
        await owner.page.getByRole("menuitem", { name: /^(Manage group|Group details)$/ }).click();
        await owner.page.getByRole("dialog").getByRole("button", { name: "Members" }).click();
        // the row's ⋯ has no name of its own: it's the last button in the member's row
        const row = owner.page.getByRole("dialog").getByRole("button", { name: new RegExp(name) });
        await row.first().hover();
        await row.first().getByRole("button").last().click();
        await owner.page.getByRole("menuitem", { name: "Admin", exact: true }).click();
    } else {
        await owner.page.getByRole("button", { name: "Group details" }).click();
        await owner.page.getByRole("button", { name: /^Members/ }).click();
        await owner.page.getByRole("button", { name: `${name} options` }).click();
        await owner.page.getByRole("menuitem", { name: "Make admin" }).click();
    }
}

test("a member the owner makes an admin can pin messages", async ({ pair }) => {
    const { a, b, idB, nameB } = pair;
    const text = unique("pin it");
    const groupId = await groupOfTwo(a, b, idB, unique("roles"));
    await openGroup(a, groupId);
    await sendText(a, text);
    await expectMessage(b, text);

    await makeAdmin(a, nameB);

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

    const promoted = await a.page.evaluate(
        ({ groupId, idB, ADMIN, MEMBER }) =>
            window.__ocTest!.client.changeRole({ kind: "group_chat", groupId }, idB, ADMIN, MEMBER),
        { groupId, idB, ADMIN, MEMBER },
    );
    expect(promoted).toBe(true);

    await openGroup(b, groupId);
    const text = unique("now I can");
    await sendText(b, text);
    await openGroup(a, groupId);
    await expectMessage(a, text);
});
