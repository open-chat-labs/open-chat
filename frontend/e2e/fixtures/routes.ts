import type { User } from "./users";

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

/** Opens a group by its URL, with `query` on it (`?autojoin`) if given. */
export async function openGroup(user: User, groupId: string, query = ""): Promise<void> {
    const path = user.tree === "desktop" ? `/chats/group/${groupId}` : `/group/${groupId}`;
    await user.page.goto(`${path}${query}`);
}
