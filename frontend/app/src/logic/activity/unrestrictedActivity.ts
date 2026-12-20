import {
    appStoreBuild,
    chatRestricted,
    type ChatIdentifier,
    type ChatSummary,
    type MessageActivityEvent,
} from "@client";

/**
 * The activity a build shows: in an app store build, nothing that happened in a restricted chat
 * (chatRestricted), whose row would show the chat's name and the message. An event whose chat
 * isn't known here yet is kept. Every other build shows it all.
 */
export function unrestrictedActivity(
    events: MessageActivityEvent[],
    lookupChat: (chatId: ChatIdentifier) => ChatSummary | undefined,
): MessageActivityEvent[] {
    if (!appStoreBuild) return events;
    return events.filter((event) => {
        const chat = lookupChat(event.messageContext.chatId);
        return chat === undefined || !chatRestricted(chat);
    });
}

/**
 * When all that's unread in the feed is hidden from this build: the time to mark the feed read up
 * to, the newest event's. `events` is the whole feed, newest first, and `shown` what
 * `unrestrictedActivity` kept of it. The summary counts what's hidden, so the tab bar's dot would
 * stay lit with no row to open and no "Mark all read" to clear it. Undefined while something
 * unread shows, or nothing hidden is unread.
 */
export function hiddenUnreadUpTo(
    events: MessageActivityEvent[],
    shown: MessageActivityEvent[],
    readUpTo: bigint,
): bigint | undefined {
    const unread = (event: MessageActivityEvent) => event.timestamp > readUpTo;
    if (events.length === shown.length || shown.some(unread)) return undefined;
    const newest = events[0];
    return newest !== undefined && unread(newest) ? newest.timestamp : undefined;
}
