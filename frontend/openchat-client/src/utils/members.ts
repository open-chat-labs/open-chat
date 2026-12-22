import {
    compareRoles,
    i18nKey,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_OWNER,
    stripSuspendedGate,
    type AccessGateConfig,
    type ExternalBot,
    type FullMember,
    type Member,
    type MemberRole,
    type MessageFormatter,
    type ReadonlySet,
    type ResourceKey,
    type UserLookup,
    type UserSummary,
} from "@shared";
import { isSameOrSenior, roleAsText } from "./permissions";

/** The members whose user is held, each with their display name in the chat or community. */
export function knownMembers(users: UserLookup, members: Iterable<Member>): FullMember[] {
    const known: FullMember[] = [];
    for (const m of members) {
        const user = users.get(m.userId);
        if (user) {
            known.push({
                ...user,
                ...m,
                displayName: m.displayName ?? user.displayName,
            });
        }
    }
    return known;
}

/** The held users among `ids`. */
export function usersFromIds(users: UserLookup, ids: ReadonlySet<string>): UserSummary[] {
    const found: UserSummary[] = [];
    for (const id of ids) {
        const user = users.get(id);
        if (user) {
            found.push(user);
        }
    }
    return found;
}

export function memberMatchesSearch(
    searchTermLower: string,
    user: UserSummary | ExternalBot,
): boolean {
    if (searchTermLower === "") return true;
    if (user.kind === "external_bot") {
        return (
            user.name.toLowerCase().includes(searchTermLower) ||
            (user.definition.description !== undefined &&
                user.definition.description.toLocaleLowerCase().includes(searchTermLower))
        );
    }

    if (user.username === undefined) return true;
    return (
        user.username.toLowerCase().includes(searchTermLower) ||
        (user.displayName !== undefined && user.displayName.toLowerCase().includes(searchTermLower))
    );
}

/** Highest role first. */
export function compareMembers(a: FullMember, b: FullMember): number {
    return b.role - a.role;
}

/** The message to show when changing a member's role from `oldRole` to `newRole` fails. */
export function roleChangeFailureMessage(
    newRole: MemberRole,
    oldRole: MemberRole,
    formatter: MessageFormatter,
): ResourceKey {
    const promotion = compareRoles(newRole, oldRole) > 0;
    return i18nKey(promotion ? "promoteFailed" : "demoteFailed", {
        role: formatter(roleAsText(newRole)),
    });
}

/**
 * What the viewer may do to a member, as the chat's or community's permissions allow: `myRole` is
 * the viewer's role, `promote` and `demote` the client's canPromote / canDemote.
 */
export type MemberPermissions = {
    myRole: MemberRole;
    promote: (from: MemberRole, to: MemberRole) => boolean;
    demote: (from: MemberRole, to: MemberRole) => boolean;
    remove: boolean;
    block: boolean;
};

export type MemberActions = {
    canPromoteToOwner: boolean;
    canPromoteToAdmin: boolean;
    canDemoteToAdmin: boolean;
    canPromoteToModerator: boolean;
    canDemoteToModerator: boolean;
    canDemoteToMember: boolean;
    canRemoveMember: boolean;
    canBlockUser: boolean;
};

/**
 * The role changes, removal and blocking offered for a member: exactly what the backend allows.
 * Role changes are canChangeRoles' (no role above your own, no change to anyone above you); removing
 * and blocking need the permission and your rank to be at least theirs. On your own row you can
 * only step down (never promote yourself, make yourself owner, or remove or block yourself).
 */
export function memberActions(
    role: MemberRole,
    isMe: boolean,
    can: MemberPermissions,
): MemberActions {
    const outranked = !isSameOrSenior(can.myRole, role);
    return {
        canPromoteToOwner: !isMe && can.promote(role, ROLE_OWNER),
        canPromoteToAdmin: !isMe && can.promote(role, ROLE_ADMIN),
        canDemoteToAdmin: can.demote(role, ROLE_ADMIN),
        canPromoteToModerator: !isMe && can.promote(role, ROLE_MODERATOR),
        canDemoteToModerator: can.demote(role, ROLE_MODERATOR),
        canDemoteToMember: can.demote(role, ROLE_MEMBER),
        canRemoveMember: !isMe && !outranked && can.remove,
        canBlockUser: !isMe && !outranked && can.block,
    };
}

/** The roles a member can be given, from `memberActions`. */
export function memberRoleChoices(actions: MemberActions): MemberRole[] {
    const roles: MemberRole[] = [];
    if (actions.canPromoteToOwner) roles.push(ROLE_OWNER);
    if (actions.canPromoteToAdmin || actions.canDemoteToAdmin) roles.push(ROLE_ADMIN);
    if (actions.canPromoteToModerator || actions.canDemoteToModerator) roles.push(ROLE_MODERATOR);
    if (actions.canDemoteToMember) roles.push(ROLE_MEMBER);
    return roles;
}

// A group's or channel's members by role, and what the ⋯ on each offers (the native design's
// Members screen, plan 10): what `memberActions` allows, as the web's panel has it; with nothing
// allowed, the ⋯ says why.

/** A role section of the members list, highest first: Owners, Admins, Moderators, Members. */
export type MemberSectionId = "owners" | "admins" | "moderators" | "members";

export type MemberSection<M> = { id: MemberSectionId; role: MemberRole; members: M[] };

