import {
    buildUserAvatarUrl,
    chatIdentifierToString,
    ownUserAvatarUrl,
    type BotMatch,
    type GroupMatch,
    type UserSummary,
} from "@client";
import { swatchFor } from "@src/logic/swatch";
import { botAvatarUrl } from "@src/logic/chats/chatSearch";
import { NOT_MUTED, type CommunityMutes } from "@src/logic/communities/muteAll";
import { chatsHeaderMenu, communityHeaderMenu, foundRows } from "./chatList.adapter";

describe("the search's rows for what isn't in the list", () => {
    const user = { userId: "u1", username: "lucy", displayName: "Lucy" } as UserSummary;
    const bot = { id: "b1", name: "Helper", definition: { description: "Helps" } } as BotMatch;
    const hikers = {
        kind: "group_match",
        chatId: { kind: "group_chat", groupId: "g1" },
        name: "Hikers",
        memberCount: 42,
        blobUrl: "hikers.png",
    } as GroupMatch;
    const input = {
        userName: (u: UserSummary) => u.displayName ?? u.username,
        userSuspended: (u: UserSummary) => u.suspended,
        userAvatar: (u: UserSummary) => `user:${u.userId}`,
        botAvatar: (b: BotMatch) => `bot:${b.id}`,
        groupAvatar: (g: GroupMatch) => g.blobUrl,
        members: (count: number) => `${count} members`,
    };
    const found = foundRows({ ...input, found: { users: [user], bots: [bot], groups: [hikers] } });
    const rows = found.people;

    test("are people, then bots, in no section of the list's (they're the panel's People)", () => {
        expect(rows.map(({ row }) => [row.title, row.preview, row.section, row.avatarUrl])).toEqual(
            [
                ["Lucy", "@lucy", undefined, "user:u1"],
                ["Helper", "Helps", undefined, "bot:b1"],
            ],
        );
    });

    test("have ids no chat has, and no menu", () => {
        expect(rows.map(({ row }) => row.id)).toEqual(["found:user:u1", "found:bot:b1"]);
        expect(rows.every(({ row }) => row.menu?.length === 0)).toBe(true);
    });

    test("have their own pictures, else none (the swatch), but a bot the bot picture", () => {
        const pattern = "https://{canisterId}.raw.icp0.io/{blobType}/{blobId}";
        const person = (userId: string, avatarId?: bigint) =>
            ({
                userId,
                username: userId,
                blobUrl: buildUserAvatarUrl(pattern, userId, avatarId),
            }) as UserSummary;
        const avatars = (found: Parameters<typeof foundRows>[0]["found"]) =>
            foundRows({
                ...input,
                found,
                userName: (u) => u.username,
                userSuspended: () => false,
                // as the chat list has them (ChatsScreen)
                userAvatar: ownUserAvatarUrl,
                botAvatar: botAvatarUrl,
            }).people.map(({ row }) => row.avatarUrl);

        expect(
            avatars({
                users: [person("lucy", 3n), person("tom")],
                bots: [bot, { ...bot, id: "b2", avatarUrl: "b2.png" }],
                groups: [],
            }),
        ).toEqual([
            buildUserAvatarUrl(pattern, "lucy", 3n),
            undefined,
            "/assets/bot_avatar.svg",
            "b2.png",
        ]);
    });

    test("mark a suspended person as a DM's row is, as they are now; others and bots aren't", () => {
        // u2 was suspended when found and has been un-suspended since; u1 the other way round
        const now = new Map([
            ["u1", true],
            ["u2", false],
        ]);
        const marked = foundRows({
            ...input,
            found: {
                users: [user, { ...user, userId: "u2", suspended: true }],
                bots: [bot],
                groups: [],
            },
            userName: (u) => u.username,
            userSuspended: (u) => now.get(u.userId) ?? u.suspended,
            userAvatar: () => undefined,
            botAvatar: () => "",
        });
        expect(marked.people.map(({ row }) => row.suspended ?? false)).toEqual([
            true,
            false,
            false,
        ]);
    });

    test("start a chat with the person or bot", () => {
        expect(rows.map(({ target }) => target)).toEqual([
            { kind: "chat_with", userId: "u1" },
            { kind: "chat_with", userId: "b1" },
        ]);
    });

    // the user's decision of 2026-11-12: the search lists public groups, apart from the people
    test("have the public groups apart: their picture, name and member count, no menu", () => {
        expect(found.groups.map(({ row }) => row)).toEqual([
            {
                id: "found:group:g1",
                title: "Hikers",
                preview: "42 members",
                kind: "group",
                color: swatchFor(chatIdentifierToString(hikers.chatId)),
                avatarUrl: "hikers.png",
                time: "",
                menu: [],
            },
        ]);
    });

    test("open a group's preview", () => {
        expect(found.groups.map(({ target }) => target)).toEqual([
            { kind: "group", chatId: { kind: "group_chat", groupId: "g1" } },
        ]);
    });
});

