import type { ChatIdentifier, GroupChatSummary, UserSummary } from "@client";
import { ModerationFlags } from "@shared";
import { describe, expect, test, vi } from "vitest";
import { ringActions, ringCard } from "./incomingCall";

const chatId: ChatIdentifier = { kind: "direct_chat", userId: "them" };

function handlers() {
    return { clear: vi.fn(), decline: vi.fn(), open: vi.fn(), join: vi.fn() };
}

describe("answering an incoming call", () => {
    // Accept joins the call ringing, as the type it was started as. Starting a call instead
    // would make a second call beside the one ringing.
    test("Accept opens the chat and joins the call as its type", () => {
        const h = handlers();
        ringActions({ chatId, callType: "audio" }, h).accept();

        expect(h.open).toHaveBeenCalledWith(chatId);
        expect(h.join).toHaveBeenCalledWith({ chatId, callType: "audio", join: true });
        expect(h.clear).toHaveBeenCalled();
        expect(h.decline).not.toHaveBeenCalled();
    });

    // Declining a direct call ends it for the caller, so only the Decline button may do it.
    // Hiding the card (✕, Esc, or the card going away) leaves the call ringing elsewhere.
    test("only Decline declines; dismissing stops the ring here and nothing more", () => {
        const dismissed = handlers();
        ringActions({ chatId, callType: "default" }, dismissed).dismiss();
        expect(dismissed.clear).toHaveBeenCalled();
        expect(dismissed.decline).not.toHaveBeenCalled();
        expect(dismissed.join).not.toHaveBeenCalled();

        const declined = handlers();
        ringActions({ chatId, callType: "default" }, declined).decline();
        expect(declined.decline).toHaveBeenCalledWith(chatId);
        expect(declined.clear).toHaveBeenCalled();
    });
});

describe("an incoming call's card", () => {
    const group = (groupId: string, moderationFlags: number) =>
        ({
            kind: "group_chat",
            id: { kind: "group_chat", groupId },
            name: groupId,
            moderationFlags,
        }) as GroupChatSummary;
    const chats = [group("adult", ModerationFlags.Adult), group("fine", 0)];
    const client = {
        lookupChatSummary: (id: ChatIdentifier) =>
            chats.find((c) => id.kind === "group_chat" && c.id.groupId === id.groupId),
        displayName: () => "Caller",
        userAvatarUrl: () => "",
        groupAvatarUrl: () => "",
        tryGetNervousSystem: () => undefined,
        getCommunityForChannel: () => undefined,
    };
    const users = new Map([["caller", { kind: "user", userId: "caller" } as UserSummary]]);
    const ringFrom = (groupId: string) => ({
        chatId: { kind: "group_chat" as const, groupId },
        userId: "caller",
        messageId: 1n,
        callType: "default" as const,
    });

    /**
     * Invariant: the incoming call card shows the caller's photo, else their initial (never an
     * identicon or the default group picture).
     */
    test("shows the chat's own picture, else the initial of its name", () => {
        const pictured = { ...group("pictured", 0), blobUrl: "pictured.png" };
        chats.push(pictured);
        try {
            expect(ringCard(client, ringFrom("pictured"), users, new Map())).toMatchObject({
                avatarUrl: "pictured.png",
            });
            expect(ringCard(client, ringFrom("fine"), users, new Map())).toMatchObject({
                avatarUrl: undefined,
                initial: "F",
            });
        } finally {
            chats.pop();
        }
    });

    test("names the group outside an app store build, restricted or not", () => {
        expect(ringCard(client, ringFrom("adult"), users, new Map())?.name).toBe("adult");
    });

    /** #10846 invariant 2: a store build never shows a restricted chat, ringing included */
    test("in an app store build, a restricted group's call doesn't ring", async () => {
        vi.stubEnv("OC_APP_STORE", "true");
        vi.resetModules();
        try {
            const store = await import("./incomingCall");
            expect(store.ringCard(client, ringFrom("adult"), users, new Map())).toBeUndefined();
            expect(store.ringCard(client, ringFrom("fine"), users, new Map())?.name).toBe("fine");
        } finally {
            vi.unstubAllEnvs();
            vi.resetModules();
        }
    });
});
