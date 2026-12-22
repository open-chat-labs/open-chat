import {
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_OWNER,
    toDayString,
    type GroupCreation,
    type MemberMenu,
    type MemberRole,
} from "@client";
import type { NativeMenuItem } from "@openchat/ui/src/native/types";
import { durationParts, ttlDurationId } from "@src/logic/chats/disappearingMessages";
import type { ManageAccess } from "@src/logic/groupOrCommunity/detailsPermissions";
import type { GroupSettingsPage } from "../../router/locations";

// A chat's details as the native screens show them (native plan 10, Design Notes §3.6): the tiles
// under the name, a group's Manage list, the values its rows show, and a member's ⋯ as menu items.
// The words come in from the screen (`t`), translated, as the kit shows its rows' labels as they
// are.

export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** A tile under the name: a DM's Call / Search / Mute, a group's Mute / Search / Invite. */
export type DetailTileId = "call" | "search" | "mute" | "invite";

export type DetailTile = {
    id: DetailTileId;
    icon: string;
    label: string;
    /** A toggle that's on (muted): accent-tinted, as the web panel's tiles. */
    on: boolean;
    /** Shown, but there's nothing for it to do yet (a community's Search: TODO(design)). */
    disabled?: boolean;
};

function muteTile(muted: boolean, t: Translate): DetailTile {
    return {
        id: "mute",
        icon: muted ? "bell" : "bell-off",
        label: t(muted ? "native.details.tiles.unmute" : "native.details.tiles.mute"),
        on: muted,
    };
}

function searchTile(t: Translate): DetailTile {
    return { id: "search", icon: "search", label: t("native.details.tiles.search"), on: false };
}

/**
 * A DM's tiles: Call / Search / Mute. Call only where calls can be started in it, and Mute not
 * for a bot (a DM with a bot can't be muted, as the conversation's menu has it).
 */
export function dmTiles(
    state: { canCall: boolean; muted: boolean; isBot: boolean },
    t: Translate,
): DetailTile[] {
    return [
        ...(state.canCall
            ? [{ id: "call" as const, icon: "phone", label: t("native.details.tiles.call"), on: false }]
            : []),
        searchTile(t),
        ...(state.isBot ? [] : [muteTile(state.muted, t)]),
    ];
}

/**
 * Whether the tiles hold only Search (a bot's DM: no Call, no Mute): a row of one looks odd, so
 * Search goes on the cover, by Favourite, and there's no row.
 */
export function searchOnCover(tiles: DetailTile[]): boolean {
    return tiles.length === 1 && tiles[0].id === "search";
}

/**
 * A group's or channel's tiles: Mute / Search / Invite, Invite only for someone who can invite. An
 * embedded channel has no messages to be notified of, so no Mute.
 */
export function groupTiles(state: { canInvite: boolean; muted: boolean; embedded?: boolean }, t: Translate): DetailTile[] {
    return [
        ...(state.embedded ? [] : [muteTile(state.muted, t)]),
        searchTile(t),
        ...(state.canInvite
            ? [{ id: "invite" as const, icon: "invite", label: t("native.details.tiles.invite"), on: false }]
            : []),
    ];
}

/**
 * Manage is for whoever the chat's "Update group" permission lets edit it (`chatManageAccess`, as
 * the web's settings decide it), in a chat they can act in, whatever their role's name.
 */
export function showsManage(access: ManageAccess): boolean {
    return access.kind === "edit";
}

export type ManageRow = { page: GroupSettingsPage; icon: string; label: string };

/**
 * Manage's rows, in the design's order: Access gates, Rules, Permissions, Bots and webhooks, Stats.
 * An embedded channel has no messages, so no Rules or Bots and webhooks (isEmbeddedChannel).
 */
export function manageRows(t: Translate, embedded = false): ManageRow[] {
    return [
        { page: "gates", icon: "lock", label: t("native.details.manage.gates") },
        ...(embedded ? [] : [{ page: "rules" as const, icon: "rules", label: t("native.details.manage.rules") }]),
        { page: "permissions", icon: "shield", label: t("native.details.manage.permissions") },
        ...(embedded ? [] : [{ page: "bots" as const, icon: "bot", label: t("native.details.manage.bots") }]),
        { page: "stats", icon: "chart", label: t("native.details.manage.stats") },
    ];
}