describe("the Chats and Favourites header menu", () => {
    // #11222 invariant 3: Mark all as read can't be picked when the list has nothing unread
    test("offers Mark all as read only while the list has something unread", () => {
        const ids = (anyUnread: boolean) => chatsHeaderMenu(anyUnread).map((item) => item.id);
        expect(ids(true)).toEqual(["createGroup", "markAllRead"]);
        expect(ids(false)).toEqual(["createGroup"]);
    });
});

describe("a community's header menu", () => {
    const ids = (
        can: { canCreateChannel: boolean; canManageUserGroups: boolean },
        moderation?: { frozen: boolean },
        anyUnread = false,
    ) =>
        communityHeaderMenu({
            member: true,
            canLeave: true,
            canDelete: false,
            canEdit: true,
            canInvite: true,
            mutes: NOT_MUTED,
            ...can,
            anyUnread,
            moderation,
            label: (key) => key,
        }).map((item) => item.id);

    // #11222 invariant 3: Mark all as read can't be picked when its channels have nothing unread
    test("offers Mark all as read only while its channels have something unread", () => {
        const can = { canCreateChannel: false, canManageUserGroups: false };
        expect(ids(can, undefined, true)).toContain("markAllRead");
        expect(ids(can)).not.toContain("markAllRead");
    });

    // 4b invariant 7: New user group only for someone who may manage user groups
    test("offers New user group only to someone who may manage them", () => {
        expect(ids({ canCreateChannel: true, canManageUserGroups: false })).not.toContain(
            "newUserGroup",
        );
        expect(ids({ canCreateChannel: true, canManageUserGroups: true })).toContain(
            "newUserGroup",
        );
    });

    // 4b invariant 7: New channel and Add embedded channel only for someone who can create one
    test("offers the new channel items only to someone who can create a channel", () => {
        const without = ids({ canCreateChannel: false, canManageUserGroups: true });
        expect(without).not.toContain("newChannel");
        expect(without).not.toContain("embedChannel");
        expect(ids({ canCreateChannel: true, canManageUserGroups: true })).toEqual(
            expect.arrayContaining(["newChannel", "embedChannel"]),
        );
    });

    // the old desktop community menu: Freeze or Unfreeze community for platform moderators only,
    // as the community is now
    test("offers a platform moderator Freeze or Unfreeze community, last", () => {
        const can = { canCreateChannel: false, canManageUserGroups: false };
        expect(ids(can).some((id) => id.includes("reeze"))).toBe(false);
        expect(ids(can, { frozen: false }).at(-1)).toBe("freezeCommunity");
        expect(ids(can, { frozen: true }).at(-1)).toBe("unfreezeCommunity");
    });

    // #10816 invariant 2: a community the user is only previewing offers Members, and a platform
    // moderator's Freeze, nothing else
    test("offers someone previewing it Members only", () => {
        const preview = (moderation?: { frozen: boolean }) =>
            communityHeaderMenu({
                member: false,
                canLeave: false,
                canDelete: false,
                canEdit: false,
                canInvite: false,
                canCreateChannel: false,
                canManageUserGroups: false,
                anyUnread: true,
                mutes: NOT_MUTED,
                moderation,
                label: (key) => key,
            }).map((item) => item.id);
        expect(preview()).toEqual(["members"]);
        expect(preview({ frozen: false })).toEqual(["members", "freezeCommunity"]);
    });

    // #11225 invariants 1 and 2: an owner (every right) and a plain member (none) are each offered
    // both mutes of all the channels, and the unmute of whichever is muted in them all now
    test("offers every member both mutes of all channels, and each one's unmute once muted", () => {
        for (const can of [true, false]) {
            const menu = (mutes: CommunityMutes) =>
                communityHeaderMenu({
                    member: true,
                    canLeave: true,
                    canDelete: can,
                    canEdit: can,
                    canInvite: can,
                    canCreateChannel: can,
                    canManageUserGroups: can,
                    anyUnread: false,
                    mutes,
                    moderation: undefined,
                    label: (key) => key,
                }).map((item) => item.id);
            expect(menu(NOT_MUTED)).toEqual(expect.arrayContaining(["mute_all", "mute_everyone"]));
            const muted = menu({ muted: true, everyoneMuted: false });
            expect(muted).toEqual(expect.arrayContaining(["unmute_all", "mute_everyone"]));
            expect(muted).not.toContain("mute_all");
            const everyone = menu({ muted: false, everyoneMuted: true });
            expect(everyone).toEqual(expect.arrayContaining(["mute_all", "unmute_everyone"]));
            expect(everyone).not.toContain("mute_everyone");
        }
    });
});
