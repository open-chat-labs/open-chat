import { describe, expect, test } from "vitest";
import type { CommunityIdentifier, MultiUserChatIdentifier } from "@client";
import { membersLoading } from "./membersLoading";

const group: MultiUserChatIdentifier = { kind: "group_chat", groupId: "g1" };
const channel: MultiUserChatIdentifier = { kind: "channel", communityId: "c1", channelId: 7 };
const community: CommunityIdentifier = { kind: "community", communityId: "c1" };

describe("membersLoading", () => {
    test("a chat's members load until its details are in", () => {
        expect(membersLoading({ kind: "chat", id: group }, undefined, undefined)).toBe(true);
        expect(membersLoading({ kind: "chat", id: group }, group, undefined)).toBe(false);
    });

    test("another chat's details still showing count as loading", () => {
        expect(
            membersLoading({ kind: "chat", id: channel }, { kind: "group_chat", groupId: "g1" }, community),
        ).toBe(true);
        expect(membersLoading({ kind: "chat", id: channel }, { ...channel }, undefined)).toBe(false);
    });

    test("a community's members load until its details are in", () => {
        expect(membersLoading({ kind: "community", id: community }, group, undefined)).toBe(true);
        expect(
            membersLoading(
                { kind: "community", id: community },
                undefined,
                { kind: "community", communityId: "c2" },
            ),
        ).toBe(true);
        expect(membersLoading({ kind: "community", id: community }, undefined, { ...community })).toBe(
            false,
        );
    });
});
