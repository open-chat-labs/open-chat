import { expect } from "@playwright/test";
import type { User } from "./users";

/** The button that opens CHIT, while today's is still to claim. */
export function claimButton({ page, tree }: User) {
    return page.getByRole("button", {
        name: tree === "desktop" ? /^Claim today's CHIT/ : "CHIT: today's claim is ready",
    });
}

/** Opens CHIT from the app's root, with today's still to claim (a dialog, or a pushed screen). */
export async function openChit(user: User): Promise<void> {
    await user.page.goto("/");
    await claimButton(user).click();
}

/** Claims today's CHIT from the app's root, leaving CHIT open. */
export async function claimChit(user: User): Promise<void> {
    const { page, tree } = user;
    await openChit(user);
    await page.getByRole("button", { name: /^Claim \d+ CHIT$/ }).click();
    await expect(
        tree === "desktop"
            ? page.getByRole("button", { name: /^Claimed today · 1 day streak/ })
            : page.getByText(/1 day streak|1-day streak|Streak\s*1/i).first(),
    ).toBeVisible();
}

/** Opens CHIT's settings, from the app's root. */
export async function openChitSettings({ page, tree }: User): Promise<void> {
    if (tree === "desktop") {
        await page.goto("/chats?profile=chit");
    } else {
        await page.goto("/");
        await page.getByRole("tab", { name: "You" }).click();
        // not the Chats tab's CHIT button, hidden under this one
        await page
            .getByRole("button", { name: /^CHIT( Off)?$/ })
            .filter({ visible: true })
            .click();
    }
}
