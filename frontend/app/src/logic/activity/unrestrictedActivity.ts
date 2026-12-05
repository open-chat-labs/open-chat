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
