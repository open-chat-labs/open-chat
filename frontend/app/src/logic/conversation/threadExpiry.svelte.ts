import type { EventWrapper, Message } from "@client";
import { untrack } from "svelte";
import { ConversationClock } from "./conversationClock.svelte";
import { hasExpired } from "./disappearing";

/**
 * Closes an open thread as its root, a disappearing message, reaches its time: `close` is called
 * once for each root. `root` is the open thread's, or none while it can't be closed (another screen
 * over it), when it closes as soon as it can be. Called while the component initialises.
 */
export function closeExpiredThread(
    root: () => EventWrapper<Message> | undefined,
    close: () => void,
): void {
    const clock = new ConversationClock(() => {
        const evt = root();
        return { chat: undefined, events: evt === undefined ? [] : [evt] };
    });
    // the root can be a new object before the thread has gone (its reply count, a reaction)
    let closed: bigint | undefined;
    $effect(() => {
        void clock.tick;
        const evt = root();
        if (evt === undefined || !hasExpired(evt, Date.now())) return;
        if (evt.event.messageId === closed) return;
        closed = evt.event.messageId;
        untrack(close);
    });
}
