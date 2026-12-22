import type { ChatEvent, ChatSummary, EventWrapper } from "@client";
import { flushSync } from "svelte";
import { ConversationClock } from "./conversationClock.svelte";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

function prizeEndingIn(ms: number): EventWrapper<ChatEvent> {
    return {
        index: 1,
        timestamp: 0n,
        event: {
            kind: "message",
            content: { kind: "prize_content", endDate: BigInt(Date.now() + ms) },
        },
    } as EventWrapper<ChatEvent>;
}

const group = { kind: "group_chat", subtype: undefined } as ChatSummary;
const proposals = {
    kind: "group_chat",
    subtype: { kind: "governance_proposals" },
} as ChatSummary;

/** #10809 invariant 1: a prize whose end time has passed never offers Claim. */
describe("a conversation's clock", () => {
    let cleanup = () => {};

    function start(chat: ChatSummary, events: EventWrapper<ChatEvent>[]) {
        const watched = $state({ chat, events });
        let clock!: ConversationClock;
        cleanup = $effect.root(() => {
            clock = new ConversationClock(() => watched);
        });
        flushSync();
        return { clock, watched };
    }

    // the timer's due time passes, and the effects it set off run
    function advance(ms: number) {
        vi.advanceTimersByTime(ms);
        flushSync();
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    test("ticks every minute while a prize runs, as it ends, and then stops", () => {
        const { clock } = start(group, [prizeEndingIn(2.5 * MINUTE)]);
        advance(MINUTE - 1);
        expect(clock.tick).toBe(0);
        advance(1);
        expect(clock.tick).toBe(1);
        advance(MINUTE);
        expect(clock.tick).toBe(2);
        advance(30 * SECOND);
        expect(clock.tick).toBe(3);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("switched to a chat whose prize ends sooner, ticks as that prize ends", () => {
        const { clock, watched } = start(proposals, []);
        advance(10 * SECOND);
        watched.chat = group;
        watched.events = [prizeEndingIn(30 * SECOND)];
        flushSync();
        advance(30 * SECOND - 1);
        expect(clock.tick).toBe(0);
        advance(1);
        expect(clock.tick).toBe(1);
    });
});
