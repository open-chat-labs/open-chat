import type { ChatSummary } from "@client";

/**
 * The thread panel's chat name, under its "Thread" title: a group's or channel's name, a DM's
 * user's display name, nothing while no chat is selected. The real panel's and its loading
 * state's (#10705), so the name a selected chat has is drawn while the thread loads, not
 * shimmering.
 */
export function threadChatName(
    chat: ChatSummary | undefined,
    displayName: (userId: string) => string,
): string {
    if (chat === undefined) return "";
    return chat.kind === "direct_chat" ? displayName(chat.them.userId) : chat.name;
}
