import { expect, type User } from "./users";

// The user's own profile and settings: desktop's dialog of sections, a phone's You tab and its pages.

/** Opens one of the profile's sections (desktop) or the You tab's pages, by its row's name. */
export async function openProfile(
    { page, tree }: User,
    section: { desktop: string; mobile: string },
): Promise<void> {
    if (tree === "desktop") {
        await page.goto("/chats?profile");
        // the row's name can go on with what it's set to
        await page
            .getByRole("dialog")
            .getByRole("button", { name: new RegExp(`^${section.desktop}`) })
            .first()
            .click();
    } else {
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        await page.getByRole("button", { name: new RegExp(`^${section.mobile}`) }).click();
    }
}

/** Opens the list of ways to sign in to the account. */
export const openSignInMethods = (user: User): Promise<void> =>
    openProfile(user, { desktop: "Sign-in providers", mobile: "Account" });

/** Signs out from the profile, saying yes when asked. */
export async function signOut(user: User): Promise<void> {
    const { page, tree } = user;
    let confirm;
    if (tree === "desktop") {
        await page.goto("/chats?profile");
        await page.getByRole("button", { name: "Log out" }).click();
        const ask = page.getByRole("dialog").filter({ hasText: "Log out of OpenChat?" }).last();
        confirm = ask.getByRole("button", { name: "Log out" }).last();
    } else {
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        await page.getByRole("button", { name: "Sign out" }).click();
        confirm = page.getByRole("alertdialog").getByRole("button", { name: "Sign out" });
    }
    // it ends with the app starting again
    const restarted = page.waitForEvent("load");
    await confirm.click();
    await restarted;
}

/** Goes through the steps before an account is deleted, up to signing in again to confirm it. */
export async function askToDeleteAccount(user: User, username: string): Promise<void> {
    const { page, tree } = user;
    if (tree === "desktop") {
        await openProfile(user, { desktop: "Delete account", mobile: "" });
        await page.getByRole("button", { name: "Delete account…" }).click();
    } else {
        await openSignInMethods(user);
        await page.getByRole("button", { name: "Delete account", exact: true }).click();
    }
    for (const next of ["Continue anyway", "Still want to continue", "Keep going"]) {
        await page.getByRole("button", { name: next }).click();
    }
    const confirm = page.getByRole("button", {
        name: tree === "desktop" ? "Re-authenticate & delete" : "Sign in again & delete",
    });
    if (tree === "mobile") await expect(confirm).toBeDisabled();
    await page.getByPlaceholder(`@${username}`).fill(username);
    await confirm.click();
}
