import { expect, type User } from "./users";

/** Opens the direct chat with `userId`, by its URL. */
export async function openDirectChat(user: User, userId: string): Promise<void> {
    await user.page.goto(user.tree === "desktop" ? `/chats/user/${userId}` : `/user/${userId}`);
}

/** Goes to `href` from inside the app, as a link in it does, which keeps what it holds. */
export async function followLink(user: User, href: string): Promise<void> {
    await user.page.evaluate((href) => {
        const link = document.createElement("a");
        link.href = href;
        document.body.append(link);
        link.click();
        link.remove();
    }, href);
}

/** Opens the direct chat with `userId` from inside the app, which keeps what it holds. */
export async function goToDirectChat(user: User, userId: string): Promise<void> {
    await followLink(user, user.tree === "desktop" ? `/chats/user/${userId}` : `/user/${userId}`);
}

/** Opens a group by its URL. */
export async function openGroup(user: User, groupId: string): Promise<void> {
    await user.page.goto(user.tree === "desktop" ? `/chats/group/${groupId}` : `/group/${groupId}`);
}

/** Closes the dialog or sheet on top with Escape, as closeSheet does. */
export const escapeSheet = (user: User): Promise<void> =>
    closeSheet(user, () => user.page.keyboard.press("Escape"));

/**
 * Closes the dialog or sheet on top with `close`, ready for a page.goto() straight after. On v3
 * mobile an open sheet has an entry in the history, which the app goes back over just after the
 * sheet closes (native/shell/backEntries.ts). Chrome aborts a load that's started when that happens
 * (net::ERR_ABORTED, #11260), and only a script is quick enough to start one. So this waits until
 * the history is on the entry under the sheet's.
 */
export async function closeSheet(user: User, close: () => Promise<void>): Promise<void> {
    const { page, tree } = user;
    if (tree === "desktop") {
        await close();
        return;
    }
    const layer = () => page.evaluate((): number => history.state?.layer ?? 0);
    // the entry is pushed just after the sheet opens
    await expect.poll(layer).toBeGreaterThan(0);
    const open = await layer();
    await close();
    await expect.poll(layer).toBe(open - 1);
}
