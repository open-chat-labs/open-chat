import type { ChannelIdentifier, GroupChatIdentifier, VersionedRules } from "@shared";
import { describe, expect, test } from "vitest";
import {
    noRulesAccepted,
    rulesAcceptedEarlier,
    rulesAcceptedFor,
    rulesAcceptedNow,
    rulesNeedAccepting,
    syncedSinceRules,
    withCommunityRulesAccepted,
    withoutChat,
    withoutCommunity,
    withoutRefusedRules,
    withRulesAccepted,
    type RulesAcceptedAtSend,
} from "./rulesAccepted";

const rules = (version: number): VersionedRules => ({ text: "be nice", enabled: true, version });
const disabled: VersionedRules = { text: "old rules", enabled: false, version: 2 };
const none: RulesAcceptedAtSend = { rules: undefined, accepted: false, acceptedVersion: undefined };

const group: GroupChatIdentifier = { kind: "group_chat", groupId: "group" };
const channel = (channelId: number, communityId = "community"): ChannelIdentifier => ({
    kind: "channel",
    communityId,
    channelId,
});

describe("rulesAcceptedEarlier", () => {
    test("the chat's rules accepted in this session at their current version", () => {
        expect(
            rulesAcceptedEarlier({ rules: rules(3), accepted: false, acceptedVersion: 3 }, none),
        ).toEqual({ chat: 3, community: undefined });
    });

    test("none when nothing is to be accepted", () => {
        expect(rulesAcceptedEarlier(none, none)).toBeUndefined();
        expect(
            rulesAcceptedEarlier({ rules: rules(3), accepted: true, acceptedVersion: 3 }, none),
        ).toBeUndefined();
        expect(
            rulesAcceptedEarlier({ rules: disabled, accepted: false, acceptedVersion: 2 }, none),
        ).toBeUndefined();
    });

    test("none when they weren't accepted in this session", () => {
        expect(
            rulesAcceptedEarlier(
                { rules: rules(3), accepted: false, acceptedVersion: undefined },
                none,
            ),
        ).toBeUndefined();
    });

    test("none when they've changed since the version accepted", () => {
        expect(
            rulesAcceptedEarlier({ rules: rules(4), accepted: false, acceptedVersion: 3 }, none),
        ).toBeUndefined();
    });

    test("a channel's and its community's, both accepted", () => {
        expect(
            rulesAcceptedEarlier(
                { rules: rules(1), accepted: false, acceptedVersion: 1 },
                { rules: rules(5), accepted: false, acceptedVersion: 5 },
            ),
        ).toEqual({ chat: 1, community: 5 });
    });

    test("none when one of the sets to accept wasn't accepted", () => {
        expect(
            rulesAcceptedEarlier(
                { rules: rules(1), accepted: false, acceptedVersion: 1 },
                { rules: rules(5), accepted: false, acceptedVersion: undefined },
            ),
        ).toBeUndefined();
    });

    test("a set accepted already (membership) is carried at its version with the other", () => {
        expect(
            rulesAcceptedEarlier(
                { rules: rules(1), accepted: true, acceptedVersion: undefined },
                { rules: rules(5), accepted: false, acceptedVersion: 5 },
            ),
        ).toEqual({ chat: 1, community: 5 });
    });
});

