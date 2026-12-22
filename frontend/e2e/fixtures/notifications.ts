import { expect, type User } from "./users";

const OFFER = "Would you like to enable notifications?";

/** The app's offer of notifications: the question it asks, on either tree. */
export function notificationsOffer(user: User) {
    return user.page.getByText(OFFER);
}

/**
 * Makes `user`'s browser one that has never been asked about notifications, from its next load on.
 * The suite's headless browser blocks them outright, and a blocked browser is offered nothing.
 */
export async function neverAskedAboutNotifications(user: User): Promise<void> {
    await user.context.addInitScript(() => {
        Object.defineProperty(Notification, "permission", { get: () => "default" });
    });
}

/** Says no to the offer: the bar's dismiss on desktop, the alert's No thanks on mobile. */
export async function declineNotifications(user: User): Promise<void> {
    const { page, tree } = user;
    if (tree === "desktop") {
        await page
            .getByRole("status")
            .filter({ hasText: OFFER })
            .getByRole("button", { name: "Dismiss" })
            .click();
    } else {
        await page.getByRole("alertdialog").getByRole("button", { name: "No thanks" }).click();
    }
    await expect(notificationsOffer(user)).toBeHidden();
}
