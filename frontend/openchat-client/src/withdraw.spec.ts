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

import { LEDGER_CANISTER_CHAT, anonymousUser, type Withdrawal, type WorkerRequest } from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore, pinNumberRequiredStore, pinNumberResolverStore } from "./state";
import { CatchUpGate } from "./utils/eventWindowTarget";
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

const withdrawal: Withdrawal = {
    ledger: LEDGER_CANISTER_CHAT,
    symbol: "CHAT",
    route: { kind: "ledger" },
    to: "dfdal-2uaaa-aaaaa-qaama-cai",
    amount: 1_000_000n,
    fee: 100_000n,
};

describe("withdrawing from the wallet", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        sent = [];
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            switch (req.kind) {
                case "withdrawCryptocurrency":
                    return Promise.resolve({ kind: "completed", blockIndex: 7n });
                case "refreshAccountBalance":
                    return Promise.resolve(0n);
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        pinNumberRequiredStore.set(undefined);
    });

    // Invariant: nothing is sent to the account of a user id in a MultiUser canister, since no one can
    // sign for it. Taken from `UserId::new_indexed` in backend/libraries/types/src/user.rs
    test("an address which is a MultiUser canister user's id is refused and nothing is sent", async () => {
        expect(await client.withdraw({ ...withdrawal, to: "qp43m-xeaaa-aaaaa-qaama-daa" })).toEqual(
            {
                kind: "failed",
                message: expect.objectContaining({ key: "cryptoAccount.sendToUserId" }),
            },
        );
        expect(sent).toEqual([]);
    });

    // Invariant: once a withdrawal has gone, the ledger's balance is refreshed, on both trees.
    // Invariant (#10826 1): it names the ledger block it went in, for the web wallet's pending row
    test("a withdrawal that goes through names its block and refreshes the ledger's balance", async () => {
        expect(await client.withdraw(withdrawal)).toEqual({ kind: "sent", blockIndex: 7n });

        await vi.waitFor(() =>
            expect(sent).toContainEqual(
                expect.objectContaining({
                    kind: "refreshAccountBalance",
                    ledger: LEDGER_CANISTER_CHAT,
                }),
            ),
        );
        expect(sent.filter((r) => r.kind === "withdrawCryptocurrency")).toHaveLength(1);
    });

    // Invariant: a user who dismisses the PIN prompt sends nothing, and is told nothing failed
    test("dismissing the PIN prompt sends nothing and reports the withdrawal as cancelled", async () => {
        pinNumberRequiredStore.set(true);

        const outcome = client.withdraw(withdrawal);
        pinNumberResolverStore.value?.reject();

        expect(await outcome).toEqual({ kind: "cancelled" });
        expect(sent.filter((r) => r.kind === "withdrawCryptocurrency")).toEqual([]);
    });

    // Invariant: a payment made before the server has said whether the user has a PIN waits to
    // hear, rather than going by what was cached
    test.each([undefined, false])(
        "before the chats have caught up, with the PIN setting %s, nothing is sent until it is known",
        async (cached) => {
            pinNumberRequiredStore.set(cached);
            const caughtUp = vi
                .spyOn(CatchUpGate.prototype, "caughtUp", "get")
                .mockReturnValue(false);
            let arrived = () => {};
            vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
                new Promise((resolve) => (arrived = resolve)),
            );

            const outcome = client.withdraw(withdrawal);
            await new Promise((resolve) => setTimeout(resolve));
            expect(sent).toEqual([]);

            pinNumberRequiredStore.set(true);
            caughtUp.mockReturnValue(true);
            arrived();
            await vi.waitFor(() => expect(pinNumberResolverStore.value).toBeDefined());
            expect(sent).toEqual([]);
            pinNumberResolverStore.value?.resolve("123456");

            expect(await outcome).toEqual({ kind: "sent", blockIndex: 7n });
            expect(sent).toContainEqual(
                expect.objectContaining({ kind: "withdrawCryptocurrency", pin: "123456" }),
            );
        },
    );

    // Invariant: a payment is never sent without a PIN because the server didn't answer in time
    test("a user whose PIN setting never arrives is asked for a PIN", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockResolvedValue();

        const outcome = client.withdraw(withdrawal);
        await vi.waitFor(() => expect(pinNumberResolverStore.value).toBeDefined());
        pinNumberResolverStore.value?.reject();

        expect(await outcome).toEqual({ kind: "cancelled" });
        expect(sent.filter((r) => r.kind === "withdrawCryptocurrency")).toEqual([]);
    });

    // Invariant: a payment waiting on the PIN always ends, whatever else asks for it meanwhile
    test("a second payment's PIN prompt gives up the first's, and only the second is sent", async () => {
        pinNumberRequiredStore.set(true);

        const first = client.withdraw(withdrawal);
        const replaced = pinNumberResolverStore.value;
        const second = client.withdraw({ ...withdrawal, amount: 2_000_000n });
        expect(await first).toEqual({ kind: "cancelled" });
        // the first's PIN, entered as it was replaced
        replaced?.resolve("654321");
        pinNumberResolverStore.value?.resolve("123456");

        expect(await second).toEqual({ kind: "sent", blockIndex: 7n });
        expect(sent.filter((r) => r.kind === "withdrawCryptocurrency")).toEqual([
            expect.objectContaining({
                domain: expect.objectContaining({ amountE8s: 2_000_000n }),
                pin: "123456",
            }),
        ]);
    });
});
