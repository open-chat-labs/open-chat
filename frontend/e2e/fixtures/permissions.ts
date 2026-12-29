import { expect, type Locator } from "@playwright/test";
import { openGroupDetails } from "./groups";
import type { User } from "./users";

/** The lowest role a permission can be given to that specs use, as each tree's menu names it. */
const ROLES = {
    admin: { desktop: /^Admin$/, mobile: /^Admins and up$/ },
    // the web's Create dialog calls it Members, its Manage dialog Everyone
    everyone: { desktop: /^(Everyone|Members)$/, mobile: /^Everyone$/ },
};

/** Opens the open group's permissions, in its settings. */
export async function openPermissions(user: User): Promise<void> {
    await openGroupDetails(user);
    await user.page.getByRole("button", { name: /^Permissions/ }).click();
}

/** The row of the open permissions whose role is `label`'s, on its button. */
export function permission({ page, tree }: User, label: string): Locator {
    return tree === "mobile"
        ? page.getByRole("button", { name: new RegExp(`^${label}`) })
        : page
              .getByRole("dialog")
              .getByText(label, { exact: true })
              .locator("xpath=following-sibling::*[1]");
}

/** Gives the open permissions' `label` to `role` and up, unsaved. */
export async function setPermission(
    user: User,
    label: string,
    role: keyof typeof ROLES,
): Promise<void> {
    const choice = user.page
        .getByRole("menu")
        .getByRole(user.tree === "mobile" ? "menuitemradio" : "button", {
            name: ROLES[role][user.tree],
        });
    // a menu still closing takes the click that would open the next one
    await expect(async () => {
        if (!(await choice.isVisible())) await permission(user, label).click();
        await choice.click({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
}
