import type {
    ChannelMatch,
    CombinedUnreadCounts,
    CommunityIdentifier,
    CommunitySummary,
    UnreadCounts,
} from "@client";
import { CommunityMap } from "@client";
import { muteAll } from "@src/logic/communities/muteAll";
import { describe, expect, test } from "vitest";
import {
    communityAction,
    communityKey,
    communityManageRows,
    headerMenuItems,
    matchingCommunities,
    nextCommunity,
    notJoinedRow,
    rowMenuItems,
    shownAsPreview,
    switcherCommunities,
    type CommunityMenuState,
} from "./community.adapter";

const all: CommunityMenuState = {
    canInvite: true,
    canManage: true,
    canLeave: true,
    muted: false,
    everyoneMuted: false,
};
const label = (a: string) => a;

describe("the community's menus", () => {
    test("the header's kebab: Invite, Mute all, Mute @everyone, Mark all as read, Manage, Leave", () => {
        expect(headerMenuItems(all, label).map((i) => i.id)).toEqual([
            "invite",
            "mute_all",
            "mute_everyone",
            "mark_all_read",
            "manage",
            "leave",
        ]);
        const leave = headerMenuItems(all, label).at(-1);
        expect(leave).toMatchObject({ danger: true, separator: true });
    });

    // a plain member: Invite only where the community's permissions let members invite
    // #11014: a platform moderator freezes a community from its page on a phone
    test("a platform moderator's Freeze or Unfreeze community comes last, after a divider", () => {
        expect(
            headerMenuItems({ ...all, moderation: { frozen: false } }, label).at(-1),
        ).toMatchObject({ id: "freeze_community", danger: true, separator: true });
        expect(headerMenuItems({ ...all, moderation: { frozen: true } }, label).at(-1)?.id).toBe(
            "unfreeze_community",
        );
        expect(headerMenuItems(all, label).map((i) => i.id)).not.toContain("freeze_community");
    });

    test("a member who can't invite or manage: the mutes, Mark all as read, Leave", () => {
        const member = { ...all, canInvite: false, canManage: false };
        expect(headerMenuItems(member, label).map((i) => i.id)).toEqual([
            "mute_all",
            "mute_everyone",
            "mark_all_read",
            "leave",
        ]);
    });

    /**
     * Invariant 1: the menus offer Unmute all channels only while every one of the user's channels
     * in the community is muted (`muted`, allChannelsMuted), and Mute all channels otherwise.
     */
    test("Unmute all channels in place of Mute all only while every channel is muted", () => {
        for (const items of [
            headerMenuItems({ ...all, muted: true }, label),
            rowMenuItems({ ...all, muted: true }, false, label),
        ]) {
            const ids = items.map((i) => i.id);
            expect(ids).toContain("unmute_all");
            expect(ids).not.toContain("mute_all");
        }
        for (const items of [headerMenuItems(all, label), rowMenuItems(all, false, label)]) {
            const ids = items.map((i) => i.id);
            expect(ids).toContain("mute_all");
            expect(ids).not.toContain("unmute_all");
        }
    });

    // #11263 invariants 1 and 2: a plain member's menus, the header's and the long-press, offer
    // Unmute @everyone only while @everyone is muted in every one of their channels in the
    // community (`everyoneMuted`, everyoneMutedInAll), and Mute @everyone otherwise. What the
    // unmute asks the client for is muteAll.spec's.
    test("Unmute @everyone in place of Mute @everyone only while it's muted in every channel", () => {
        const member = { ...all, canInvite: false, canManage: false };
        const everyone = { ...member, everyoneMuted: true };
        for (const items of [
            headerMenuItems(everyone, label),
            rowMenuItems(everyone, false, label),
        ]) {
            const ids = items.map((i) => i.id);
            expect(ids).toContain("unmute_everyone");
            expect(ids).not.toContain("mute_everyone");
        }
        for (const items of [headerMenuItems(member, label), rowMenuItems(member, false, label)]) {
            const ids = items.map((i) => i.id);
            expect(ids).toContain("mute_everyone");
            expect(ids).not.toContain("unmute_everyone");
        }
        expect(communityAction("unmute_everyone")).toBe("unmute_everyone");
    });

    /**
     * Invariant 2: Mute all mutes every channel, Unmute all unmutes every channel, and Mute
     * @everyone asks for @everyone only, never a channel's own mute.
     */
    test("each mute asks the client for what it says", async () => {
        const calls: unknown[][] = [];
        const client = {
            muteAllChannels: async (...args: unknown[]) => {
                calls.push(args);
                return true;
            },
        };
        const id: CommunityIdentifier = { kind: "community", communityId: "c1" };
        expect(await muteAll(client, id, "mute_all")).toBe(true);
        expect(await muteAll(client, id, "unmute_all")).toBe(true);
        expect(await muteAll(client, id, "mute_everyone")).toBe(true);
        // the client's `muted` defaults to true: Unmute all has to say false, never leave it out
        expect(calls).toEqual([
            [id, false, true],
            [id, false, false],
            [id, true, true],
        ]);
        expect(communityAction("unmute_all")).toBe("unmute_all");
        expect(communityAction("mute_everyone")).toBe("mute_everyone");
    });

    test("a community's long-press: Move to top but for the first", () => {
        expect(rowMenuItems(all, false, label)[0].id).toBe("move_to_top");
        expect(rowMenuItems(all, true, label).map((i) => i.id)).not.toContain("move_to_top");
        expect(rowMenuItems(all, true, label).map((i) => i.id)).not.toContain("invite");
    });

    test("the details' Manage: every settings page, in the plan's order", () => {
        expect(communityManageRows(label).map((r) => r.page)).toEqual([
            "channels",
            "user_groups",
            "invite",
            "gates",
            "rules",
            "permissions",
            "bots",
            "stats",
        ]);
    });

    test("a picked row's action", () => {
        expect(communityAction("manage")).toBe("manage");
        expect(communityAction("nonsense")).toBeUndefined();
    });
});

