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

import { anonymousUser, type GrantedBotPermissions, type WorkerRequest } from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore } from "./state";
import { chatDetailsLocalUpdates } from "./state/chat/detailsUpdates";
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

const group = { kind: "group_chat" as const, groupId: "rrkah-fqaaa-aaaaa-aaaaq-cai" };
const none = { chatPermissions: [], communityPermissions: [], messagePermissions: [] };
const granted: GrantedBotPermissions = { command: none, autonomous: none };

// what the client shows as installed in the group, on top of what the server said (nothing)
function shownInstalled(botId: string): boolean {
    return chatDetailsLocalUpdates.bots.value.get(group)?.apply(new Map()).has(botId) ?? false;
}

describe("installing a bot", () => {
    let client: OpenChat;
    let answer: () => Promise<boolean>;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) =>
            req.kind === "installBot" ? answer() : new Promise(() => {})) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        chatDetailsLocalUpdates.clearAll();
        currentUserStore.set(anonymousUser());
    });

    // Invariant (#10712): the optimistic "installed" never stays when the backend has no install
    test("shows the bot installed while the install is on its way, and not once the backend refuses it", async () => {
        let refuse!: (installed: boolean) => void;
        answer = () => new Promise((resolve) => (refuse = resolve));

        const installing = client.installBot(group, "bot", granted);
        expect(shownInstalled("bot")).toBe(true);
        refuse(false);

        expect(await installing).toBe(false);
        expect(shownInstalled("bot")).toBe(false);
    });

    test("doesn't show the bot installed once the install call fails", async () => {
        answer = () => Promise.reject(new Error("unreachable"));

        expect(await client.installBot(group, "bot", granted)).toBe(false);
        expect(shownInstalled("bot")).toBe(false);
    });
});
