import type { EventWrapper, Message, ReadonlySet } from "@client";
import { flushSync } from "svelte";
import { PinnedMessages } from "./pinnedMessages.svelte";
import { UnexpiredPins } from "./unexpiredPins.svelte";

const SECOND = 1000;

function message(messageIndex: number, expiresIn?: number): EventWrapper<Message> {
    return {
        index: messageIndex,
        timestamp: BigInt(Date.now()),
        expiresAt: expiresIn === undefined ? undefined : Date.now() + expiresIn,
        event: { kind: "message", messageIndex, content: { kind: "text_content", text: "hi" } },
    } as EventWrapper<Message>;
}

describe("a pinned message whose time is up", () => {
    let cleanup = () => {};

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    // the pins, which the backend answers with those of `found`, a day each
    function start(
        pinned: () => ReadonlySet<number>,
        found: EventWrapper<Message>[],
        failing: () => boolean = () => false,
    ) {
        const loader = new PinnedMessages(
            {
                getMessagesByMessageIndex: () =>
                    failing()
                        ? Promise.reject(new Error("offline"))
                        : Promise.resolve({
                              events: found,
                              expiredEventRanges: [],
                              latestEventIndex: undefined,
                          }),
                groupMessagesByDate: (events: EventWrapper<Message>[]) => events.map((e) => [e]),
                unreadPinned: () => false,
                markPinnedMessagesRead: () => {},
                logError: () => {},
            },
            () => ({ kind: "group_chat", groupId: "g" }),
            () => undefined,
            { pinned, detailsLoaded: () => true, chatUpdated: () => 1n },
        );
        let pins!: UnexpiredPins;
        cleanup = $effect.root(() => {
            pins = new UnexpiredPins(loader);
        });
        flushSync();
        return { loader, pins };
    }

    test("#11295 invariant 1: leaves the list and the strip as its time comes", async () => {
        const [kept, going] = [message(1), message(2, 30 * SECOND)];
        const { loader, pins } = start(() => new Set([1, 2]), [kept, going]);
        await loader.sync();
        flushSync();
        vi.advanceTimersByTime(30 * SECOND - 1);
        flushSync();
        expect(pins.days).toEqual([[kept], [going]]);
        expect(pins.gone(2)).toBe(false);
        vi.advanceTimersByTime(1);
        flushSync();
        expect(pins.days).toEqual([[kept]]);
        expect(pins.gone(2)).toBe(true);
        expect(pins.gone(1)).toBe(false);
    });

    test("#11295 invariant 1: isn't in the strip if it had gone before the pins loaded", async () => {
        let pinned = new Set([1, 2]);
        const { loader, pins } = start(() => pinned, [message(1)]);
        // still on its way: it may be there
        expect(pins.gone(2)).toBe(false);
        await loader.sync();
        expect(pins.gone(2)).toBe(true);
        // one pinned since then isn't gone, only on its way
        pinned = new Set([1, 2, 3]);
        void loader.sync();
        expect(pins.gone(3)).toBe(false);
    });

    test("#11295 invariant 4: a load that fails hides no live pin and brings back no expired one", async () => {
        let pinned = new Set([1, 2, 3]);
        let failing = false;
        const [kept, unpinned] = [message(1), message(3)];
        const { loader, pins } = start(
            () => pinned,
            [kept, message(2, 30 * SECOND), unpinned],
            () => failing,
        );
        await loader.sync();
        vi.advanceTimersByTime(30 * SECOND);
        failing = true;
        pinned = new Set([1, 2]);
        await loader.sync();
        flushSync();
        expect(loader.messages.kind).toBe("error");
        expect(pins.days).toEqual([[kept]]);
        expect(pins.gone(1)).toBe(false);
        expect(pins.gone(2)).toBe(true);
    });
});
