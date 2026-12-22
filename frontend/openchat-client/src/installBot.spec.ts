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
    anonymousUser,
    type DirectChatSummary,
    type GrantedBotPermissions,
    type UserSummary,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    allChatsStore,
    currentUserStore,
    directChatBotsStore,
    localUpdates,
    serverDirectChatBotsStore,
    serverDirectChatsStore,
} from "./state";
import { userStore } from "./state/users/state";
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
            ["installBot", "updateInstalledBot", "uninstallBot", "deleteDirectChat"].includes(
                req.kind,
            )
                ? answer()
                : new Promise(() => {})) as never);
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

    // #11029 invariant 1: what's shown as granted, which is what's saved again, is what was granted
    // last
    test("shows the permissions as updated, and as they were once the backend refuses", async () => {
        const dm = { kind: "direct_chat" as const, userId: "me" };
        const sendText = { command: { ...none, messagePermissions: ["text" as const] } };
        const shown = () => directChatBotsStore.value.get("bot");
        answer = async () => true;
        await client.installBot(dm, "bot", { ...granted, ...sendText });
        await client.updateInstalledBot(dm, "bot", granted);
        expect(shown()).toEqual(granted);

        answer = async () => false;
        await client.updateInstalledBot(dm, "bot", { ...granted, ...sendText });
        expect(shown()).toEqual(granted);
    });

    // #11029 invariant 4: a chat opened again before the server has caught up with its removal shows
    test("a removed bot's direct chat opened again shows, though the server still has it", async () => {
        const dm = { kind: "direct_chat" as const, userId: "bot" };
        userStore.addUser({ userId: "bot", kind: "bot", username: "bot" } as UserSummary);
        serverDirectChatsStore.update((chats) =>
            chats.set(dm, { kind: "direct_chat", id: dm, them: dm } as DirectChatSummary),
        );
        localUpdates.removeDirectChatBot("bot");
        expect(allChatsStore.value.has(dm)).toBe(false);
        await client.createDirectChat(dm);
        expect(allChatsStore.value.has(dm)).toBe(true);
        localUpdates.removeUninitialisedDirectChat(dm);
        serverDirectChatsStore.update((chats) => {
            chats.delete(dm);
            return chats;
        });
    });

    // #11068 invariant 2: a bot turned down isn't in the chat list, whatever the server still has
    test("a bot removed, opened again and turned down leaves the list, until it's installed", async () => {
        vi.useFakeTimers();
        const dm = { kind: "direct_chat" as const, userId: "echo" };
        userStore.addUser({ userId: "echo", kind: "bot", username: "echo" } as UserSummary);
        serverDirectChatsStore.update((chats) =>
            chats.set(dm, { kind: "direct_chat", id: dm, them: dm } as DirectChatSummary),
        );
        serverDirectChatBotsStore.set(new Map([["echo", granted]]));
        localUpdates.removeDirectChatBot("echo");
        await client.createDirectChat(dm);
        client.turnDownDirectBot("echo");
        expect(allChatsStore.value.has(dm)).toBe(false);
        // nor once local updates have run out, the server not having been heard from meanwhile
        vi.advanceTimersByTime(120_000);
        expect(allChatsStore.value.has(dm)).toBe(false);

        // the server no longer has it, then it's installed on another device
        serverDirectChatBotsStore.set(new Map());
        expect(allChatsStore.value.has(dm)).toBe(false);
        serverDirectChatBotsStore.set(new Map([["echo", granted]]));
        expect(allChatsStore.value.has(dm)).toBe(true);

        vi.useRealTimers();
        serverDirectChatBotsStore.set(new Map());
        serverDirectChatsStore.update((chats) => {
            chats.delete(dm);
            return chats;
        });
    });

    test("a bot turned down while its removal was on its way is back once that fails", async () => {
        const dm = { kind: "direct_chat" as const, userId: "echo2" };
        userStore.addUser({ userId: "echo2", kind: "bot", username: "echo2" } as UserSummary);
        serverDirectChatsStore.update((chats) =>
            chats.set(dm, { kind: "direct_chat", id: dm, them: dm } as DirectChatSummary),
        );
        serverDirectChatBotsStore.set(new Map([["echo2", granted]]));
        let refuse!: (removed: boolean) => void;
        answer = () => new Promise((resolve) => (refuse = resolve));

        const removing = client.uninstallBot({ kind: "direct_chat", userId: "me" }, "echo2");
        await client.createDirectChat(dm);
        client.turnDownDirectBot("echo2");
        refuse(false);
        await removing;
        expect(allChatsStore.value.has(dm)).toBe(true);

        serverDirectChatBotsStore.set(new Map());
        serverDirectChatsStore.update((chats) => {
            chats.delete(dm);
            return chats;
        });
    });

    // #11029 invariant 7: a removal that fails never costs the user sight of the chat's messages
    test.each([
        ["bot", () => client.uninstallBot({ kind: "direct_chat", userId: "me" }, "bot")],
        ["chat", () => client.deleteDirectChat({ kind: "direct_chat", userId: "bot" }, false)],
    ])("a %s opened again has its history back once its removal fails", async (_, remove) => {
        const dm = { kind: "direct_chat" as const, userId: "bot" };
        userStore.addUser({ userId: "bot", kind: "bot", username: "bot" } as UserSummary);
        serverDirectChatsStore.update((chats) =>
            chats.set(dm, {
                kind: "direct_chat",
                id: dm,
                them: dm,
                latestEventIndex: 9,
            } as DirectChatSummary),
        );
        let refuse!: (removed: boolean) => void;
        answer = () => new Promise((resolve) => (refuse = resolve));

        const removing = remove();
        await client.createDirectChat(dm);
        refuse(false);
        await removing;

        expect(allChatsStore.value.get(dm)?.latestEventIndex).toBe(9);
        localUpdates.removeUninitialisedDirectChat(dm);
        serverDirectChatsStore.update((chats) => {
            chats.delete(dm);
            return chats;
        });
    });

    test("doesn't show the bot installed once the install call fails", async () => {
        answer = () => Promise.reject(new Error("unreachable"));

        expect(await client.installBot(group, "bot", granted)).toBe(false);
        expect(shownInstalled("bot")).toBe(false);
    });
});
