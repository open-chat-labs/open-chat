import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CatchUpGate, eventWindowTarget } from "./eventWindowTarget";

describe("eventWindowTarget (#10789)", () => {
    test("a target within the chat loads as it is, caught up or not", () => {
        expect(eventWindowTarget(5, 20, true)).toEqual({ kind: "load", messageIndex: 5 });
        expect(eventWindowTarget(5, 20, false)).toEqual({ kind: "load", messageIndex: 5 });
        expect(eventWindowTarget(20, 20, false)).toEqual({ kind: "load", messageIndex: 20 });
    });

    test("a target past the latest message moves down to it once caught up", () => {
        expect(eventWindowTarget(30, 20, true)).toEqual({ kind: "load", messageIndex: 20 });
    });

    test("a target past the latest message of a summary that may be stale waits", () => {
        expect(eventWindowTarget(30, 20, false)).toEqual({ kind: "await_catch_up" });
    });

    test("a chat with no message counts its latest as 0", () => {
        expect(eventWindowTarget(0, undefined, false)).toEqual({ kind: "load", messageIndex: 0 });
        expect(eventWindowTarget(3, undefined, true)).toEqual({ kind: "load", messageIndex: 0 });
        expect(eventWindowTarget(3, undefined, false)).toEqual({ kind: "await_catch_up" });
    });
});

describe("CatchUpGate", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test("is caught up before any pass", () => {
        expect(new CatchUpGate().caughtUp).toBe(true);
    });

    test("a pass begun is caught up once it settles", () => {
        const gate = new CatchUpGate();
        const pass = gate.begin();
        expect(gate.caughtUp).toBe(false);
        gate.settle(pass);
        expect(gate.caughtUp).toBe(true);
    });

    test("a pass that settles after another began doesn't count", () => {
        const gate = new CatchUpGate();
        const first = gate.begin();
        // the app came back while the first pass was in flight
        const second = gate.begin();
        gate.settle(first);
        expect(gate.caughtUp).toBe(false);
        gate.settle(second);
        expect(gate.caughtUp).toBe(true);
    });

    test("whenCaughtUp resolves at once when caught up", async () => {
        const resolved = vi.fn();
        void new CatchUpGate().whenCaughtUp(1000).then(resolved);
        await vi.advanceTimersByTimeAsync(0);
        expect(resolved).toHaveBeenCalled();
    });

    test("whenCaughtUp resolves as the pass settles", async () => {
        const gate = new CatchUpGate();
        const pass = gate.begin();
        const resolved = vi.fn();
        void gate.whenCaughtUp(1000).then(resolved);
        await vi.advanceTimersByTimeAsync(10);
        expect(resolved).not.toHaveBeenCalled();
        gate.settle(pass);
        await vi.advanceTimersByTimeAsync(0);
        expect(resolved).toHaveBeenCalled();
    });

    test("whenCaughtUp gives up after its timeout", async () => {
        const gate = new CatchUpGate();
        gate.begin();
        const resolved = vi.fn();
        void gate.whenCaughtUp(1000).then(resolved);
        await vi.advanceTimersByTimeAsync(999);
        expect(resolved).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(resolved).toHaveBeenCalled();
    });
});
