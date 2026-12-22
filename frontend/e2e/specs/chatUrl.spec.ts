import { createPrivateGroup } from "../fixtures/groups";
import { openGroup } from "../fixtures/routes";
import { expect, test, userIdOf } from "../fixtures/users";

// #11218: desktop's page has the same words over a Home button
test(
    "an unknown URL says Page not found, with a way back to the chats",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const { page } = await users.signedIn("lost");
        await page.goto("/no/such/page/here");
        await expect(page.getByText("Page not found", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Chats", exact: true }).click();
        await expect(page).toHaveURL(/\/chats$/);
    },
);

// #10557 invariant 1: loading the app at a chat's URL opens that chat, whatever the app selected
// before. A chat the list doesn't hold yet (here a group the guest is invited to, which has to be
// previewed) is still loading when the chat list's first updates come in, and those mustn't count
// it as gone. Holding the group's own requests back makes sure they come in first.
test("a chat's URL opens that chat while the chat list updates around it", async ({ users }) => {
    const [owner, guest] = await Promise.all([users.signedIn("owner"), users.signedIn("guest")]);
    const guestId = await userIdOf(guest);
    const groupId = await createPrivateGroup(owner, `e2e ${Date.now().toString(36)}`, [guestId!]);

    await guest.context.route(`**/canister/${groupId}/**`, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        await route.continue();
    });
    await openGroup(guest, groupId);

    await expect(guest.page.getByRole("button", { name: /^Join/ }).first()).toBeVisible();
    expect(guest.page.url()).toContain(groupId);
});
