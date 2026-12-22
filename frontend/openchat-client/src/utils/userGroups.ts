import {
    ErrorCode,
    i18nKey,
    type CreateUserGroupResponse,
    type ResourceKey,
    type UpdateUserGroupResponse,
} from "@shared";

export type UserGroupSaveOutcome = { kind: "success" } | { kind: "failed"; message: ResourceKey };

// The backend's rules for a user group's name (validate_user_group_name)
export const MIN_USER_GROUP_NAME_LENGTH = 3;
export const MAX_USER_GROUP_NAME_LENGTH = 25;
const RESERVED_USER_GROUP_NAMES = [
    "channel",
    "group",
    "admins",
    "moderators",
    "owners",
    "here",
    "everyone",
    "all",
];

/**
 * A user group's name as typed, as it is saved: trimmed, its spaces as underscores (its @mention
 * is the name). `problem` is why the backend would refuse it, if it would.
 */
export function userGroupName(typed: string): { name: string; problem: ResourceKey | undefined } {
    const name = typed.trim().replace(/\s+/g, "_");
    // the backend counts characters, not UTF-16 units
    const length = [...name].length;
    if (length < MIN_USER_GROUP_NAME_LENGTH || length > MAX_USER_GROUP_NAME_LENGTH) {
        return {
            name,
            problem: i18nKey("communities.errors.userGroupNameLength", {
                min: MIN_USER_GROUP_NAME_LENGTH,
                max: MAX_USER_GROUP_NAME_LENGTH,
            }),
        };
    }
    if (RESERVED_USER_GROUP_NAMES.includes(name.toLowerCase())) {
        return { name, problem: i18nKey("communities.errors.userGroupNameReserved", { name }) };
    }
    return { name, problem: undefined };
}

/**
 * The members to add and remove for a user group edit: the picked ids against the group's members.
 * Builds new sets, so the group's own set (the store's) is never changed.
 */
export function userGroupMemberChanges(
    members: ReadonlySet<string>,
    memberIds: readonly string[],
): { toAdd: Set<string>; toRemove: Set<string> } {
    const picked = new Set(memberIds);
    return {
        toAdd: new Set([...picked].filter((id) => !members.has(id))),
        toRemove: new Set([...members].filter((id) => !picked.has(id))),
    };
}

/** A user group create's or update's response as an outcome: name taken and the member limit get their own messages. */
export function userGroupSaveOutcome(
    resp: CreateUserGroupResponse | UpdateUserGroupResponse,
    creating: boolean,
): UserGroupSaveOutcome {
    switch (resp.kind) {
        case "success":
            return { kind: "success" };
        case "error":
            if (resp.code === ErrorCode.NameTaken) {
                return {
                    kind: "failed",
                    message: i18nKey("communities.errors.userGroupNameTaken"),
                };
            }
            if (resp.code === ErrorCode.TooManyUsers) {
                // The canister sends the limit as the error's message
                return {
                    kind: "failed",
                    message: i18nKey("communities.errors.userGroupTooManyMembers", {
                        max: resp.message,
                    }),
                };
            }
            break;
        case "failure":
        case "offline":
            break;
        default:
            return resp satisfies never;
    }
    return {
        kind: "failed",
        message: i18nKey(
            creating
                ? "communities.errors.createGroupFailed"
                : "communities.errors.updateGroupFailed",
        ),
    };
}
