// Characterisation tests for the community/channel summary merge that runs on every
// getUpdates cycle. Fixtures are deliberately partial (cast) — only the fields the merge reads.
import type {
    ChannelSummary,
    CommunityCanisterCommunitySummaryUpdates,
    CommunitySummary,
    Mention,
    UserCanisterCommunitySummaryUpdates,
} from "@shared";
import { mergeCommunityUpdates } from "./community";

function mention(index: number): Mention {
    return { messageId: BigInt(index), eventIndex: index, messageIndex: index };
}

const communityId = { kind: "community", communityId: "c1" } as const;
const channelId = { kind: "channel", communityId: "c1", channelId: 1 } as const;

function community(): CommunitySummary {
    const channel = {
        kind: "channel",
        id: channelId,
        eventsTtlLastUpdated: BigInt(0),
        membership: {
            mentions: [mention(1)],
            latestThreads: [
                { threadRootMessageIndex: 3, lastUpdated: BigInt(0) },
                { threadRootMessageIndex: 4, lastUpdated: BigInt(0) },
            ],
        },
    } as unknown as ChannelSummary;
    return {
        kind: "community",
        id: communityId,
        avatar: {},
        banner: {},
        membership: {},
        channels: [channel],
    } as unknown as CommunitySummary;
}

function update(
    mentions: Mention[],
    unfollowedThreads: number[] = [],
): CommunityCanisterCommunitySummaryUpdates {
    return {
        id: communityId,
        channelsUpdated: [
            {
                id: channelId,
                membership: { mentions, unfollowedThreads, latestThreads: [] },
            },
        ],
    } as unknown as CommunityCanisterCommunitySummaryUpdates;
}

describe("mergeCommunityUpdates channel membership", () => {
    test("prepends new mentions onto existing ones, deduped by messageId", () => {
        const out = mergeCommunityUpdates([community()], [], [update([mention(7), mention(1)])]);
        expect(out[0].channels[0].membership.mentions.map((m) => m.messageIndex)).toEqual([7, 1]);
    });

    test("caps merged mentions at 50 keeping the newest", () => {
        const incoming = Array.from({ length: 60 }, (_, i) => mention(110 - i));
        const out = mergeCommunityUpdates([community()], [], [update(incoming)]);
        const idxs = out[0].channels[0].membership.mentions.map((m) => m.messageIndex);
        expect(idxs.length).toBe(50);
        expect(idxs[0]).toBe(110);
        expect(idxs[49]).toBe(61);
    });

    test("channel update without membership leaves mentions untouched", () => {
        const out = mergeCommunityUpdates(
            [community()],
            [],
            [
                {
                    id: communityId,
                    channelsUpdated: [{ id: channelId }],
                } as unknown as CommunityCanisterCommunitySummaryUpdates,
            ],
        );
        expect(out[0].channels[0].membership.mentions.map((m) => m.messageIndex)).toEqual([1]);
    });

    test("drops unfollowed threads from latestThreads", () => {
        const out = mergeCommunityUpdates([community()], [], [update([], [3])]);
        expect(
            out[0].channels[0].membership.latestThreads.map((t) => t.threadRootMessageIndex),
        ).toEqual([4]);
    });

    // The same invariant as for a group (chat.baseline.spec.ts, #10760)
    test("a thread read before the community lists it is read once it's listed", () => {
        const userUpdate = {
            id: communityId,
            channels: [{ id: channelId, threadsRead: { 9: 1 } }],
        } as unknown as UserCanisterCommunitySummaryUpdates;
        const listed = update([]);
        listed.channelsUpdated[0].membership!.latestThreads = [
            { threadRootMessageIndex: 9, lastUpdated: 9n, latestEventIndex: 1, latestMessageIndex: 1 },
        ];
        const read = mergeCommunityUpdates([community()], [userUpdate], []);
        const out = mergeCommunityUpdates(read, [], [listed]);
        expect(
            out[0].channels[0].membership.latestThreads.find((t) => t.threadRootMessageIndex === 9),
        ).toMatchObject({ readUpTo: 1 });
    });
});

describe("mergeCommunityUpdates details last updated", () => {
    function withDetailsLastUpdated(): CommunitySummary {
        const c = community();
        c.detailsLastUpdated = 10n;
        c.channels[0].detailsLastUpdated = 11n;
        return c;
    }

    test("takes when the details last changed from the updates", () => {
        const out = mergeCommunityUpdates(
            [withDetailsLastUpdated()],
            [],
            [
                {
                    id: communityId,
                    detailsLastUpdated: 20n,
                    channelsUpdated: [{ id: channelId, detailsLastUpdated: 21n }],
                } as unknown as CommunityCanisterCommunitySummaryUpdates,
            ],
        );
        expect(out[0].detailsLastUpdated).toBe(20n);
        expect(out[0].channels[0].detailsLastUpdated).toBe(21n);
    });

    test("keeps it if the updates are from a canister which doesn't yet send it", () => {
        const out = mergeCommunityUpdates(
            [withDetailsLastUpdated()],
            [],
            [
                {
                    id: communityId,
                    channelsUpdated: [{ id: channelId }],
                } as unknown as CommunityCanisterCommunitySummaryUpdates,
            ],
        );
        expect(out[0].detailsLastUpdated).toBe(10n);
        expect(out[0].channels[0].detailsLastUpdated).toBe(11n);
    });
});
