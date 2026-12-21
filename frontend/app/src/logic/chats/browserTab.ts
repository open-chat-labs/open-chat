import {
    mergeCombinedUnreadCounts,
    type ChatSummary,
    type CombinedUnreadCounts,
    type CommunitySummary,
    type UserLookup,
} from "@client";

/** What the browser tab shows: its title and its icon. */
export type BrowserTab = { title: string; icon: string };

/**
 * The browser tab for what is open and what is unread. The title is "OpenChat", then the open
 * community's name, then the open chat's (a direct chat's is the other person's). The number of
 * unread messages goes in front as "(N)", and the icon is the unread one while there are any.
 * Muted chats' messages don't count. The old trees' `Head`.
 */
export function browserTab(
    users: UserLookup,
    unread: CombinedUnreadCounts,
    chat: ChatSummary | undefined,
    community: CommunitySummary | undefined,
): BrowserTab {
    let title = "OpenChat";
    if (community !== undefined) {
        title = `${title} - ${community.name}`;
    }
    if (chat !== undefined) {
        title = `${title} - ${chat.kind === "direct_chat" ? directChatName(users, chat.them.userId) : chat.name}`;
    }
    const { unmuted } = mergeCombinedUnreadCounts(unread);
    return unmuted > 0
        ? { title: `(${unmuted}) ${title}`, icon: "/icon-unread.png" }
        : { title, icon: "/icon.png" };
}

function directChatName(users: UserLookup, userId: string): string {
    const user = users.get(userId);
    return user?.displayName ?? user?.username ?? "Direct chat";
}
