import type { ChatEvent, EventWrapper } from "@client";
import { expect, test } from "vitest";
import { listGoesToMessage } from "./threadRoot";

// #11352: a notification for a reply to an old message, tapped with its chat already open
test("the list goes to a thread's first message only when it isn't loaded, and to any other always", () => {
    const loaded = [
        { index: 9, event: { kind: "message", messageIndex: 7 } },
    ] as EventWrapper<ChatEvent>[];

    expect(listGoesToMessage(7, true, loaded)).toBe(false);
    expect(listGoesToMessage(0, true, loaded)).toBe(true);
    expect(listGoesToMessage(7, false, loaded)).toBe(true);
});