describe("rulesAcceptedNow", () => {
    test("as the membership says, with no version accepted in this session", () => {
        expect(
            rulesAcceptedNow({ rules: rules(3), accepted: true, acceptedVersion: undefined }),
        ).toBe(true);
        expect(
            rulesAcceptedNow({ rules: rules(3), accepted: false, acceptedVersion: undefined }),
        ).toBe(false);
    });

    test("accepted at the current version, or a later one, in this session", () => {
        expect(rulesAcceptedNow({ rules: rules(3), accepted: true, acceptedVersion: 3 })).toBe(
            true,
        );
        expect(rulesAcceptedNow({ rules: rules(3), accepted: true, acceptedVersion: 4 })).toBe(
            true,
        );
    });

    test("not when the version accepted in this session has been replaced since (#10900)", () => {
        // the rules were loaded after the membership was last synced
        expect(rulesAcceptedNow({ rules: rules(4), accepted: true, acceptedVersion: 3 })).toBe(
            false,
        );
    });

    test("a newer version accepted on another device, once the chat has synced (#10954)", () => {
        const r = { rules: rules(4), accepted: true, acceptedVersion: 3 };
        expect(rulesAcceptedNow({ ...r, synced: true })).toBe(true);
        expect(rulesAcceptedNow({ ...r, accepted: false, synced: true })).toBe(false);
    });

    test("synced: the summary is at least as recent as the details", () => {
        expect(syncedSinceRules({ lastUpdated: 5n }, { timestamp: 5n })).toBe(true);
        expect(syncedSinceRules({ lastUpdated: 4n }, { timestamp: 5n })).toBe(false);
        expect(syncedSinceRules({ lastUpdated: 4n }, undefined)).toBe(false);
    });

    test("the membership saying they're not accepted is the answer", () => {
        expect(rulesAcceptedNow({ rules: rules(3), accepted: false, acceptedVersion: 3 })).toBe(
            false,
        );
    });
});

describe("rulesNeedAccepting", () => {
    test("none enabled, or all accepted: no", () => {
        expect(rulesNeedAccepting(none, none)).toBe(false);
        expect(
            rulesNeedAccepting(
                { rules: disabled, accepted: false, acceptedVersion: undefined },
                none,
            ),
        ).toBe(false);
        expect(
            rulesNeedAccepting(
                { rules: rules(3), accepted: true, acceptedVersion: 3 },
                { rules: rules(5), accepted: true, acceptedVersion: undefined },
            ),
        ).toBe(false);
    });

    test("either set not accepted: yes", () => {
        expect(
            rulesNeedAccepting(
                { rules: rules(3), accepted: false, acceptedVersion: undefined },
                none,
            ),
        ).toBe(true);
        expect(
            rulesNeedAccepting(
                { rules: rules(3), accepted: true, acceptedVersion: undefined },
                { rules: rules(5), accepted: false, acceptedVersion: undefined },
            ),
        ).toBe(true);
    });

    test("a new version since the one accepted in this session, the membership not synced since", () => {
        expect(
            rulesNeedAccepting({ rules: rules(4), accepted: true, acceptedVersion: 3 }, none),
        ).toBe(true);
        expect(
            rulesNeedAccepting(none, { rules: rules(8), accepted: true, acceptedVersion: 7 }),
        ).toBe(true);
    });
});

describe("rulesAcceptedEarlier after a new version", () => {
    test("none when the membership still says the replaced version is accepted (#10900)", () => {
        expect(
            rulesAcceptedEarlier({ rules: rules(4), accepted: true, acceptedVersion: 3 }, none),
        ).toBeUndefined();
    });
});

describe("withCommunityRulesAccepted", () => {
    test("the community's rules the user saved are accepted for each of its channels", () => {
        const state = withCommunityRulesAccepted(noRulesAccepted(), "community", 4);

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: undefined, community: 4 });
        expect(rulesAcceptedFor(state, channel(1, "elsewhere")).community).toBeUndefined();
    });

    test("keeps the latest version accepted", () => {
        const state = withCommunityRulesAccepted(
            withRulesAccepted(noRulesAccepted(), channel(1), { chat: 2, community: 7 }),
            "community",
            6,
        );

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: 2, community: 7 });
    });
});

