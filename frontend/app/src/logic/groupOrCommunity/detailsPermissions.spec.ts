import type { ChatSummary, CommunitySummary, MultiUserChat, OpenChat } from "@client";
import { describe, expect, test } from "vitest";
import { ROLE_ADMIN, ROLE_MEMBER, ROLE_NONE, ROLE_OWNER } from "@client";
import { canLeaveGroup } from "@client/utils/chat";
import {
    canChangeDisappearing,
    canLeave,
    chatDetailsPermissions,
    chatManageAccess,
    communityManageAccess,
    chatRulesText,
    communityDetailsPermissions,
    settingsPageEditable,
    showsAddMembers,
} from "./detailsPermissions";

// #10823 invariant 3: Add members is offered only for a channel in a private community
test("Add members is offered only for a channel in a private community", () => {
    const channel = { kind: "channel" } as MultiUserChat;
    const group = { kind: "group_chat" } as MultiUserChat;
    const community = (isPublic: boolean) => ({ public: isPublic }) as CommunitySummary;

    expect(showsAddMembers(channel, community(false))).toBe(true);
    expect(showsAddMembers(channel, community(true))).toBe(false);
    expect(showsAddMembers(group, community(false))).toBe(false);
});

const channel = {
    kind: "channel",
    id: { kind: "channel", communityId: "c", channelId: 1 },
    frozen: false,
    membership: { role: ROLE_MEMBER },
} as MultiUserChat;
const community = {
    kind: "community",
    id: { kind: "community", communityId: "c" },
} as CommunitySummary;

function client(frozen: { chat?: boolean; community?: boolean }, privateChat = false) {
    return {
        isChatFrozen: () => frozen.chat ?? false,
        isCommunityFrozen: () => frozen.community ?? false,
        isChatPrivate: () => privateChat,
        canEditGroupDetails: () => true,
        canDeleteGroup: () => true,
        canInviteUsers: () => true,
        canAddMembers: () => true,
        canEditCommunity: () => true,
        canDeleteCommunity: () => true,
        canManageUserGroups: () => true,
        canConvertGroupToCommunity: () => true,
        canImportToCommunity: () => true,
        canRegisterWebhook: () => true,
        canManageBots: () => true,
    } as never as OpenChat;
}

// a channel's panel has no user groups: they're its community's
const all = {
    canEdit: true,
    canDelete: true,
    canInvite: true,
    canOpenInvite: true,
    canManageUserGroups: false,
    canConvert: false,
    canImport: false,
    canManageWebhooks: true,
    canManageBots: true,
};
const none = {
    ...all,
    canEdit: false,
    canDelete: false,
    canInvite: false,
    canOpenInvite: false,
    canManageWebhooks: false,
    canManageBots: false,
};

describe("details permissions", () => {
    // #10112 "Desktop vs mobile": a frozen chat or community, and a guest, get no edit, delete or invite
    test("a guest, a frozen channel and a frozen community offer nothing", () => {
        expect(chatDetailsPermissions(client({}), channel, community, false)).toEqual(all);
        expect(chatDetailsPermissions(client({}), channel, community, true)).toEqual(none);
        expect(chatDetailsPermissions(client({ chat: true }), channel, community, false)).toEqual(
            none,
        );
        expect(
            chatDetailsPermissions(client({ community: true }), channel, community, false),
        ).toEqual(none);
        expect(communityDetailsPermissions(client({}), community, false)).toEqual({
            ...all,
            canManageUserGroups: true,
            canManageWebhooks: false,
        });
        expect(communityDetailsPermissions(client({ community: true }), community, false)).toEqual(
            none,
        );
        expect(communityDetailsPermissions(client({}), community, true)).toEqual(none);
    });

    // a channel outside the chat list's scope (a community opened from the native switcher's
    // long-press): the client's chat lookups don't find it, so its own frozen flag and role count
    test("a channel the client's scoped lookups don't find: frozen and deletable by its own", () => {
        const notFound = {
            ...client({}),
            isChatFrozen: () => false,
            canDeleteGroup: () => false,
        } as never as OpenChat;
        expect(
            chatDetailsPermissions(notFound, { ...channel, frozen: true }, community, false),
        ).toEqual(none);
        expect(
            chatDetailsPermissions(
                notFound,
                { ...channel, membership: { ...channel.membership, role: ROLE_OWNER } },
                community,
                false,
            ).canDelete,
        ).toBe(true);
        expect(chatDetailsPermissions(notFound, channel, community, false).canDelete).toBe(false);
    });

    test("a private channel's members are added, not invited", () => {
        expect(chatDetailsPermissions(client({}, true), channel, community, false).canInvite).toBe(
            false,
        );
    });

    // 4b: the invite dialog is still offered for a private channel (its Add tab), and to any
    // member of a public chat (to share its link), as the old menus did
    test("the invite dialog opens for a private channel's inviter and a public chat's member", () => {
        expect(
            chatDetailsPermissions(client({}, true), channel, community, false).canOpenInvite,
        ).toBe(true);
        const member = {
            ...client({}),
            canInviteUsers: () => false,
            canAddMembers: () => false,
        } as never as OpenChat;
        const open = (isPublic: boolean) =>
            chatDetailsPermissions(member, { ...channel, public: isPublic }, community, false)
                .canOpenInvite;
        expect(open(true)).toBe(true);
        expect(open(false)).toBe(false);
        // someone who may add members but not invite still gets the dialog's Add tab
        const adder = { ...member, canAddMembers: () => true } as never as OpenChat;
        expect(chatDetailsPermissions(adder, channel, community, false).canOpenInvite).toBe(true);
    });
});