function match(channelId: number, flags: Partial<ChannelMatch> = {}): ChannelMatch {
    return {
        id: { kind: "channel", communityId: "c", channelId },
        name: `channel ${channelId}`,
        public: true,
        invited: false,
        avatar: { blobUrl: undefined },
        ...flags,
    } as ChannelMatch;
}

describe("the channels not joined", () => {
    // #11215: the backend refuses an owner the messages of a private channel they aren't in
    test("invariant: a private one the user isn't invited to doesn't open to read", () => {
        const readable = (flags: Partial<ChannelMatch>) =>
            notJoinedRow(match(3, flags), undefined).readable;
        expect(readable({ public: false })).toBe(false);
        expect(readable({ public: false, invited: true })).toBe(true);
        expect(readable({})).toBe(true);
    });

    test("show a lock when private", () => {
        expect(notJoinedRow(match(4, { public: false, invited: true }), undefined)).toMatchObject({
            key: "c/4",
            title: "channel 4",
            locked: true,
        });
    });

    test("show their own picture, else their community's", () => {
        const own = match(2, { avatar: { blobUrl: "/channel.png" } } as Partial<ChannelMatch>);
        expect(notJoinedRow(own, "/community.png").avatarUrl).toBe("/channel.png");
        expect(notJoinedRow(match(3), "/community.png").avatarUrl).toBe("/community.png");
        expect(notJoinedRow(match(3), undefined).avatarUrl).toBeUndefined();
    });
});

function community(id: string, name = id): CommunitySummary {
    return {
        kind: "community",
        id: { kind: "community", communityId: id },
        name,
        avatar: { blobUrl: undefined },
        public: true,
        memberCount: 3,
    } as CommunitySummary;
}

function counts(unmuted: number): CombinedUnreadCounts {
    const none = { muted: 0, unmuted: 0, mentions: false };
    return { chats: { ...none, unmuted }, threads: none };
}

describe("a community shown as a preview, over Explore", () => {
    const previewing = (c: CommunitySummary) => c.id.communityId === "p";

    test("one being previewed", () => {
        expect(shownAsPreview(community("p"), true, previewing)).toBe(true);
        expect(shownAsPreview(community("a"), true, previewing)).toBe(false);
    });

    // tapped in Explore, it's previewed a moment later: over Explore from the start (no slide back)
    test("one the client doesn't have yet, once the user's communities are in", () => {
        expect(shownAsPreview(undefined, true, previewing)).toBe(true);
    });

    // a cold start: the user's own community, not loaded yet
    test("not before the user's communities are in", () => {
        expect(shownAsPreview(undefined, false, previewing)).toBe(false);
    });
});

describe("the switcher's communities", () => {
    const id = (communityId: string): CommunityIdentifier => ({ kind: "community", communityId });

    test("in their order, the current one marked, with a dot for something unread", () => {
        const unread = new CommunityMap<CombinedUnreadCounts>();
        unread.set(id("b"), counts(4));
        const listed = switcherCommunities(
            [community("a"), community("b"), community("p"), community("left")],
            id("b"),
            unread,
            (c) => c.id.communityId === "p",
            (key) => key === communityKey(id("left")),
            () => "Public · 3 members",
        );
        expect(listed.map((c) => [c.key, c.current, c.dot])).toEqual([
            ["community/a", false, false],
            ["community/b", true, true],
        ]);
        expect(listed[0].sub).toBe("Public · 3 members");
    });

    // the Communities tab's dot is lit by a mention, so the switcher has to say whose it is
    test("have a dot for a mention, in a muted channel too, and none for a muted channel alone", () => {
        const dot = (chats: Partial<UnreadCounts>) => {
            const unread = new CommunityMap<CombinedUnreadCounts>();
            const none = counts(0);
            unread.set(id("a"), { ...none, chats: { ...none.chats, ...chats } });
            return switcherCommunities(
                [community("a")],
                id("a"),
                unread,
                () => false,
                () => false,
                () => "",
            )[0].dot;
        };
        expect(dot({ muted: 1, mentions: true })).toBe(true);
        expect(dot({ muted: 1 })).toBe(false);
    });

    test("searched by name", () => {
        const list = [{ name: "Meme Factory" }, { name: "Book club" }];
        expect(matchingCommunities(list, " meme ")).toEqual([{ name: "Meme Factory" }]);
        expect(matchingCommunities(list, "")).toEqual(list);
    });

    test("leaving one moves on to the next, else the one before, else none", () => {
        const list = [{ id: id("a") }, { id: id("b") }, { id: id("c") }];
        expect(nextCommunity(list, id("b"))).toEqual(id("c"));
        expect(nextCommunity(list, id("c"))).toEqual(id("b"));
        expect(nextCommunity([{ id: id("a") }], id("a"))).toBeUndefined();
    });
});