const SECTIONS: [MemberSectionId, MemberRole][] = [
    ["owners", ROLE_OWNER],
    ["admins", ROLE_ADMIN],
    ["moderators", ROLE_MODERATOR],
    ["members", ROLE_MEMBER],
];

/** What a members list row needs to be sorted into its section. */
export type SectionMember = { userId: string; role: MemberRole; name: string };

// One collator for every comparison: `localeCompare` with options makes one for each, which for a
// thousand members is most of the sort
const byName = new Intl.Collator(undefined, { sensitivity: "base" });

/**
 * The members in their role sections, highest role first, leaving out empty ones. In each, you
 * come first, then the others by name.
 */
export function memberSections<M extends SectionMember>(
    members: readonly M[],
    me: string,
): MemberSection<M>[] {
    return SECTIONS.flatMap(([id, role]) => {
        const held = members
            .filter((m) => sectionRole(m.role) === role)
            .sort((a, b) =>
                a.userId === me ? -1 : b.userId === me ? 1 : byName.compare(a.name, b.name),
            );
        return held.length === 0 ? [] : [{ id, role, members: held }];
    });
}

// a role the sections don't name (none) is a plain member's
function sectionRole(role: MemberRole): MemberRole {
    return SECTIONS.some(([, r]) => r === role) ? role : ROLE_MEMBER;
}

/** What a member's ⋯ offers you. */
export type MemberMenu =
    // no ⋯: someone above your role, you're a plain member, or your own row as its last owner
    | { kind: "none" }
    // a ⋯ that says, in a toast, that your role can't do anything to them here
    | { kind: "not_allowed" }
    // the roles you can give them, and whether you can remove or block them
    | { kind: "actions"; roles: MemberRole[]; remove: boolean; block: boolean };

/**
 * A members list row as the ⋯ sees it. `lastOwner`: it's your own row and you're the only owner,
 * whose role the backend won't change.
 */
export type MenuMember = { role: MemberRole; isMe: boolean; lastOwner?: boolean };

/**
 * Whether a member's row has a ⋯ for you with `myRole`: members at or below your rank do (the
 * backend lets you act on them), unless you're a plain member. Your own row has one to step down
 * with (`memberActions` offers it only the roles below yours), unless you're the last owner. It's
 * `memberMenu`'s "none" without the permissions, cheap enough for every row of a large group; the
 * menu itself is worked out when it's opened.
 */
export function memberHasMenu(myRole: MemberRole, member: MenuMember): boolean {
    return (
        !(member.isMe && member.lastOwner === true) &&
        compareRoles(myRole, ROLE_MEMBER) > 0 &&
        isSameOrSenior(myRole, member.role)
    );
}

/**
 * A member's ⋯, for you with `myRole`: where `memberHasMenu` allows one, the role choices, remove
 * and block as `actions` allows them.
 */
export function memberMenu(
    myRole: MemberRole,
    member: MenuMember,
    actions: MemberActions,
): MemberMenu {
    if (!memberHasMenu(myRole, member)) return { kind: "none" };
    const roles = memberRoleChoices(actions);
    const remove = actions.canRemoveMember;
    const block = actions.canBlockUser;
    if (roles.length === 0 && !remove && !block) return { kind: "not_allowed" };
    return { kind: "actions", roles, remove, block };
}

// The Members screen's tabs (the native design's plan 10): owners, admins and moderators see Members
// | Lapsed | Blocked where the group or community has access gates, Members | Blocked where it
// hasn't; a regular member sees no tabs, only the current members, as on the web's panel. The
// lapsed and the blocked are acted on only with "Remove / block members".

/** A tab of the Members screen. */
export type MemberTab = "members" | "lapsed" | "blocked";

/**
 * Whether members can lapse here: the group, channel or community has an access gate, or (a
 * channel) its community has one. A lone unique-person gate is none: it's suspended, never asked
 * for (`stripSuspendedGate`).
 */
export function hasAccessGates(own: AccessGateConfig, community?: AccessGateConfig): boolean {
    return [own, community].some(
        (config) => config !== undefined && stripSuspendedGate(config.gate).kind !== "no_gate",
    );
}

/**
 * The Members screen's tabs for someone with `role` (`gated`: `hasAccessGates`): none for a regular
 * member; for owners, admins and moderators Members and Blocked, with Lapsed between them where
 * there are gates.
 */
export function memberTabs(role: MemberRole, gated: boolean): MemberTab[] {
    if (compareRoles(role, ROLE_MODERATOR) < 0) return [];
    return gated ? ["members", "lapsed", "blocked"] : ["members", "blocked"];
}

/** What the ⋯ on a lapsed or blocked row offers: a toast that your role can't, or its action. */
export type ListedUserMenu =
    | { kind: "not_allowed" }
    | { kind: "action"; action: "remove" | "unblock" };

/**
 * The ⋯ on a lapsed member (Remove from the group) or a blocked user (Unblock), both under "Remove
 * / block members" (`canRemove` for the lapsed, `canUnblock` for the blocked); without it, the ⋯
 * says why.
 */
export function listedUserMenu(
    tab: Exclude<MemberTab, "members">,
    allowed: { canRemove: boolean; canUnblock: boolean },
): ListedUserMenu {
    if (tab === "lapsed") {
        return allowed.canRemove ? { kind: "action", action: "remove" } : { kind: "not_allowed" };
    }
    return allowed.canUnblock ? { kind: "action", action: "unblock" } : { kind: "not_allowed" };
}
