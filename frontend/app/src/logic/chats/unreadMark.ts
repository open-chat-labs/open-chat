import type { UnreadCounts } from "@client";

/** Whether counts light a tab or a rail item: unread messages not muted, or a mention. */
export function unreadLit({ unmuted, mentions }: UnreadCounts): boolean {
    return unmuted > 0 || mentions;
}

/** A tab's or rail item's unread mark: its number, or the dot where there's none to show. */
export type UnreadMark = { dot: boolean; count?: number };

/**
 * The mark for a list of chats (the web rail's Chats and Favourites, the native Chats tab): how
 * many have unread messages, muted ones left out. A mention lights it in a muted chat too, as a dot
 * with no number.
 */
export function chatsUnreadMark(counts: UnreadCounts): UnreadMark {
    if (!unreadLit(counts)) return { dot: false };
    return counts.unmuted > 0 ? { dot: true, count: counts.unmuted } : { dot: true };
}
