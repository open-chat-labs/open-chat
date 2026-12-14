import {
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_OWNER,
    type CommunityPermissionRole,
    type CommunityPermissions,
    type CommunitySummary,
    type VersionedRules,
} from "@client";
import {
    MAX_DESC_LENGTH,
    MAX_NAME_LENGTH,
    MIN_NAME_LENGTH,
} from "@src/logic/groupOrCommunity/community.svelte";
import { defaultCommunityPermissions } from "@src/stores/community";
import type { CommunitySettingsPage } from "../../router/locations";
import type { PermissionRow, Translate } from "../groupSettings/settings.adapter";

// A community's settings pages (native plan 12 "Community details" → Manage, on plan 11's pages):
// their titles, when a page can make its draft, the Edit community page's checks, and the
// community's permissions (its seven, for owners, admins or members) as the Permissions page
// shows them. Words come back translated through `t`.

/** A community settings page's title: Edit community, or its Manage row's. */
export function communityPageTitle(page: CommunitySettingsPage, t: Translate): string {
    switch (page) {
        case "edit":
            return t("native.communitySettings.edit");
        case "channels":
            return t("native.community.manage.channels");
        case "user_groups":
            return t("native.community.manage.userGroups");
        case "invite":
            return t("native.community.manage.invite");
        default:
            return t(`native.details.manage.${page}`);
    }
}

/**
 * Whether a page on the community's draft can make it: once the community is in, and for Rules
 * once its rules are too (they come as it's selected; `failed` if its details, which hold them,
 * didn't load, and `not_selected` if it isn't selected, so nothing loads them). A Rules
 * draft made without them would hold the default rules, and saving it would put those in place of
 * the community's.
 */
export function communitySettingsReady(
    page: CommunitySettingsPage,
    community: CommunitySummary | undefined,
    rules: VersionedRules | undefined,
    selected: boolean,
    detailsFailed: boolean,
): "ready" | "waiting" | "failed" | "not_selected" {
    if (community === undefined) return "waiting";
    if (page !== "rules" || rules !== undefined) return "ready";
    if (!selected) return "not_selected";
    return detailsFailed ? "failed" : "waiting";
}

/** Whether a name is as long as a community's may be, as it's saved: trimmed. */
export function communityNameValid(name: string): boolean {
    const length = name.trim().length;
    return length >= MIN_NAME_LENGTH && length <= MAX_NAME_LENGTH;
}

/**
 * Whether the draft can be saved: the shared editor's checks (`editorValid`: the rules, the name
 * untrimmed), the name trimmed as the page shows it, and a description no longer than a
 * community's may be, which the editor doesn't check.
 */
export function communityDraftSavable(community: CommunitySummary, editorValid: boolean): boolean {
    return (
        editorValid &&
        communityNameValid(community.name) &&
        community.description.length <= MAX_DESC_LENGTH
    );
}

// ── permissions ──

export type CommunityPermission = keyof CommunityPermissions;

/**
 * The Permissions page's cards (the plan has a group's; a community's seven are split as the web
 * dialog lists them): who runs the membership, then who makes channels and user groups.
 */
export const COMMUNITY_PERMISSION_CARDS: {
    card: "members" | "channels";
    permissions: CommunityPermission[];
}[] = [
    {
        card: "members",
        permissions: ["changeRoles", "updateDetails", "inviteUsers", "removeMembers"],
    },
    {
        card: "channels",
        permissions: ["createPublicChannel", "createPrivateChannel", "manageUserGroups"],
    },
];

// a community's roles: no moderators, and nothing is nobody's
const COMMUNITY_ROLE_IDS: [CommunityPermissionRole, string][] = [
    [ROLE_OWNER, "owner"],
    [ROLE_ADMIN, "admin"],
    [ROLE_MEMBER, "member"],
];

/** A community role as its menu's option id. */
export function communityRoleId(role: CommunityPermissionRole): string {
    return COMMUNITY_ROLE_IDS.find(([r]) => r === role)?.[1] ?? "admin";
}

/** The role an option id stands for. */
export function communityRoleOf(id: string): CommunityPermissionRole | undefined {
    return COMMUNITY_ROLE_IDS.find(([, i]) => i === id)?.[0];
}

/** A permission's role menu: the lowest role that has it, in a group's words. */
export function communityRoleOptions(t: Translate): { id: string; label: string }[] {
    return COMMUNITY_ROLE_IDS.map(([, id]) => ({
        id,
        label: t(`native.groupSettings.permissions.role.${id}`),
    }));
}

