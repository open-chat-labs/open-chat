import type { EphemeralMessageEvent, MessageContext } from "@client";
import { EphemeralReply } from "./ephemeralReply.svelte";

const MINUTE = 60_000;
const at: MessageContext = { chatId: { kind: "group_chat", groupId: "a-group" } };
const reply = { scope: { kind: "chat_scope", ...at } } as EphemeralMessageEvent;

describe("a bot's private reply over the composer", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test("it's there for a minute, then goes", () => {
        const shown = new EphemeralReply();
        shown.received(reply, at, false);
        vi.advanceTimersByTime(MINUTE - 1);
        expect(shown.event).toEqual(reply);
        vi.advanceTimersByTime(1);
        expect(shown.event).toBeUndefined();
    });

    test("the minute waits while the app is hidden", () => {
        const shown = new EphemeralReply();
        shown.received(reply, at, false);
        vi.advanceTimersByTime(MINUTE / 2);
        shown.visibilityChanged(true);
        vi.advanceTimersByTime(2 * MINUTE);
        shown.visibilityChanged(false);
        vi.advanceTimersByTime(MINUTE / 2 - 1);
        expect(shown.event).toEqual(reply);
        vi.advanceTimersByTime(1);
        expect(shown.event).toBeUndefined();
    });
});
