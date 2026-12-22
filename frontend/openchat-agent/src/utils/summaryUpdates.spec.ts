import {
    ErrorCode,
    ROLE_MEMBER,
    ROLE_NONE,
    type CommunityIdentifier,
    type GroupAndCommunitySummaryUpdatesResponseBatch,
    type GroupChatIdentifier,
} from "@shared";
import { describe, expect, test } from "vitest";
import {
    mergeWaitAllResults,
    saysNotMember,
    summaryUpdatesArgsByLocalUserIndex,
} from "./summaryUpdates";

const group = (groupId: string, localUserIndex: string, lastUpdated?: bigint) => ({
    id: { kind: "group_chat", groupId } as GroupChatIdentifier,
    localUserIndex,
    lastUpdated,
});
const community = (communityId: string, localUserIndex: string, lastUpdated?: bigint) => ({
    id: { kind: "community", communityId } as CommunityIdentifier,
    localUserIndex,
    lastUpdated,
});

describe("summaryUpdatesArgsByLocalUserIndex", () => {
    test("groups the requests by local user index, asking since each chat's lastUpdated", () => {
        const args = summaryUpdatesArgsByLocalUserIndex(
            [group("g1", "lui1", 10n), group("g2", "lui2", 20n)],
            [community("c1", "lui1", 30n)],
        );

        expect([...args.keys()]).toEqual(["lui1", "lui2"]);
        expect(args.get("lui1")).toEqual([
            { canisterId: "g1", isCommunity: false, inviteCode: undefined, updatesSince: 10n },
            { canisterId: "c1", isCommunity: true, inviteCode: undefined, updatesSince: 30n },
        ]);
        expect(args.get("lui2")).toEqual([
            { canisterId: "g2", isCommunity: false, inviteCode: undefined, updatesSince: 20n },
        ]);
    });

    test("a chat just added has no lastUpdated, so it is fetched in full", () => {
        const args = summaryUpdatesArgsByLocalUserIndex([group("g1", "lui1")], []);
        expect(args.get("lui1")?.[0].updatesSince).toBeUndefined();
    });
});

describe("mergeWaitAllResults", () => {
    test("concatenates successes and errors, skipping results never started", () => {
        expect(
            mergeWaitAllResults([
                { success: [1, 2], errors: ["a"] },
                undefined,
                { success: [3], errors: [] },
            ]),
        ).toEqual({ success: [1, 2, 3], errors: ["a"] });
        expect(mergeWaitAllResults([undefined, undefined])).toEqual({ success: [], errors: [] });
    });
});

describe("saysNotMember", () => {
    const joined = 10n;
    const says = (overrides: Partial<GroupAndCommunitySummaryUpdatesResponseBatch>) =>
        saysNotMember(
            {
                timestamp: 11n,
                updates: [],
                excessUpdates: [],
                errors: [],
                notFound: [],
                ...overrides,
            },
            "c1",
            joined,
        );
    const refusal = (code: ErrorCode): GroupAndCommunitySummaryUpdatesResponseBatch["errors"] => [
        ["c1", { kind: "error", code, message: undefined }],
    ];
    const publicCommunity = (role: number) =>
        [
            { kind: "community", value: { id: { communityId: "c1" }, membership: { role } } },
        ] as unknown as GroupAndCommunitySummaryUpdatesResponseBatch["updates"];

    // #11308 invariant 1
    test("is told by the chat's refusal, its deletion, or a public community's answer to a non-member", () => {
        expect(says({ errors: refusal(ErrorCode.InitiatorNotInChat) })).toBe(true);
        expect(says({ errors: refusal(ErrorCode.InitiatorNotInCommunity) })).toBe(true);
        expect(says({ notFound: ["c1"] })).toBe(true);
        expect(says({ updates: publicCommunity(ROLE_NONE) })).toBe(true);
    });

    // #11308 invariant 2
    test("isn't told by a replica behind the join, a member's answer or another error", () => {
        const errors = refusal(ErrorCode.InitiatorNotInChat);
        expect(says({ timestamp: joined, errors })).toBe(false);
        expect(says({ updates: publicCommunity(ROLE_MEMBER) })).toBe(false);
        expect(says({ errors: refusal(ErrorCode.C2CError) })).toBe(false);
    });
});