/** A card's permissions, each with its role and whether that's other than the default. */
export function communityPermissionRows(
    permissions: CommunityPermissions,
    card: "members" | "channels",
    t: Translate,
): PermissionRow[] {
    const defaults = defaultCommunityPermissions();
    const keys = COMMUNITY_PERMISSION_CARDS.find((c) => c.card === card)?.permissions ?? [];
    return keys.map((key) => ({
        key,
        label: t(`native.communitySettings.permissions.perm.${key}`),
        value: communityRoleId(permissions[key]),
        changed: permissions[key] !== defaults[key],
    }));
}

// ── user groups ──

export type UserGroupRow = { id: number; mention: string; members: string };

/** A user group as its page's list shows it: its name and how many are in it. */
export type ListedUserGroup = { id: number; name: string; count: number };

/** The User groups page's rows: each group as it's mentioned, with its size, by name. */
export function userGroupRows(groups: readonly ListedUserGroup[], t: Translate): UserGroupRow[] {
    return [...groups]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((g) => ({
            id: g.id,
            mention: `@${g.name}`,
            members: t("native.communitySettings.userGroups.members", { count: g.count }),
        }));
}

/**
 * The selected community's user groups as the client holds them: in full (`held`, who's in each)
 * once its details are in, or not yet (`loading`: they're cleared as a community is selected,
 * until its details come; `failed` if they didn't load); or none, for a community that isn't
 * selected (`not_selected`).
 */
export type HeldUserGroups =
    | {
          kind: "held";
          groups: Iterable<{ id: number; name: string; members: ReadonlySet<string> }>;
      }
    | { kind: "loading" }
    | { kind: "failed" }
    | { kind: "not_selected" };

/**
 * Whether the client holds a community's or chat's details: only while it's selected, and once
 * they're in. Until then what comes from them is empty, as it is when there's none of it.
 */
export type DetailsState = "held" | "loading" | "failed" | "not_selected";

export function detailsState(selected: boolean, held: boolean, failed: boolean): DetailsState {
    if (!selected) return "not_selected";
    if (held) return "held";
    return failed ? "failed" : "loading";
}

/** The selected community's user groups, if `community` is it, once its details are in. */
export function heldUserGroups(
    community: string,
    selected: string | undefined,
    detailsFor: string | undefined,
    detailsFailed: boolean,
    groups: Iterable<{ id: number; name: string; members: ReadonlySet<string> }>,
): HeldUserGroups {
    const kind = detailsState(selected === community, detailsFor === community, detailsFailed);
    return kind === "held" ? { kind, groups } : { kind };
}

/**
 * What a community's User groups page shows. The client holds a community's user groups in full
 * (who's in each), and its members to pick from, only while it's selected; a community opened
 * from the switcher's long-press may not be. Then its groups are listed from the community itself
 * (names and sizes), and none can be opened or made: a group's page would be another community's.
 * While the selected one's are loading, or failed to, the page says so, with nothing to open or
 * make (an empty list would read as "No user groups yet"). Making them is for those who may manage
 * them (`canManage`).
 */
export type UserGroupsView =
    | { kind: "loading" }
    | { kind: "failed" }
    | {
          kind: "groups";
          groups: ListedUserGroup[];
          /** Whether a group opens its page. */
          open: boolean;
          /** Whether New user group shows. */
          create: boolean;
      };

export function userGroupsView(
    community: Pick<CommunitySummary, "userGroups">,
    held: HeldUserGroups,
    canManage: boolean,
): UserGroupsView {
    switch (held.kind) {
        case "loading":
        case "failed":
            return held;
        case "not_selected":
            return {
                kind: "groups",
                groups: [...community.userGroups.values()].map((g) => ({
                    id: g.id,
                    name: g.name,
                    count: g.memberCount,
                })),
                open: false,
                create: false,
            };
        case "held":
            return {
                kind: "groups",
                groups: [...held.groups].map((g) => ({
                    id: g.id,
                    name: g.name,
                    count: g.members.size,
                })),
                open: true,
                create: canManage,
            };
    }
}

/**
 * The people a user group's page offers: the community's members it knows of matching the search
 * (`matches`: by name or @username, `memberMatchesSearch`; the user too, as the old editors had
 * it), by name.
 */
export function userGroupPeople<U extends { username: string; displayName?: string }>(
    members: readonly U[],
    matches: (user: U) => boolean,
): U[] {
    const name = (u: U) => u.displayName ?? u.username;
    return members.filter(matches).sort((a, b) => name(a).localeCompare(name(b)));
}

/** How many of the permissions are other than the defaults. */
export function changedCommunityPermissions(permissions: CommunityPermissions): number {
    const defaults = defaultCommunityPermissions();
    return COMMUNITY_PERMISSION_CARDS.flatMap((c) => c.permissions).filter(
        (key) => permissions[key] !== defaults[key],
    ).length;
}
