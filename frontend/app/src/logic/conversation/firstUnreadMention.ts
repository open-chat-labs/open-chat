import type { ChatSummary, Mention, OpenChat } from "@client";

/**
 * The chat's first mention of the reader they haven't read, which a conversation's go-to-mention
 * button goes to, as the old CurrentChat works it out. None in a thread or where the chat is read
 * only, as in the old trees. A caller works it out again as messages are read (messagesRead), so
 * it goes once that one is.
 */
export function firstUnreadMention(
    client: Pick<OpenChat, "getFirstUnreadMention">,
    chat: ChatSummary,
    { inThread, readonly }: { inThread: boolean; readonly: boolean },
): Mention | undefined {
    return inThread || readonly ? undefined : client.getFirstUnreadMention(chat);
}
