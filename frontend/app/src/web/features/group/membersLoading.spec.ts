import { describe, expect, test } from "vitest";
import type { CommunityIdentifier, MultiUserChatIdentifier } from "@client";
import { membersLoading, pinnedLoading } from "./membersLoading";

const group: MultiUserChatIdentifier = { kind: "group_chat", groupId: "g1" };
const channel: MultiUserChatIdentifier = { kind: "channel", communityId: "c1", channelId: 7 };
const community: CommunityIdentifier = { kind: "community", communityId: "c1" };

describe("membersLoading", () => {
    test("a chat's members load until its details are in", () => {
        expect(membersLoading({ kind: "chat", id: group }, undefined, undefined, false)).toBe(true);
        expect(membersLoading({ kind: "chat", id: group }, group, undefined, false)).toBe(false);
    });

    test("another chat's details still showing count as loading", () => {
        expect(
            membersLoading(
                { kind: "chat", id: channel },
                { kind: "group_chat", groupId: "g1" },
                community,
                false,
            ),
        ).toBe(true);
        expect(
            membersLoading({ kind: "chat", id: channel }, { ...channel }, undefined, false),
        ).toBe(false);
    });

    test("a community's members load until its details are in", () => {
        expect(membersLoading({ kind: "community", id: community }, group, undefined, false)).toBe(
            true,
        );
        expect(
            membersLoading(
                { kind: "community", id: community },
                undefined,
                { kind: "community", communityId: "c2" },
                false,
            ),
        ).toBe(true);
        expect(
            membersLoading(
                { kind: "community", id: community },
                undefined,
                { ...community },
                false,
            ),
        ).toBe(false);
    });
});

describe("membersLoading offline", () => {
    test("offline, nothing is loading: the details aren't asked for", () => {
        expect(membersLoading({ kind: "chat", id: group }, undefined, undefined, true)).toBe(false);
    });
});

describe("pinnedLoading", () => {
    test("loading while they aren't in, unless offline", () => {
        expect(pinnedLoading("idle", false)).toBe(true);
        expect(pinnedLoading("loading", false)).toBe(true);
        expect(pinnedLoading("loading", true)).toBe(false);
    });

    test("not once they're in or the load failed", () => {
        expect(pinnedLoading("success", false)).toBe(false);
        expect(pinnedLoading("error", false)).toBe(false);
    });
});