// 4b invariant 7: converting or importing is for a group's owner (the client's predicates), never a
// channel's, and nothing in a frozen group or for a guest
test("convert and import are offered for an owner's group only", () => {
    const group = { kind: "group_chat", id: { kind: "group_chat", groupId: "g" } } as MultiUserChat;
    const owner = (yes: boolean) =>
        ({
            ...client({}),
            canConvertGroupToCommunity: () => yes,
            canImportToCommunity: () => yes,
        }) as never as OpenChat;
    const offered = (c: OpenChat, chat: MultiUserChat, anon = false) => {
        const p = chatDetailsPermissions(c, chat, undefined, anon);
        return [p.canConvert, p.canImport];
    };
    expect(offered(owner(true), group)).toEqual([true, true]);
    expect(offered(owner(false), group)).toEqual([false, false]);
    expect(offered(owner(true), channel)).toEqual([false, false]);
    expect(offered(owner(true), group, true)).toEqual([false, false]);
});

// 4b invariant 7: a group's or channel's webhooks are its owner's (the client's predicate), not an
// admin's who may edit the group
test("webhooks are offered to the owner only", () => {
    const admin = {
        ...client({}),
        canRegisterWebhook: () => false,
    } as never as OpenChat;
    expect(chatDetailsPermissions(admin, channel, community, false).canManageWebhooks).toBe(false);
    expect(chatDetailsPermissions(client({}), channel, community, false).canManageWebhooks).toBe(
        true,
    );
});

// 4b invariant 7: a channel's bots are its community's, so managing them is the community's right,
// not the channel's
test("a channel's bots are managed by whoever may manage its community's", () => {
    const byCommunity = {
        ...client({}),
        canManageBots: (id: { kind: string }) => id.kind === "community",
    } as never as OpenChat;
    expect(chatDetailsPermissions(byCommunity, channel, community, false).canManageBots).toBe(true);
    const byChannel = {
        ...client({}),
        canManageBots: (id: { kind: string }) => id.kind !== "community",
    } as never as OpenChat;
    expect(chatDetailsPermissions(byChannel, channel, community, false).canManageBots).toBe(false);
});

// #10822 invariant 1: the group panel offers Leave only when the user can leave, both its own menu
// and the chat menu the right column's panel shows (chatMenuState). A group's or channel's owner
// can't, nor anyone in a frozen chat; a community's member can, its non-member can't
test("the group panel offers Leave only when the user can leave", () => {
    const viewer = {
        ...client({}),
        canLeaveGroup: () => false,
        canCreateChannel: () => true,
    } as never as OpenChat;
    const group = (role: number, frozen = false) =>
        ({
            kind: "group_chat",
            id: { kind: "group_chat", groupId: "g" },
            frozen,
            membership: { role },
        }) as MultiUserChat;
    // the client's predicate, on the chat it would look up
    const leaves = (chat: MultiUserChat) =>
        canLeave(
            { ...viewer, canLeaveGroup: () => canLeaveGroup(chat) } as never as OpenChat,
            chat,
        );
    expect(leaves(group(ROLE_MEMBER))).toBe(true);
    expect(leaves(group(ROLE_ADMIN))).toBe(true);
    expect(leaves(group(ROLE_OWNER))).toBe(false);
    expect(leaves(group(ROLE_MEMBER, true))).toBe(false);
    expect(leaves({ ...group(ROLE_OWNER), kind: "channel", id: channel.id } as MultiUserChat)).toBe(
        false,
    );
    const joined = (role: number) => ({ ...community, membership: { role } }) as CommunitySummary;
    expect(canLeave(viewer, joined(ROLE_MEMBER))).toBe(true);
    expect(canLeave(viewer, joined(ROLE_NONE))).toBe(false);
    // the chat menu asks too: a DM has nothing to leave, whatever the group predicate says
    const dm = { kind: "direct_chat", id: { kind: "direct_chat", userId: "u" } } as ChatSummary;
    expect(canLeave({ ...viewer, canLeaveGroup: () => true } as never as OpenChat, dm)).toBe(false);
});

