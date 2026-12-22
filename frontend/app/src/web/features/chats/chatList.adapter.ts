import {
    chatIdentifierToString,
    type BotMatch,
    type ChatListSearchResults,
    type GroupChatIdentifier,
    type GroupMatch,
    type UserSummary,
} from "@client";
import type ChatListPanel from "@openchat/ui/src/features/components/ChatListPanel.svelte";
import type { MenuItem } from "@openchat/ui/src/lib/types";
import { swatchFor } from "@src/logic/chats/chatRow";
import type { CommunityMutes, MuteAllAction } from "@src/logic/communities/muteAll";
import type { CommunityMenuPermissions } from "@src/logic/groupOrCommunity/detailsPermissions";
import { freezeLabel } from "@src/logic/moderation/freeze";
import type { ComponentProps } from "svelte";

// The chat list's header menus (Chats and Favourites', a community's) and its search's rows for
// what isn't in the list. The chats' rows are logic/chats/chatRow's, shared with the native Chats
// tab.

/** ChatListPanel's row: a chat list row (logic/chats/chatRow) with its menu. */
export type ChatListPanelRow = NonNullable<ComponentProps<typeof ChatListPanel>["people"]>[number];

const icon = (name: string) => `var(--icon-${name}) center/contain no-repeat`;

const MARK_ALL_READ: MenuItem & { id: string } = {
    id: "markAllRead",
    label: "ui.chatListHeader.markAllRead",
    mask: icon("check-double"),
};

/**
 * ChatListHeader's menu in Chats and Favourites, as the library's own (`DMS_MENU`): Create new
 * group, then Mark all as read while the list has anything unread. The old UI greyed that item
 * out with nothing unread; the library's menu has no disabled item, so it's left out, as a row's
 * Mark as read is (#11222). Picking one reports its id (`onCreateGroup` for the first, `onMenu`).
 */
export function chatsHeaderMenu(anyUnread: boolean): (MenuItem & { id: string })[] {
    const items: (MenuItem & { id: string })[] = [
        { id: "createGroup", label: "ui.chatListHeader.createGroup", mask: icon("group") },
    ];
    if (anyUnread) items.push(MARK_ALL_READ);
    return items;
}

export type CommunityHeaderMenuState = CommunityMenuPermissions & {
    /** A member, not someone previewing the community (whose menu is Members only). */
    member: boolean;
    canManageUserGroups: boolean;
    /** Its channels have something unread: Mark all as read is offered only then (#11222). */
    anyUnread: boolean;
    /** What's muted in all the user's channels of it now: the menu offers the other way. */
    mutes: CommunityMutes;
    /**
     * A platform moderator's Freeze or Unfreeze community (the old desktop menu's), with whether
     * it's frozen now; undefined for anyone else.
     */
    moderation: { frozen: boolean } | undefined;
    /** The app's words for a key. */
    label: (key: string) => string;
};

/**
 * ChatListHeader's community menu, as the design's (`_commMenuAll`): members, invite, edit, new
 * channel, embedded channel, new user group, mark all read, then leave and delete, where the app's rules allow them. Members,
 * invite and edit open Manage. After mark all read, every member's two mutes of all its channels
 * (their notifications, their @everyone), as the old community menu's and the native one's: each
 * one's id is its MuteAllAction (TODO(design): the design's menu has no mute items). Last, a platform moderator's Freeze or Unfreeze community
 * (TODO(design): the design has no moderator items). Picking one reports its id (`onMenu`).
 */
export function communityHeaderMenu(
    state: CommunityHeaderMenuState,
): (MenuItem & { id: string })[] {
    const { label } = state;
    const items: (MenuItem & { id: string })[] = [
        { id: "members", label: "ui.chatListHeader.members", mask: icon("users") },
    ];
    // the design's preview mode: "header menus reduced", a preview's to Members
    if (!state.member) {
        items.push(...communityModerationItems(state));
        return items;
    }
    if (state.canInvite) {
        items.push({ id: "invite", label: "ui.chatListHeader.invite", mask: icon("invite") });
    }
    if (state.canEdit) {
        items.push({
            id: "editCommunity",
            label: "ui.chatListHeader.editCommunity",
            mask: icon("edit"),
        });
    }
    if (state.canCreateChannel) {
        items.push(
            { id: "newChannel", label: "ui.chatListHeader.newChannel", mask: icon("plus") },
            {
                id: "embedChannel",
                label: "ui.chatListHeader.addEmbeddedChannel",
                mask: icon("embed"),
            },
        );
    }
    if (state.canManageUserGroups) {
        items.push({
            id: "newUserGroup",
            label: "ui.groupPanel.menu.newUserGroup",
            mask: icon("at"),
        });
    }
    if (state.anyUnread) items.push(MARK_ALL_READ);
    items.push(
        state.mutes.muted
            ? {
                  id: "unmute_all" satisfies MuteAllAction,
                  label: label("native.community.menu.unmuteAll"),
                  mask: icon("bell"),
              }
            : {
                  id: "mute_all" satisfies MuteAllAction,
                  label: label("native.communityDetails.muteAll"),
                  mask: icon("bell-off"),
              },
        state.mutes.everyoneMuted
            ? {
                  id: "unmute_everyone" satisfies MuteAllAction,
                  label: label("native.community.menu.unmuteEveryone"),
                  mask: icon("at"),
              }
            : {
                  id: "mute_everyone" satisfies MuteAllAction,
                  label: label("native.community.menu.muteEveryone"),
                  mask: icon("at-off"),
              },
    );
    if (state.canLeave) {
        items.push({
            id: "leave",
            label: "ui.chatListHeader.leaveCommunity",
            mask: icon("exit"),
            variant: "danger",
        });
    }
    if (state.canDelete) {
        items.push({
            id: "delete",
            label: label("communities.delete"),
            mask: icon("trash"),
            variant: "danger",
        });
    }
    items.push(...communityModerationItems(state));
    return items;
}

