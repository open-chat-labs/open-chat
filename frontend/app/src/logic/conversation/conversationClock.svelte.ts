import type { ChatEvent, ChatSummary, EventWrapper } from "@client";
import { nextClockTick, PROPOSAL_CLOCK_MS } from "./messageRow";

type Watched = { chat: ChatSummary | undefined; events: readonly EventWrapper<ChatEvent>[] };

/**
 * A conversation's clock, for its cards' countdowns (every tree's): `tick` moves on when
 * `nextClockTick` says, every minute in a proposals chat or while a prize, an open swap offer or
 * a disappearing message runs and as one ends, and stops while nothing counts down. The screen makes its rows' context again on each tick, and
 * the rows key on the time left (`RowCache`), so a proposal stops offering a vote at its deadline,
 * a prize Claim at its end and a swap offer Accept as it runs out. Made while the component initialises.
 */
export class ConversationClock {
    tick: number = $state(0);

    constructor(watched: () => Watched) {
        // when the clock last ticked (or started): the minute is counted from it, so events that
        // change more often than that don't keep putting the next tick off
        let last = Date.now();
        // scheduled again on each tick and as the chat or its events change (another chat, a
        // prize arriving), so a prize that ends sooner than the next minute ticks as it ends
        $effect(() => {
            void this.tick;
            const { chat, events } = watched();
            const now = Date.now();
            const next = nextClockTick(chat, events, now);
            if (next === undefined) {
                last = now;
                return;
            }
            const delay = Math.max(0, Math.min(next, last + PROPOSAL_CLOCK_MS - now));
            const timer = setTimeout(() => {
                last = Date.now();
                this.tick += 1;
            }, delay);
            return () => clearTimeout(timer);
        });
    }
}