describe("withRulesAccepted", () => {
    test("keeps the chat's version, and the community's for each of its channels", () => {
        const state = withRulesAccepted(noRulesAccepted(), channel(1), { chat: 2, community: 7 });

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: 2, community: 7 });
        expect(rulesAcceptedFor(state, channel(2))).toEqual({ chat: undefined, community: 7 });
        expect(rulesAcceptedFor(state, channel(1, "elsewhere"))).toEqual({
            chat: undefined,
            community: undefined,
        });
    });

    test("a group has no community", () => {
        const state = withRulesAccepted(noRulesAccepted(), group, { chat: 2, community: 7 });

        expect(rulesAcceptedFor(state, group)).toEqual({ chat: 2, community: undefined });
        expect(state.communities.size).toBe(0);
    });

    test("keeps the latest version accepted", () => {
        let state = withRulesAccepted(noRulesAccepted(), channel(1), { chat: 3, community: 7 });
        // a queued message going with the version accepted when it was written
        state = withRulesAccepted(state, channel(1), { chat: 2, community: 6 });
        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: 3, community: 7 });

        state = withRulesAccepted(state, channel(1), { chat: 4, community: undefined });
        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: 4, community: 7 });
    });

    test("leaves the state it's given alone", () => {
        const before = noRulesAccepted();
        withRulesAccepted(before, channel(1), { chat: 3, community: 7 });

        expect(before.chats.size).toBe(0);
        expect(before.communities.size).toBe(0);
    });
});

describe("withoutRefusedRules", () => {
    const accepted = () =>
        withRulesAccepted(noRulesAccepted(), channel(1), { chat: 2, community: 7 });

    test("forgets the version a send refused for the chat's rules carried", () => {
        const state = withoutRefusedRules(accepted(), "chat", channel(1), {
            chat: 2,
            community: 7,
        });

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: undefined, community: 7 });
    });

    test("forgets the version a send refused for the community's rules carried", () => {
        const state = withoutRefusedRules(accepted(), "community", channel(1), {
            chat: 2,
            community: 7,
        });

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: 2, community: undefined });
    });

    test("keeps a newer version accepted since", () => {
        const state = withRulesAccepted(accepted(), channel(1), { chat: 3, community: 8 });

        const after = withoutRefusedRules(
            withoutRefusedRules(state, "chat", channel(1), { chat: 2, community: undefined }),
            "community",
            channel(1),
            { chat: undefined, community: 7 },
        );

        expect(rulesAcceptedFor(after, channel(1))).toEqual({ chat: 3, community: 8 });
    });

    test("nothing to forget for a version it didn't carry", () => {
        const state = accepted();

        expect(
            withoutRefusedRules(state, "chat", channel(1), { chat: undefined, community: 7 }),
        ).toBe(state);
        expect(
            withoutRefusedRules(state, "community", group, { chat: undefined, community: 7 }),
        ).toBe(state);
    });
});

describe("withoutChat and withoutCommunity", () => {
    const accepted = () => {
        let state = withRulesAccepted(noRulesAccepted(), channel(1), { chat: 2, community: 7 });
        state = withRulesAccepted(state, channel(2), { chat: 4, community: 7 });
        state = withRulesAccepted(state, channel(3, "elsewhere"), { chat: 5, community: 9 });
        return withRulesAccepted(state, group, { chat: 1, community: undefined });
    };

    test("leaving a chat forgets its rules, not its community's", () => {
        const state = withoutChat(accepted(), channel(1));

        expect(rulesAcceptedFor(state, channel(1))).toEqual({ chat: undefined, community: 7 });
        expect(rulesAcceptedFor(state, channel(2))).toEqual({ chat: 4, community: 7 });
        expect(rulesAcceptedFor(withoutChat(state, group), group).chat).toBeUndefined();
    });

    test("leaving a community forgets its rules and its channels'", () => {
        const state = withoutCommunity(accepted(), "community");

        expect(rulesAcceptedFor(state, channel(1))).toEqual({
            chat: undefined,
            community: undefined,
        });
        expect(rulesAcceptedFor(state, channel(2))).toEqual({
            chat: undefined,
            community: undefined,
        });
        expect(rulesAcceptedFor(state, channel(3, "elsewhere"))).toEqual({
            chat: 5,
            community: 9,
        });
        expect(rulesAcceptedFor(state, group).chat).toBe(1);
    });
});
