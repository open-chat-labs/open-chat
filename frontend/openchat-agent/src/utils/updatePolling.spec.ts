import { polling, type RequestId, RequestStatusResponseStatus } from "@icp-sdk/core/agent";
import { Principal } from "@icp-sdk/core/principal";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { updatePolling } from "./updatePolling";

describe("updatePolling", () => {
    const canisterId = Principal.fromText("rrkah-fqaaa-aaaaa-aaaaq-cai");
    const requestId = new Uint8Array([1, 2, 3]) as unknown as RequestId;
    const FIVE_MINUTES_MS = 5 * 60 * 1000;

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    async function wait(strategy: polling.PollStrategy): Promise<number> {
        const start = Date.now();
        const waited = strategy(canisterId, requestId, RequestStatusResponseStatus.Processing);
        // so that a strategy that gives up doesn't count as an unhandled rejection meanwhile
        waited.catch(() => undefined);
        await vi.runAllTimersAsync();
        await waited;
        return Date.now() - start;
    }

    // How long a strategy waits before each asking, where the asking itself takes `roundTrip`
    async function waits(
        strategy: polling.PollStrategy,
        count: number,
        roundTrip = 0,
    ): Promise<number[]> {
        const all: number[] = [];
        for (let i = 0; i < count; i++) {
            all.push(Math.round(await wait(strategy)));
            await vi.advanceTimersByTimeAsync(roundTrip);
        }
        return all;
    }

    // How many times a request that's never answered is asked for before the strategy gives up
    async function asksBeforeGivingUp(strategy: polling.PollStrategy): Promise<number> {
        // the SDK asks once before the strategy's first wait
        let asks = 1;
        for (;;) {
            try {
                await wait(strategy);
            } catch {
                return asks;
            }
            asks += 1;
        }
    }

    test("waits 400 ms before asking again, then 1.2 times as long each time", async () => {
        expect(await waits(updatePolling(), 8)).toEqual([400, 480, 576, 691, 829, 995, 1194, 1433]);
    });

    test("each wait starts when the last asking was answered", async () => {
        expect(await waits(updatePolling(), 3, 150)).toEqual([400, 480, 576]);
    });

    // The reason for it: the SDK's own strategy leaves 2 s before the second asking
    test("asks sooner than the SDK's own strategy every time", async () => {
        const since = (all: number[]) =>
            all.map((_, i) => all.slice(0, i + 1).reduce((a, b) => a + b));
        const ours = since(await waits(updatePolling(), 20));
        const sdk = since(await waits(polling.defaultStrategy(), 20));

        expect(sdk.slice(0, 3)).toEqual([2000, 3200, 4640]);
        expect(ours.slice(0, 3)).toEqual([400, 880, 1456]);
        expect(ours.every((time, i) => time < sdk[i])).toBe(true);
    });

    test("each call's waits start from the first", async () => {
        await waits(updatePolling(), 5);

        expect(await waits(updatePolling(), 1)).toEqual([400]);
    });

    test("gives up after five minutes, as the SDK's own strategy does", async () => {
        const strategy = updatePolling();
        await wait(strategy);
        vi.setSystemTime(Date.now() + FIVE_MINUTES_MS);

        await expect(wait(strategy)).rejects.toThrow(/timed out/);
    });

    // HttpAgent.update is handed the strategy before it sends the call, which the IC can hold for
    // several seconds before saying it has to be polled for
    test("the five minutes count from the first wait, not from when it was made", async () => {
        const strategy = updatePolling();
        vi.setSystemTime(Date.now() + FIVE_MINUTES_MS);

        expect(await wait(strategy)).toBe(400);
    });

    // What it costs: a few more requests than the SDK for a call that's never answered
    test("a call that's never answered is asked for 28 times, against the SDK's 23", async () => {
        expect(await asksBeforeGivingUp(updatePolling())).toBe(28);
        expect(await asksBeforeGivingUp(polling.defaultStrategy())).toBe(23);
    });
});
