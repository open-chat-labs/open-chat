import { ROLE_MEMBER, type ChatSummary, type OpenChat, type ResourceKey } from "@client";
import { describe, expect, test } from "vitest";
import { chatMenuState } from "./chatMenu";
import { headerMenuItems } from "./conversation.adapter";

function group(isPublic: boolean): ChatSummary {
    return {
        kind: "group_chat",
        id: { kind: "group_chat", groupId: "g" },
        level: "group",
        public: isPublic,
        frozen: false,
        membership: { role: ROLE_MEMBER, notificationsMuted: false, atEveryoneMuted: false },
    } as never as ChatSummary;
}

function client(canInviteUsers: boolean): OpenChat {
    return {
        unreadMessageCount: () => 0,
        canLeaveGroup: () => true,
        isChatFrozen: () => false,
        isCommunityFrozen: () => false,
        isChatPrivate: (chat: ChatSummary) => chat.kind !== "direct_chat" && !chat.public,
        canInviteUsers: () => canInviteUsers,
        canAddMembers: () => false,
        canEditGroupDetails: () => false,
        canDeleteGroup: () => false,
        canConvertGroupToCommunity: () => false,
        canImportToCommunity: () => false,
        canRegisterWebhook: () => false,
        canManageBots: () => false,
    } as never as OpenChat;
}

function menuIds(canInviteUsers: boolean, isPublic: boolean, anon = false): string[] {
    const state = chatMenuState(client(canInviteUsers), group(isPublic), {
        favourite: false,
        blocked: new Set<string>(),
        users: new Map(),
        community: undefined,
        anon,
        unblockLabel: "Unblock user",
        platformModerator: false,
        translate: (key: ResourceKey) => key.key,
    });
    return headerMenuItems(state).map((item) => item.id);
}

describe("the chat menu's Invite members and Share to chat", () => {
    // #10802 invariant 1: Invite members shows only to someone the chat's permissions let invite
    test("Invite members shows only to someone the chat's permissions let invite", () => {
        expect(menuIds(true, false)).toContain("invite");
        // a public group can be shared by anyone in it, but not everyone may invite
        expect(menuIds(false, true)).not.toContain("invite");
        expect(menuIds(false, false)).not.toContain("invite");
        // a guest may do neither
        expect(menuIds(true, true, true)).not.toContain("invite");
    });

    test("Share to chat shows where Invite & share would open", () => {
        expect(menuIds(false, true)).toContain("share");
        expect(menuIds(true, false)).toContain("share");
        expect(menuIds(false, false)).not.toContain("share");
        expect(menuIds(true, true, true)).not.toContain("share");
    });
});