describe("chat rules text", () => {
    // #10112 "Behaviours to keep": rules show only to someone who can send, combined with the community's
    test("shows the combined rules to someone who can send, and nothing to anyone else", () => {
        const rules = (canSend: boolean) =>
            ({
                canSendMessage: () => canSend,
                combineRulesText: () => "chat rules + community rules",
            }) as never as OpenChat;
        expect(chatRulesText(rules(true), channel, undefined, undefined)).toBe(
            "chat rules + community rules",
        );
        expect(chatRulesText(rules(false), channel, undefined, undefined)).toBe("");
    });
});

describe("chatManageAccess", () => {
    const group = (role: number) =>
        ({
            kind: "group_chat",
            id: { kind: "group_chat", groupId: "g" },
            membership: { role },
        }) as MultiUserChat;
    // a viewer the group lets edit details (`edit`), who owns it or not (`owner`)
    const viewer = ({ edit, owner }: { edit: boolean; owner: boolean }) =>
        ({
            ...client({}),
            canEditGroupDetails: () => edit,
            canChangePermissions: () => owner,
        }) as never as OpenChat;

    // 4b invariant 7: a member without edit rights gets the About page
    test("a member who can't edit the group gets the About page", () => {
        expect(
            chatManageAccess(
                viewer({ edit: false, owner: false }),
                group(ROLE_MEMBER),
                undefined,
                false,
            ),
        ).toEqual({ kind: "about" });
    });

    // 4b invariant 7: a section the user's role can't change is read-only
    test("an admin edits the group but not its permissions, disappearing messages or visibility", () => {
        expect(
            chatManageAccess(
                viewer({ edit: true, owner: false }),
                group(ROLE_ADMIN),
                undefined,
                false,
            ),
        ).toEqual({ kind: "edit", readOnly: ["permissions", "disappearing", "visibility"] });
    });

    test("only someone whose settings let them change disappearing messages can switch them", () => {
        const owner = viewer({ edit: true, owner: true });
        const admin = viewer({ edit: true, owner: false });
        const member = viewer({ edit: false, owner: false });
        expect(canChangeDisappearing(owner, group(ROLE_OWNER), undefined, false)).toBe(true);
        expect(canChangeDisappearing(admin, group(ROLE_ADMIN), undefined, false)).toBe(false);
        expect(canChangeDisappearing(member, group(ROLE_MEMBER), undefined, false)).toBe(false);
        // nor a guest
        expect(canChangeDisappearing(owner, group(ROLE_OWNER), undefined, true)).toBe(false);
    });

    test("the owner edits everything", () => {
        expect(
            chatManageAccess(
                viewer({ edit: true, owner: true }),
                group(ROLE_OWNER),
                undefined,
                false,
            ),
        ).toEqual({ kind: "edit", readOnly: [] });
    });

    // #10823 invariant 2: a member's read-only permissions view can't send a change
    test("only someone who may change the permissions gets a Save on their page", () => {
        const access = (edit: boolean, owner: boolean, role: number) =>
            chatManageAccess(viewer({ edit, owner }), group(role), undefined, false);
        const member = access(false, false, ROLE_MEMBER);
        const admin = access(true, false, ROLE_ADMIN);
        const owner = access(true, true, ROLE_OWNER);

        expect(settingsPageEditable(member, "permissions")).toBe(false);
        expect(settingsPageEditable(member, "edit")).toBe(false);
        expect(settingsPageEditable(admin, "permissions")).toBe(false);
        expect(settingsPageEditable(admin, "edit")).toBe(true);
        expect(settingsPageEditable(owner, "permissions")).toBe(true);
    });
});

describe("communityManageAccess", () => {
    const owned = (role: number) => ({ ...community, membership: { role } }) as CommunitySummary;
    const viewer = ({ edit, owner }: { edit: boolean; owner: boolean }) =>
        ({
            ...client({}),
            canEditCommunity: () => edit,
            canChangeCommunityPermissions: () => owner,
        }) as never as OpenChat;

    // 4b invariant 7, for a community
    test("a member who can't edit the community gets the About page", () => {
        expect(
            communityManageAccess(viewer({ edit: false, owner: false }), owned(ROLE_MEMBER), false),
        ).toEqual({ kind: "about" });
    });

    test("an admin edits the community but not its permissions or visibility", () => {
        expect(
            communityManageAccess(viewer({ edit: true, owner: false }), owned(ROLE_ADMIN), false),
        ).toEqual({ kind: "edit", readOnly: ["permissions", "visibility"] });
    });

    test("the owner edits everything", () => {
        expect(
            communityManageAccess(viewer({ edit: true, owner: true }), owned(ROLE_OWNER), false),
        ).toEqual({ kind: "edit", readOnly: [] });
    });
});
