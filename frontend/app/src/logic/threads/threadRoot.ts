import type { ChatEvent, EventWrapper } from "@client";

/**
 * Whether the chat's list has to go to the message in the URL. It does, unless the URL opens the
 * message's thread and the message is loaded: the client opens the thread from there. One that isn't
 * loaded (an old thread's, from a notification) has to be loaded by the list first (#11352).
 */
export function listGoesToMessage(
    messageIndex: number,
    threadOpen: boolean,
    events: EventWrapper<ChatEvent>[],
): boolean {
    return (
        !threadOpen ||
        !events.some(({ event }) => event.kind === "message" && event.messageIndex === messageIndex)
    );
}
