import type { ChatEvent, EventWrapper, Message } from "@client";
import { flushSync } from "svelte";
import { ConversationClock } from "./conversationClock.svelte";
import { unexpired } from "./disappearing";
import { closeExpiredThread } from "./threadExpiry.svelte";

const SECOND = 1000;

function message(messageId: bigint, expiresIn?: number): EventWrapper<Message> {
    return {
        index: Number(messageId),
        timestamp: BigInt(Date.now()),
        expiresAt: expiresIn === undefined ? undefined : Date.now() + expiresIn,
        event: { kind: "message", messageId, content: { kind: "text_content", text: "hi" } },
    } as EventWrapper<Message>;
}

describe("a disappearing message's time coming while it's on screen", () => {
    let cleanup = () => {};

    function advance(ms: number) {
        vi.advanceTimersByTime(ms);
        flushSync();
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    test("#11244 invariant 1: it leaves the open chat then, and the others stay", () => {
        const all: EventWrapper<ChatEvent>[] = [message(1n), message(2n, 90 * SECOND)];
        let shown: EventWrapper<ChatEvent>[] = [];
        cleanup = $effect.root(() => {
            const clock = new ConversationClock(() => ({ chat: undefined, events: all }));
            $effect(() => {
                void clock.tick;
                shown = unexpired(all, Date.now(), () => false);
            });
        });
        flushSync();
        advance(90 * SECOND - 1);
        expect(shown).toBe(all);
        advance(1);
        expect(shown).toEqual([all[0]]);
    });

    test("a message that was never sent stays past its time, with its Retry", () => {
        const [sent, unsent] = [message(1n, SECOND), message(2n, SECOND)];
        const later = Date.now() + 2 * SECOND;
        expect(unexpired([sent, unsent], later, (id) => id === 2n)).toEqual([unsent]);
    });

    test("#11244 invariant 2: the open thread on it closes then, once", () => {
        const close = vi.fn();
        const thread = $state<{ root: EventWrapper<Message> | undefined }>({
            root: message(1n, 30 * SECOND),
        });
        cleanup = $effect.root(() => closeExpiredThread(() => thread.root, close));
        flushSync();
        advance(30 * SECOND - 1);
        expect(close).not.toHaveBeenCalled();
        advance(1);
        expect(close).toHaveBeenCalledTimes(1);
        // its root changes (a reaction) before the thread has gone
        thread.root = { ...thread.root! };
        flushSync();
        expect(close).toHaveBeenCalledTimes(1);
    });

    test("#11244 invariant 2: a thread under another screen closes when it's on top again", () => {
        const close = vi.fn();
        const state = $state({ onTop: false });
        const root = message(1n, 30 * SECOND);
        cleanup = $effect.root(() =>
            closeExpiredThread(() => (state.onTop ? root : undefined), close),
        );
        flushSync();
        advance(60 * SECOND);
        expect(close).not.toHaveBeenCalled();
        state.onTop = true;
        flushSync();
        expect(close).toHaveBeenCalledTimes(1);
    });
});
