import type { EventWrapper, Message } from "@client";
import { ConversationClock } from "../conversation/conversationClock.svelte";
import { hasExpired } from "../conversation/disappearing";
import type { PinnedMessages } from "./pinnedMessages.svelte";

/**
 * A chat's pinned messages without the disappearing ones whose time is up, which go as it comes.
 * The backend keeps a message pinned after it's gone. Made while the component initialises.
 */
export class UnexpiredPins {
    #loaded = $derived.by(() => {
        const messages = this.pinned.messages;
        return messages.kind === "success" ? messages.data : [];
    });
    #clock = new ConversationClock(() => ({ chat: undefined, events: this.#events }));
    #events = $derived(this.#loaded.flat());

    /** Those to show, by day, oldest first (none until they've loaded). A day left with none goes. */
    readonly days: EventWrapper<Message>[][] = $derived(
        this.#loaded
            .map((day) => day.filter((evt) => !hasExpired(evt, this.#clock.now)))
            .filter((day) => day.length > 0),
    );
    #shown = $derived(new Set(this.days.flat().map((evt) => evt.event.messageIndex)));

    constructor(private pinned: Pick<PinnedMessages, "messages" | "askedFor">) {}

    /**
     * Whether a pin has no message to show any more: its time is up, or it was already gone when
     * the pins loaded. Not one that hasn't been asked for yet.
     */
    gone(messageIndex: number): boolean {
        return this.pinned.askedFor(messageIndex) && !this.#shown.has(messageIndex);
    }
}
