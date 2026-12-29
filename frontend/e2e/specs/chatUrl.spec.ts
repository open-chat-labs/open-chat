import { createPrivateGroup } from "../fixtures/groups";
import { composerText } from "../fixtures/messages";
import { openGroup } from "../fixtures/routes";
import { expect, freshUsername, signUp, test, userIdOf } from "../fixtures/users";

// #11218: the same words on both trees, over a phone's Chats or desktop's Home
test("an unknown URL says Page not found, with a way back to the chats", async ({ users }) => {
    const { page, tree } = await users.signedIn("lost");
    await page.goto("/no/such/page/here");
    await expect(page.getByText("Page not found", { exact: true })).toBeVisible();
    await page
        .getByRole("button", { name: tree === "desktop" ? "Home" : "Chats", exact: true })
        .last()
        .click();
    await expect(page).toHaveURL(/\/chats/);
});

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

// #11241: both trees' websites show v3 desktop's marketing pages. Landing's own links are to its
// #sections, so those stay as they are
test("an old whitepaper link with a #section opens at that section", async ({ users }) => {
    const { page } = await users.add("reader");
    await page.goto("/whitepaper#3-4-2");
    await expect(page).toHaveURL(/\/whitepaper\?section=3-4-2$/);
    await expect(page.getByRole("heading", { name: "Voting and voting rewards" })).toBeInViewport();

    await page.goto("/features#landing-download");
    await expect(page.locator("#landing-download")).toBeAttached();
    await expect(page).toHaveURL(/\/features#landing-download$/);
});

// The installed web app's share target (public/openchat.webmanifest)
const shareUrl = (text: string, url: string) => `/share/?${new URLSearchParams({ text, url })}`;

// #11207 invariants 1 and 2
test("text shared to the installed web app goes to the chat picked", async ({ users }) => {
    const user = await users.signedIn("sharer");
    const { page } = user;
    const name = `Shared ${Date.now().toString(36)}`;
    const groupId = await createPrivateGroup(user, name, []);
    if (user.tree === "desktop") {
        // desktop opens the chat last opened: the very one that's shared to (#11476)
        await openGroup(user, groupId);
        await expect(page.getByRole("button", { name: "Manage group" })).toContainText(name);
    }
    const link = "https://example.com/?a=1&b=2";

    const picker = page.getByRole("dialog", { name: "Share to chat" });
    const shareTo = async (name: string, groupId: string) => {
        await page.goto(shareUrl("Look at this", link));
        await expect(picker).toBeVisible();
        // desktop's picker has what's shared in its URL while it's open
        if (user.tree === "mobile") await expect(page).toHaveURL(/\/(chats|favourite)$/);
        await picker.getByRole("option", { name }).click();
        // desktop offers to add a message first
        if (user.tree === "desktop") await picker.getByRole("button", { name: "Continue" }).click();
        await expect(page).toHaveURL(new RegExp(`${groupId}$`));
        await expect.poll(() => composerText(user)).toContain("Look at this");
        expect(await composerText(user)).toContain(link);
    };
    await shareTo(name, groupId);

    // going back doesn't ask again
    if (user.tree === "desktop") {
        // there's only something to go back to from a chat that wasn't the open one
        const other = `Other ${Date.now().toString(36)}`;
        await shareTo(other, await createPrivateGroup(user, other, []));
        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`${groupId}$`));
    } else {
        await page.goBack();
    }
    const row =
        user.tree === "desktop"
            ? page.getByRole("button", { name: "Manage group" }).filter({ hasText: name })
            : page.getByRole("button", { name: new RegExp(`^Private ${name}`) });
    await expect(row).toBeVisible();
    await expect(picker).toHaveCount(0);
    await page.reload();
    await expect(row).toBeVisible();
    await expect(picker).toHaveCount(0);
});

// #11207 invariant 3
test(
    "text shared to the installed web app while signed out waits for the sign-up",
    { tag: "@mobile-only" },
    async ({ users }) => {
        const user = await users.add("new-sharer");
        await signUp(user, freshUsername("sharer"), shareUrl("Look at this", ""));
        const picker = user.page.getByRole("dialog", { name: "Share to chat" });
        await expect(picker).toContainText("Look at this");
    },
);
