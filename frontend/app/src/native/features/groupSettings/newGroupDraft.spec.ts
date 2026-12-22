import { describe, expect, test } from "vitest";
import { UpdateCommunityState } from "@src/logic/groupOrCommunity/community.svelte";
import { UpdateGroupState } from "@src/logic/groupOrCommunity/group.svelte";
import {
    defaultChatPermissions,
    defaultChatRules,
    nullMembership,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_OWNER,
    type CandidateGroupChat,
    type ChatMembership,
    type CommunitySummary,
    type CommunityPermissionRole,
} from "@client";
import {
    holdNewCommunity,
    holdNewGroup,
    newChannelCandidate,
    newChannelVisibility,
    newGroupCandidate,
    newCommunityDraft,
    newGroupDraft,
} from "./newGroupDraft";

describe("Create group's draft", () => {
    test("held while its screen is open, and let go as it goes", () => {
        const draft = new UpdateGroupState();
        const release = holdNewGroup(draft);
        expect(newGroupDraft()).toBe(draft);
        release();
        expect(newGroupDraft()).toBeUndefined();
    });

    // a second Create group (pushed again from New chat) holds its own; the first going doesn't
    // take the second's away
    test("a newer screen's draft outlives an older one going", () => {
        const first = new UpdateGroupState();
        const second = new UpdateGroupState();
        const releaseFirst = holdNewGroup(first);
        const releaseSecond = holdNewGroup(second);
        releaseFirst();
        expect(newGroupDraft()).toBe(second);
        releaseSecond();
        expect(newGroupDraft()).toBeUndefined();
    });

    // Invariant: while a Create group is open, its pages find a draft: the second going gives
    // the first its own back
    test("the older screen's draft is back once the newer one goes", () => {
        const first = new UpdateGroupState();
        const second = new UpdateGroupState();
        const releaseFirst = holdNewGroup(first);
        const releaseSecond = holdNewGroup(second);
        releaseSecond();
        expect(newGroupDraft()).toBe(first);
        releaseSecond();
        expect(newGroupDraft()).toBe(first);
        releaseFirst();
        expect(newGroupDraft()).toBeUndefined();
    });

    // #10375 invariant 12: Create community's Settings step pages edit the draft it creates, even
    // with a Create group open on another tab
    test("invariant 12: Create community's pages get its draft, not an open Create group's", () => {
        const group = new UpdateGroupState();
        const community = new UpdateCommunityState();
        const releaseCommunity = holdNewCommunity(community);
        const releaseGroup = holdNewGroup(group);
        expect(newCommunityDraft()).toBe(community);
        expect(newGroupDraft()).toBe(group);
        releaseGroup();
        releaseCommunity();
        expect(newCommunityDraft()).toBeUndefined();
    });
});

describe("a new group's or channel's blank", () => {
    const community = { kind: "community" as const, communityId: "c1" };
    const group: CandidateGroupChat = {
        kind: "candidate_group_chat",
        id: { kind: "group_chat", groupId: "" },
        level: "group",
        name: "",
        description: "",
        historyVisible: true,
        public: false,
        frozen: false,
        members: [],
        permissions: defaultChatPermissions(),
        rules: { ...defaultChatRules("group"), newVersion: false },
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        membership: { ...nullMembership(), role: ROLE_OWNER },
        messagesVisibleToNonMembers: false,
        verified: false,
    };

    // Invariant: a channel made from a community's Channels page is made in that community, not
    // the one the chat list shows (the client's blank channel's)
    test("the client's blank group, as a channel in the community", () => {
        const channel = newChannelCandidate(group, community, false);
        expect(channel?.id).toEqual({ kind: "channel", communityId: "c1", channelId: 0 });
        expect(channel?.level).toBe("channel");
        expect(channel?.rules).toEqual({ ...defaultChatRules("channel"), newVersion: false });
        expect(channel?.name).toBe("");
        expect(channel?.public).toBe(false);
        expect(newChannelCandidate(group, community, true)?.public).toBe(true);
    });

    // #11235: the client's blank, which the old UIs create with, lets every member use it
    test("a new group and a new channel keep @everyone to admins", () => {
        const permissions = { ...group.permissions, mentionAllMembers: ROLE_ADMIN };
        expect(newGroupCandidate(group)).toEqual({ ...group, permissions });
        expect(newChannelCandidate(group, community, true)?.permissions).toEqual(permissions);
    });

    test("none without a blank", () => {
        expect(newChannelCandidate(undefined, community, false)).toBeUndefined();
    });
});

describe("a new channel's visibility", () => {
    const summary = (
        role: ChatMembership["role"],
        pub: CommunityPermissionRole,
        priv: CommunityPermissionRole,
    ) =>
        ({
            membership: { role },
            permissions: { createPublicChannel: pub, createPrivateChannel: priv },
        }) as CommunitySummary;

    test("private and switchable when both kinds may be made", () => {
        expect(newChannelVisibility(summary(ROLE_ADMIN, ROLE_ADMIN, ROLE_ADMIN))).toEqual({
            isPublic: false,
            fixed: false,
        });
    });

    // Invariant: a new channel never starts as, nor can be switched to, a kind the user may not
    // make (the backend would refuse it with only a generic failure)
    test("fixed to the only kind the user may make", () => {
        expect(newChannelVisibility(summary(ROLE_MEMBER, ROLE_MEMBER, ROLE_ADMIN))).toEqual({
            isPublic: true,
            fixed: true,
        });
        expect(newChannelVisibility(summary(ROLE_MEMBER, ROLE_ADMIN, ROLE_MEMBER))).toEqual({
            isPublic: false,
            fixed: true,
        });
    });

    test("private and left to the create's check when neither may be made", () => {
        expect(newChannelVisibility(summary(ROLE_MEMBER, ROLE_ADMIN, ROLE_ADMIN))).toEqual({
            isPublic: false,
            fixed: false,
        });
    });
});