/** A platform moderator's Freeze or Unfreeze community; none for anyone else. */
function communityModerationItems({
    moderation,
    label,
}: CommunityHeaderMenuState): (MenuItem & { id: string })[] {
    if (moderation === undefined) return [];
    const { frozen } = moderation;
    return [
        {
            id: frozen ? "unfreezeCommunity" : "freezeCommunity",
            label: label(freezeLabel("community", frozen).key),
            mask: icon(frozen ? "lock-open" : "lock"),
            variant: frozen ? "regular" : "danger",
        },
    ];
}

/**
 * What picking a search result does: a chat with the user or bot, or a public group's preview (its
 * page, as a link to it opens).
 */
export type FoundTarget =
    | { kind: "chat_with"; userId: string }
    | { kind: "group"; chatId: GroupChatIdentifier };

/** A search result's row and what picking it does. */
export type FoundRow = { row: ChatListPanelRow; target: FoundTarget };

/** The search's rows for what isn't in the list: ChatListPanel's `people` and `groups`. */
export type FoundRows = { people: FoundRow[]; groups: FoundRow[] };

export type FoundRowsInput = {
    /** What the search found outside the list (`outsideList`). */
    found: ChatListSearchResults;
    /** A user's name as the app shows it. */
    userName: (user: UserSummary) => string;
    /**
     * Whether a user is suspended now (`allUsersStore`, else the search's copy), so a person's row
     * follows a suspend or un-suspend after the search, as their DM's row does.
     */
    userSuspended: (user: UserSummary) => boolean;
    /** A person's own picture; none gives the row's swatch (ownUserAvatarUrl). */
    userAvatar: (user: UserSummary) => string | undefined;
    botAvatar: (bot: BotMatch) => string;
    /** A group's own picture; none gives the row's swatch (ownGroupAvatarUrl). */
    groupAvatar: (group: GroupMatch) => string | undefined;
    /** A group's line: its member count, in the app's words. */
    members: (count: number) => string;
};

type FoundFields = Pick<
    ChatListPanelRow,
    "title" | "preview" | "kind" | "color" | "avatarUrl" | "suspended"
>;

function foundRow(id: string, fields: FoundFields): ChatListPanelRow {
    return { id: `found:${id}`, ...fields, time: "", menu: [] };
}

// a user's or bot's swatch is their DM's, a group's its chat's
const dmSwatch = (userId: string) =>
    swatchFor(chatIdentifierToString({ kind: "direct_chat", userId }));

/**
 * The search's rows for what isn't in the list. People, ChatListPanel's `people` (its People tab
 * and All's People section): people, then bots, a person's line their @username, a bot's its
 * description; a suspended person is marked as a DM's row is (`suspended`). Groups, its `groups`
 * (the Groups tab and All's Groups section, the user's decision of 2026-11-12; web plan 04 has
 * none): the public groups found, each with its member count. Their ids can't be a chat's
 * (`found:…`), and they have no menu.
 */
export function foundRows(input: FoundRowsInput): FoundRows {
    const { found } = input;
    const users = found.users.map(
        (user): FoundRow => ({
            row: foundRow(`user:${user.userId}`, {
                title: input.userName(user),
                preview: `@${user.username}`,
                kind: "user",
                color: dmSwatch(user.userId),
                avatarUrl: input.userAvatar(user),
                suspended: input.userSuspended(user),
            }),
            target: { kind: "chat_with", userId: user.userId },
        }),
    );
    const bots = found.bots.map(
        (bot): FoundRow => ({
            row: foundRow(`bot:${bot.id}`, {
                title: bot.name,
                preview: bot.definition.description,
                kind: "user",
                color: dmSwatch(bot.id),
                avatarUrl: input.botAvatar(bot),
            }),
            target: { kind: "chat_with", userId: bot.id },
        }),
    );
    const groups = found.groups.map(
        (group): FoundRow => ({
            row: foundRow(`group:${group.chatId.groupId}`, {
                title: group.name,
                preview: input.members(group.memberCount),
                kind: "group",
                color: swatchFor(chatIdentifierToString(group.chatId)),
                avatarUrl: input.groupAvatar(group),
            }),
            target: { kind: "group", chatId: group.chatId },
        }),
    );
    return { people: [...users, ...bots], groups };
}
