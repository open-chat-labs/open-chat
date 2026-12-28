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

    test("a session's first pass catches up once it settles", () => {
        const gate = new CatchUpGate();
        const pass = gate.startPass(true);
        expect(pass).toBeDefined();
        expect(gate.caughtUp).toBe(false);
        gate.settle(pass!);
        expect(gate.caughtUp).toBe(true);
    });

    test("a later pass doesn't catch up, unless one is owed", () => {
        const gate = new CatchUpGate();
        gate.settle(gate.startPass(true)!);
        expect(gate.startPass(false)).toBeUndefined();
        expect(gate.caughtUp).toBe(true);
    });

    test("the app coming back puts the chats behind until the next pass settles", () => {
        const gate = new CatchUpGate();
        gate.settle(gate.startPass(true)!);
        gate.owe();
        expect(gate.caughtUp).toBe(false);
        const pass = gate.startPass(false);
        expect(pass).toBeDefined();
        expect(gate.caughtUp).toBe(false);
        gate.settle(pass!);
        expect(gate.caughtUp).toBe(true);
        // owed once only
        expect(gate.startPass(false)).toBeUndefined();
    });

    test("a pass in flight as the app comes back doesn't end the catch-up", () => {
        const gate = new CatchUpGate();
        const inFlight = gate.startPass(true)!;
        gate.owe();
        gate.settle(inFlight);
        expect(gate.caughtUp).toBe(false);
        const next = gate.startPass(false)!;
        gate.settle(next);
        expect(gate.caughtUp).toBe(true);
    });

    // #11362: what the UI is told (chatsCaughtUpStore) goes with the gate
    test("announces falling behind and catching up", () => {
        const told: boolean[] = [];
        const gate = new CatchUpGate((caughtUp) => told.push(caughtUp));
        gate.settle(gate.startPass(true)!);
        expect(told).toEqual([false, true]);
        gate.owe();
        expect(told.at(-1)).toBe(false);
        gate.settle(gate.startPass(false)!);
        expect(told.at(-1)).toBe(true);
    });

    test("a pass superseded by a newer one doesn't count", () => {
        const gate = new CatchUpGate();
        const first = gate.startPass(true)!;
        const second = gate.startPass(true)!;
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
        const pass = gate.startPass(true)!;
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
        gate.owe();
        const resolved = vi.fn();
        void gate.whenCaughtUp(1000).then(resolved);
        await vi.advanceTimersByTimeAsync(999);
        expect(resolved).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(resolved).toHaveBeenCalled();
    });
});