/** A duration id ("8 hours") in the app's language. */
export function durationLabel(id: string, t: Translate): string {
    const parts = durationParts(id);
    return parts === undefined
        ? id
        : t(`native.details.duration.${parts.unit}`, { count: parts.count });
}

/**
 * The disappearing row's subtitle while on ("After 8 hours") in the app's language: a phrase of
 * its own for each unit, not "After {value}" around `durationLabel`'s words, since the
 * preposition sets the length's case in some languages ("Nach 30 Tagen", "Po 1 dniu", "Через 1
 * неделю").
 */
export function disappearAfterLabel(id: string, t: Translate): string {
    const parts = durationParts(id);
    return parts === undefined
        ? id
        : t(`native.details.disappearAfter.${parts.unit}`, { count: parts.count });
}

/** A group's disappearing messages as a value: Off, or how long they last. */
export function disappearingValue(ttl: bigint | undefined, t: Translate): string {
    return ttl === undefined ? t("native.you.off") : durationLabel(ttlDurationId(ttl), t);
}

/** Whether new members see the messages from before they joined. */
export function historyValue(visible: boolean, t: Translate): string {
    return t(visible ? "native.details.historyVisible" : "native.details.historyHidden");
}

/** A fact row's label and value. */
export type Fact = { label: string; value: string };

/**
 * About's facts on a group's creation: the day it was made, and who made it (`creator`, their
 * username, once it's known). None until it's been read, nor where it can't be (the history before
 * the reader joined is hidden): not its owner instead, who may not be who made it (ownership moves,
 * and there can be several).
 */
export function createdFacts(
    created: GroupCreation | undefined,
    creator: string | undefined,
    locale: string,
    t: Translate,
): Fact[] {
    if (created === undefined) return [];
    return [
        {
            label: t("native.details.created"),
            value: toDayString(new Date(Number(created.timestamp)), locale),
        },
        ...(creator === undefined
            ? []
            : [{ label: t("native.details.createdBy"), value: `@${creator}` }]),
    ];
}

const ROLE_WORDS: [MemberRole, string][] = [
    [ROLE_OWNER, "owner"],
    [ROLE_ADMIN, "admin"],
    [ROLE_MODERATOR, "moderator"],
    [ROLE_MEMBER, "member"],
];

/** A role's word in the keys ("owner", "admin" …); a role the app doesn't name is a member's. */
export function roleWord(role: MemberRole): string {
    return ROLE_WORDS.find(([r]) => r === role)?.[1] ?? "member";
}

/**
 * A member's ⋯ as menu items: the roles first (`role:<n>`), then Remove and Block, after a divider.
 * On your own row (`isMe`) the roles are steps down ("Step down to admin").
 */
export function memberMenuItems(
    menu: Extract<MemberMenu, { kind: "actions" }>,
    t: Translate,
    isMe = false,
): NativeMenuItem[] {
    const roles: NativeMenuItem[] = menu.roles.map((role) => ({
        id: `role:${role}`,
        label: t(`native.details.members.${isMe ? "stepDown" : "make"}.${roleWord(role)}`),
        icon: role === ROLE_MEMBER ? "user" : "shield",
    }));
    const danger: NativeMenuItem[] = [
        ...(menu.remove
            ? [{ id: "remove", label: t("native.details.members.remove"), icon: "user-minus", danger: true }]
            : []),
        ...(menu.block
            ? [{ id: "block", label: t("native.details.members.block"), icon: "ban", danger: true }]
            : []),
    ];
    if (roles.length > 0 && danger.length > 0) danger[0] = { ...danger[0], separator: true };
    return [...roles, ...danger];
}

/** The role a `role:<n>` menu item gives. */
export function menuItemRole(id: string): MemberRole | undefined {
    const m = id.match(/^role:(\d+)$/);
    if (m === null) return undefined;
    return ROLE_WORDS.find(([r]) => r === Number(m[1]))?.[0];
}
