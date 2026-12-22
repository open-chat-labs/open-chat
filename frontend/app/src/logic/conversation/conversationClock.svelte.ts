import type { ChatEvent, ChatSummary, EventWrapper } from "@client";
import { nextClockTick, PROPOSAL_CLOCK_MS } from "./messageRow";

type Watched = { chat: ChatSummary | undefined; events: readonly EventWrapper<ChatEvent>[] };

/**
 * A conversation's clock, for its cards' countdowns (every tree's): `tick` moves on when
 * `nextClockTick` says, every minute in a proposals chat or while a prize, an open swap offer or
 * a disappearing message runs and as one ends, and stops while nothing counts down. The screen makes its rows' context again on each tick, and
 * the rows key on the time left (`RowCache`), so a proposal stops offering a vote at its deadline,
 * a prize Claim at its end and a swap offer Accept as it runs out. `now` is the time as of the last
 * tick or change to the events. The next tick is worked out from it, so whatever drops messages
 * whose time is up must use it too: with a reading of its own, one whose time comes between the
 * two would get no tick, and stay. Made while the component initialises.
 */
export class ConversationClock {
    tick: number = $state(0);
    #events = $derived.by(() => this.watched().events);
    readonly now: number = $derived.by(() => {
        void this.tick;
        void this.#events;
        return Date.now();
    });

    constructor(private watched: () => Watched) {
        // when the clock last ticked (or started): the minute is counted from it, so events that
        // change more often than that don't keep putting the next tick off
        let last = Date.now();
        // scheduled again on each tick and as the chat or its events change (another chat, a
        // prize arriving), so a prize that ends sooner than the next minute ticks as it ends
        $effect(() => {
            void this.tick;
            const { chat, events } = watched();
            const now = this.now;
            const next = nextClockTick(chat, events, now);
            if (next === undefined) {
                last = now;
                return;
            }
            const due = Math.min(now + next, last + PROPOSAL_CLOCK_MS);
            const delay = Math.max(0, due - Date.now());
            const timer = setTimeout(() => {
                last = Date.now();
                this.tick += 1;
            }, delay);
            return () => clearTimeout(timer);
        });
    }
}
