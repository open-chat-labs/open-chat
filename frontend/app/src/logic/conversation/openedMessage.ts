import {
    findMessageById,
    type ChatEvent,
    type EventWrapper,
    type Message,
    type MessageContent,
} from "@client";

/** A message whose details are open over the conversation, as it was when they were opened. */
export type OpenedMessage<T extends MessageContent> = Pick<
    Message<T>,
    "sender" | "messageId" | "content"
>;

/**
 * What an opened message holds now, so its details follow it (a swap completing, a vote cast): as
 * it is among the events loaded, or as the open thread's root. As it was opened once it's no longer
 * there, or no longer of that kind (deleted).
 */
export function contentNow<T extends MessageContent>(
    opened: OpenedMessage<T>,
    events: EventWrapper<ChatEvent>[],
    root: EventWrapper<Message> | undefined,
): T {
    const now = findMessageById(opened.messageId, root === undefined ? events : [root, ...events])
        ?.event.content;
    return now?.kind === opened.content.kind ? (now as T) : opened.content;
}
