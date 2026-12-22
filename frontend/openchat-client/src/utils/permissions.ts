import {
    type MemberRole,
    type PermissionRole,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_NONE,
    ROLE_OWNER,
} from "@shared";

export function hasOwnerRights(role: MemberRole): boolean {
    return role === ROLE_OWNER;
}

export function isPermitted(role: MemberRole, permissionRole: PermissionRole): boolean {
    if (role === ROLE_NONE || permissionRole === ROLE_NONE) return false;
    return role >= permissionRole;
}

/**
 * Whether `role` is at least `other`'s rank: the backend's is_same_or_senior. You change the role of,
 * remove or block only members you're at least the rank of, and give no role above your own.
 */
export function isSameOrSenior(role: MemberRole, other: MemberRole): boolean {
    return role !== ROLE_NONE && role >= other;
}

export function roleAsText(role: MemberRole): string {
    switch (role) {
        case ROLE_OWNER:
            return "owner";

        case ROLE_ADMIN:
            return "admin";

        case ROLE_MODERATOR:
            return "moderator";

        case ROLE_MEMBER:
            return "member";

        default:
            return "none";
    }
}
