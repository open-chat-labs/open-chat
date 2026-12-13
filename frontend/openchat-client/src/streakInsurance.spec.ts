import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The constructor starts an auth client against IndexedDB; keep it inert
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: { create: () => new Promise(() => {}) },
}));

import {
    ErrorCode,
    anonymousUser,
    type PayForStreakInsuranceResponse,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    chitStateStore,
    currentUserStore,
    pinNumberFailureStore,
    pinNumberRequiredStore,
    pinNumberResolverStore,
} from "./state";
import { WorkerAgent } from "./workerAgent";

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
    } as unknown as OpenChatConfig;
}

describe("buying streak insurance", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];
    let response: PayForStreakInsuranceResponse;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        sent = [];
        response = { kind: "success" };
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            if (req.kind !== "payForStreakInsurance") return new Promise(() => {});
            sent.push(req);
            return Promise.resolve(response);
        }) as never);
        pinNumberRequiredStore.set(true);
        streakUntil(BigInt(Date.now() + 60_000));
    });

    function streakUntil(streakEnds: bigint) {
        chitStateStore.update((chit) => ({ ...chit, streak: 3, streakEnds }));
    }

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        pinNumberRequiredStore.set(undefined);
        pinNumberFailureStore.set(undefined);
        chitStateStore.update((chit) => ({ ...chit, streak: 0, streakEnds: 0n }));
    });

    // #11049 invariant 1: the approval's fee would be spent before the backend refused it
    test("with no streak, or one that's ended, the PIN isn't asked for and nothing is sent", async () => {
        streakUntil(BigInt(Date.now() - 1));

        const resp = await client.payForStreakInsurance(2, 300n);

        expect(resp).toMatchObject({ kind: "error", code: ErrorCode.NoActiveStreak });
        expect(pinNumberResolverStore.value).toBeUndefined();
        expect(sent).toEqual([]);
    });

    // #11037 invariant 1: insurance is never bought without the PIN prompt's approval when a PIN is set
    test("with a PIN set, nothing is bought until it's given, and then with that PIN", async () => {
        const outcome = client.payForStreakInsurance(2, 300n);
        expect(sent).toEqual([]);

        pinNumberResolverStore.value?.resolve("123456");

        expect(await outcome).toEqual({ kind: "success" });
        expect(sent).toEqual([
            {
                kind: "payForStreakInsurance",
                additionalDays: 2,
                expectedPrice: 300n,
                pin: "123456",
            },
        ]);
    });

    // #11037 invariant 1
    test("dismissing the PIN prompt buys nothing", async () => {
        const outcome = client.payForStreakInsurance(2, 300n);
        pinNumberResolverStore.value?.reject();

        await expect(outcome).rejects.toBe("cancelled");
        expect(sent).toEqual([]);
    });

    // #11037 invariant 2
    test("a PIN that's refused is recorded, so the screen can say so", async () => {
        response = { kind: "error", code: ErrorCode.PinIncorrect, message: undefined };
        const outcome = client.payForStreakInsurance(2, 300n);
        pinNumberResolverStore.value?.resolve("000000");

        expect(await outcome).toEqual(response);
        expect(pinNumberFailureStore.value?.kind).toBe("pin_incorrect");
    });
});
