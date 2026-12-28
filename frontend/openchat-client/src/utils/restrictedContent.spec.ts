import {
    ChatMap,
    CommunityMap,
    emptyCombinedUnreadCounts,
    ModerationFlags,
    type ChannelSummary,
    type ChatSummary,
    type CombinedUnreadCounts,
    type CommunitySummary,
    type GroupChatSummary,
} from "@shared";
import { afterEach, describe, expect, test, vi } from "vitest";

// The user's communities, by id, as the client's communitiesStore has them
const communities = vi.hoisted(() => new Map<string, CommunitySummary>());

// The real stores module pulls in most of the client, which makes each fresh import slow
vi.mock("../state/app/stores", () => ({
    communitiesStore: {
        value: { get: (id: { communityId: string }) => communities.get(id.communityId) },
    },
}));

async function load(appStore: boolean) {
    vi.resetModules();
    vi.stubEnv("OC_APP_STORE", appStore ? "true" : "false");
    return await import("./restrictedContent");
}

// Bits mirror MODERATION_CATEGORY_NAMES
const sexual = 1;
const sexualMinors = 2;
const violence = 4;
const violenceGraphic = 8;
const harassment = 16;
const harassmentThreatening = 32;
const selfHarm = 64;
const illicit = 128;

describe("messageFlagsRestricted", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    test("never restricts outside the app store build", async () => {
        const { messageFlagsRestricted } = await load(false);
        expect(messageFlagsRestricted(sexual | sexualMinors | violenceGraphic)).toBe(false);
    });

    test("hides severe categories in the app store build", async () => {
        const { messageFlagsRestricted } = await load(true);
        for (const flag of [sexual, sexualMinors, violenceGraphic, harassmentThreatening]) {
            expect(messageFlagsRestricted(flag)).toBe(true);
        }
    });

    test("shows messages flagged only for mild categories in the app store build", async () => {
        const { messageFlagsRestricted } = await load(true);
        expect(messageFlagsRestricted(harassment)).toBe(false);
        expect(messageFlagsRestricted(violence)).toBe(false);
        expect(messageFlagsRestricted(illicit)).toBe(false);
        expect(messageFlagsRestricted(selfHarm)).toBe(false);
        expect(messageFlagsRestricted(harassment | violence | illicit | selfHarm)).toBe(false);
        expect(messageFlagsRestricted(harassment | harassmentThreatening)).toBe(true);
        expect(messageFlagsRestricted(undefined)).toBe(false);
    });
});

function community(communityId: string, moderationFlags: number): CommunitySummary {
    return {
        kind: "community",
        id: { kind: "community", communityId },
        moderationFlags,
    } as CommunitySummary;
}

function group(groupId: string, moderationFlags: number): GroupChatSummary {
    return {
        kind: "group_chat",
        id: { kind: "group_chat", groupId },
        moderationFlags,
    } as GroupChatSummary;
}

function channel(communityId: string, channelId: number): ChannelSummary {
    return {
        kind: "channel",
        id: { kind: "channel", communityId, channelId },
    } as ChannelSummary;
}

describe("unrestrictedChats and unrestrictedCommunities", () => {
    const adult = community("adult", ModerationFlags.Adult);
    const offensive = community("offensive", ModerationFlags.Offensive);
    const fine = community("fine", 0);
    // under review alone hides nothing
    const reviewed = community("reviewed", ModerationFlags.UnderReview);
    const chats = ChatMap.fromList([
        group("adult", ModerationFlags.Adult),
        group("offensive", ModerationFlags.Offensive),
        group("fine", 0),
        channel("adult", 1),
        channel("fine", 2),
    ]);

    afterEach(() => {
        vi.unstubAllEnvs();
        communities.clear();
    });

    function keys(map: ChatMap<{ id: unknown }>): string[] {
        return [...map.values()].map((c) => JSON.stringify(c.id));
    }

    /** #10846 invariant 2: a store build never shows a restricted chat or community */
    test("an app store build lists no restricted group, channel or community", async () => {
        const { unrestrictedChats, unrestrictedCommunities } = await load(true);
        for (const c of [adult, offensive, fine, reviewed]) communities.set(c.id.communityId, c);

        expect(keys(unrestrictedChats(chats))).toEqual(
            keys(ChatMap.fromList([group("fine", 0), channel("fine", 2)])),
        );
        expect(unrestrictedCommunities([adult, offensive, fine, reviewed])).toEqual([
            fine,
            reviewed,
        ]);
    });

    test("every other build lists them all", async () => {
        const { unrestrictedChats, unrestrictedCommunities } = await load(false);
        for (const c of [adult, offensive, fine]) communities.set(c.id.communityId, c);

        expect(keys(unrestrictedChats(chats))).toEqual(keys(chats));
        expect(unrestrictedCommunities([adult, offensive, fine])).toEqual([adult, offensive, fine]);
    });

    /** #11215 invariant 4: the Communities tab's dot could never be cleared otherwise */
    test("a restricted community's unread messages count in every build but an app store one", async () => {
        const unread = new CommunityMap<CombinedUnreadCounts>();
        const counts = (unmuted: number, mentions: boolean) => ({
            ...emptyCombinedUnreadCounts(),
            chats: { muted: 0, unmuted, mentions },
        });
        unread.set(adult.id, counts(2, true));
        unread.set(fine.id, counts(1, false));

        const store = await load(true);
        expect(store.unrestrictedCommunitiesUnread([adult, fine], unread)).toEqual({
            muted: 0,
            unmuted: 1,
            mentions: false,
        });
        const web = await load(false);
        expect(web.unrestrictedCommunitiesUnread([adult, fine], unread)).toEqual({
            muted: 0,
            unmuted: 3,
            mentions: true,
        });
    });

    /** #11336 invariant 1: nor could the Chats tab's count */
    test("a restricted group's unread messages and mentions count in every build but an app store one", async () => {
        const counts = (unmuted: number, mentions: boolean) => ({
            ...emptyCombinedUnreadCounts(),
            chats: { muted: 0, unmuted, mentions },
        });
        const groups = ChatMap.fromList([group("adult", ModerationFlags.Adult), group("fine", 0)]);
        const isAdult = (c: ChatSummary) => c.kind === "group_chat" && c.id.groupId === "adult";
        // two unread and a mention in the adult group, one unread in the other
        const count = (chats: Iterable<ChatSummary>) =>
            [...chats].some(isAdult) ? counts(3, true) : counts(1, false);
        const direct = counts(4, false);

        const store = await load(true);
        expect(
            store.unrestrictedChatsUnread(direct, count(groups.values()), groups, count),
        ).toEqual({ muted: 0, unmuted: 5, mentions: false });
        const web = await load(false);
        expect(web.unrestrictedChatsUnread(direct, count(groups.values()), groups, count)).toEqual({
            muted: 0,
            unmuted: 7,
            mentions: true,
        });
    });
});
