import type { ChannelIdentifier, GroupChatIdentifier, VersionedRules } from "@shared";
import { describe, expect, test } from "vitest";
import {
    RulesAcceptedInSession,
    rulesAcceptedBefore,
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

describe("rulesAcceptedBefore", () => {
    test("the chat's rules accepted in this session at their current version", () => {
        expect(
            rulesAcceptedBefore({ rules: rules(3), accepted: false, acceptedVersion: 3 }, none),
        ).toEqual({ chat: 3, community: undefined });
    });

    test("none when nothing is to be accepted", () => {
        expect(rulesAcceptedBefore(none, none)).toBeUndefined();
        expect(
            rulesAcceptedBefore({ rules: rules(3), accepted: true, acceptedVersion: 3 }, none),
        ).toBeUndefined();
        expect(
            rulesAcceptedBefore({ rules: disabled, accepted: false, acceptedVersion: 2 }, none),
        ).toBeUndefined();
    });

    test("none when they weren't accepted in this session", () => {
        expect(
            rulesAcceptedBefore(
                { rules: rules(3), accepted: false, acceptedVersion: undefined },
                none,
            ),
        ).toBeUndefined();
    });

    test("none when they've changed since the version accepted", () => {
        expect(
            rulesAcceptedBefore({ rules: rules(4), accepted: false, acceptedVersion: 3 }, none),
        ).toBeUndefined();
    });

    test("a channel's and its community's, both accepted", () => {
        expect(
            rulesAcceptedBefore(
                { rules: rules(1), accepted: false, acceptedVersion: 1 },
                { rules: rules(5), accepted: false, acceptedVersion: 5 },
            ),
        ).toEqual({ chat: 1, community: 5 });
    });

    test("none when one of the sets to accept wasn't accepted", () => {
        expect(
            rulesAcceptedBefore(
                { rules: rules(1), accepted: false, acceptedVersion: 1 },
                { rules: rules(5), accepted: false, acceptedVersion: undefined },
            ),
        ).toBeUndefined();
    });

    test("a set accepted already (membership) is carried at its version with the other", () => {
        expect(
            rulesAcceptedBefore(
                { rules: rules(1), accepted: true, acceptedVersion: undefined },
                { rules: rules(5), accepted: false, acceptedVersion: 5 },
            ),
        ).toEqual({ chat: 1, community: 5 });
    });
});

describe("RulesAcceptedInSession", () => {
    test("keeps the chat's version, and the community's for each of its channels", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(channel(1), { chat: 2, community: 7 });

        expect(accepted.chatVersion(channel(1))).toBe(2);
        expect(accepted.chatVersion(channel(2))).toBeUndefined();
        expect(accepted.communityVersion(channel(2))).toBe(7);
        expect(accepted.communityVersion(channel(1, "elsewhere"))).toBeUndefined();
    });

    test("a group has no community", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(group, { chat: 2, community: 7 });

        expect(accepted.chatVersion(group)).toBe(2);
        expect(accepted.communityVersion(group)).toBeUndefined();
    });

    test("keeps the latest version accepted", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(channel(1), { chat: 3, community: 7 });
        // a queued message going with the version accepted when it was written
        accepted.record(channel(1), { chat: 2, community: 6 });

        expect(accepted.chatVersion(channel(1))).toBe(3);
        expect(accepted.communityVersion(channel(1))).toBe(7);

        accepted.record(channel(1), { chat: 4, community: undefined });
        expect(accepted.chatVersion(channel(1))).toBe(4);
        expect(accepted.communityVersion(channel(1))).toBe(7);
    });

    test("forgets the version a send refused for the rules carried", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(channel(1), { chat: 2, community: 7 });

        accepted.forget("chat", channel(1), { chat: 2, community: 7 });
        expect(accepted.chatVersion(channel(1))).toBeUndefined();
        expect(accepted.communityVersion(channel(1))).toBe(7);

        accepted.forget("community", channel(1), { chat: 2, community: 7 });
        expect(accepted.communityVersion(channel(1))).toBeUndefined();
    });

    test("keeps a version a refused send didn't carry", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(channel(1), { chat: 3, community: 7 });

        // sent before the rules were accepted
        accepted.forget("chat", channel(1), undefined);
        // sent with an older version
        accepted.forget("chat", channel(1), { chat: 2, community: undefined });
        accepted.forget("community", channel(1), { chat: 3, community: undefined });

        expect(accepted.chatVersion(channel(1))).toBe(3);
        expect(accepted.communityVersion(channel(1))).toBe(7);
    });

    test("clear forgets them all", () => {
        const accepted = new RulesAcceptedInSession();
        accepted.record(channel(1), { chat: 3, community: 7 });
        accepted.clear();

        expect(accepted.chatVersion(channel(1))).toBeUndefined();
        expect(accepted.communityVersion(channel(1))).toBeUndefined();
    });
});
