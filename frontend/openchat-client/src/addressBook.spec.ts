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

import { anonymousUser } from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore, namedAccountsLoadedStore, namedAccountsStore } from "./state";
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

describe("loading the address book", () => {
    let client: OpenChat;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        namedAccountsStore.set([]);
        namedAccountsLoadedStore.set(false);
    });

    test("#11058 invariant 1: it counts as loaded only once a load succeeds", async () => {
        const accounts = [{ name: "Cold", account: "2vxsx-fae" }];
        const send = vi.spyOn(WorkerAgent.prototype, "send");

        send.mockRejectedValueOnce(new Error("offline"));
        expect(await client.loadSavedCryptoAccounts()).toBeUndefined();
        expect(namedAccountsLoadedStore.value).toBe(false);

        send.mockResolvedValueOnce(accounts as never);
        expect(await client.loadSavedCryptoAccounts()).toEqual(accounts);
        expect(namedAccountsLoadedStore.value).toBe(true);
    });
});
