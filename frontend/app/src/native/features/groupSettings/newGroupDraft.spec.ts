import { describe, expect, test } from "vitest";
import { UpdateGroupState } from "@src/logic/groupOrCommunity/group.svelte";
import {
    defaultChatPermissions,
    defaultChatRules,
    nullMembership,
    ROLE_OWNER,
    type CandidateGroupChat,
} from "@client";
import { holdNewGroup, newChannelCandidate, newGroupDraft } from "./newGroupDraft";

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
});

describe("a new channel's blank", () => {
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
        const channel = newChannelCandidate(group, community);
        expect(channel?.id).toEqual({ kind: "channel", communityId: "c1", channelId: 0 });
        expect(channel?.level).toBe("channel");
        expect(channel?.rules).toEqual({ ...defaultChatRules("channel"), newVersion: false });
        expect(channel?.name).toBe("");
    });

    test("none without a blank", () => {
        expect(newChannelCandidate(undefined, community)).toBeUndefined();
    });
});
