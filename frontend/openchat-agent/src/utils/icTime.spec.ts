import type { HttpAgent } from "@icp-sdk/core/agent";
import type { Principal } from "@icp-sdk/core/principal";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { PrizeContentInitial } from "@shared";
import { icNowNanos, READ_IC_TIME_TIMEOUT_MS, stampTransfer } from "./icTime";

const LEDGER = "2ouva-viaaa-aaaaq-aaamq-cai";
const DEVICE_NOW_MS = 1_791_565_000_000;
const nanos = (ms: number) => BigInt(ms) * 1_000_000n;

describe("reading the time on the IC", () => {
    let syncedWith: string[];
    let sync: () => Promise<void>;
    let timeDiffMsecs: number;

    const agent = {
        syncTime: ({ canisterId }: { canisterId: Principal }) => {
            syncedWith.push(canisterId.toText());
            return sync();
        },
        getTimeDiffMsecs: () => timeDiffMsecs,
    } as unknown as HttpAgent;

    beforeEach(() => {
        syncedWith = [];
        sync = () => Promise.resolve();
        timeDiffMsecs = 0;
        vi.spyOn(Date, "now").mockReturnValue(DEVICE_NOW_MS);
        vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test("the time is read from the ledger's subnet", async () => {
        timeDiffMsecs = -160_000;

        expect(await icNowNanos(agent, LEDGER)).toEqual(nanos(DEVICE_NOW_MS - 160_000));
        expect(syncedWith).toEqual([LEDGER]);
    });

    test("if the time can't be read, the agent's last reading is used", async () => {
        sync = () => Promise.reject(new Error("unreachable"));
        timeDiffMsecs = -160_000;

        expect(await icNowNanos(agent, LEDGER)).toEqual(nanos(DEVICE_NOW_MS - 160_000));
    });

    test("if the time has never been read, the device's clock is used", async () => {
        sync = () => Promise.reject(new Error("unreachable"));

        expect(await icNowNanos(agent, LEDGER)).toEqual(nanos(DEVICE_NOW_MS));
    });

    // The agent shares a reading between every caller, so one stuck on a dead connection would
    // otherwise hold up every payment after it
    test("a reading which doesn't complete is given up on", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        sync = () => new Promise(() => {});
        timeDiffMsecs = -160_000;

        const now = icNowNanos(agent, LEDGER);
        await vi.advanceTimersByTimeAsync(READ_IC_TIME_TIMEOUT_MS);

        expect(await now).toEqual(nanos(DEVICE_NOW_MS - 160_000));
    });
});

describe("stamping what a message pays with the time it's sent", () => {
    const attachedAt = 1_000_000;
    const minute = 60_000;
    const prize: PrizeContentInitial = {
        kind: "prize_content_initial",
        endDate: BigInt(attachedAt + minute),
        diamondOnly: false,
        lifetimeDiamondOnly: false,
        uniquePersonOnly: false,
        streakOnly: 0,
        minChitEarned: 0,
        minAccountAgeMs: 0,
        excludedUsers: [],
        transfer: {
            kind: "pending",
            ledger: LEDGER,
            token: "ICP",
            recipient: "g",
            amountE8s: 105n,
            feeE8s: 1n,
            createdAtNanos: nanos(attachedAt),
        },
        amount: 100n,
        fees: 7n,
        prizes: [60n, 40n],
    };

    // #11249 invariant 1: a one-minute prize (the old mobile builder offers one) left in the draft for
    // five would otherwise be sent already over
    test("a prize runs for the length picked from when it's sent, and nothing else of it changes", () => {
        const sentAt = attachedAt + 5 * minute;
        expect(stampTransfer(prize, nanos(sentAt))).toEqual({
            ...prize,
            endDate: BigInt(sentAt + minute),
            transfer: { ...prize.transfer, createdAtNanos: nanos(sentAt) },
        });
    });
});
