import type { ChatEvent, ChatSummary, EventWrapper } from "@client";
import { untrack } from "svelte";
import { nextClockTick } from "./messageRow";

type Watched = { chat: ChatSummary | undefined; events: readonly EventWrapper<ChatEvent>[] };

/**
 * A conversation's clock, for its cards' countdowns (every tree's): `tick` moves on when
 * `nextClockTick` says, every minute in a proposals chat or while a prize runs and as a prize ends,
 * and stops while nothing counts down. The screen makes its rows' context again on each tick, and
 * the rows key on the time left (`RowCache`), so a proposal stops offering a vote at its deadline
 * and a prize stops offering Claim at its end. Made while the component initialises.
 */
export class ConversationClock {
    tick: number = $state(0);

    constructor(watched: () => Watched) {
        const next = () => {
            const { chat, events } = watched();
            return nextClockTick(chat, events, Date.now());
        };
        // read again on each tick, so the clock stops once the last countdown ends
        const ticking = $derived.by(() => {
            void this.tick;
            return next() !== undefined;
        });
        $effect(() => {
            void this.tick;
            if (!ticking) return;
            const delay = untrack(next);
            if (delay === undefined) return;
            const timer = setTimeout(() => (this.tick += 1), delay);
            return () => clearTimeout(timer);
        });
    }
}
