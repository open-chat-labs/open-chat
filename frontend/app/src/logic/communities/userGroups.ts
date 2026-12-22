// A community's user group being made or changed (the native User groups pages): the rules its name
// and members go by, as the old desktop and mobile editors had them (3 to 25 characters, no
// spaces, which become underscores, as its @mention is the name; at least one member; not another
// group's name), and the backend's (`validate_user_group_name`: its length in characters, and the
// names it keeps for itself).

export const USER_GROUP_NAME_MIN = 3;
export const USER_GROUP_NAME_MAX = 25;

/**
 * The names the backend keeps for itself, whatever their case (`RESERVED_GROUP_NAMES` in
 * `backend/libraries/utils/src/text_validation.rs`): mentions it already has a meaning for.
 */
export const RESERVED_USER_GROUP_NAMES: readonly string[] = [
    "channel",
    "group",
    "admins",
    "moderators",
    "owners",
    "here",
    "everyone",
    "all",
];

/** The name as it's saved and mentioned: trimmed, its spaces underscores. */
export function userGroupName(name: string): string {
    return name.trim().replace(/\s+/g, "_");
}

/** Why a user group can't be saved yet, or undefined if it can. */
export type UserGroupProblem =
    | "name_length"
    | "name_reserved"
    | "name_taken"
    | "no_members"
    | "groups_loading";

/**
 * What stops a save: the name (as it's saved, `userGroupName`) too short or long (in characters,
 * as the backend counts them, not UTF-16 units: an emoji is one), one the backend keeps for itself
 * (`RESERVED_USER_GROUP_NAMES`, case aside), another of the community's groups' (`taken`, theirs,
 * case aside), or no one in it. While the community's groups aren't in yet (`taken` undefined),
 * whether the name is taken can't be told, so nothing is saved until they are.
 */
export function userGroupProblem(
    name: string,
    members: number,
    taken: readonly string[] | undefined,
): UserGroupProblem | undefined {
    const saved = userGroupName(name);
    const length = [...saved].length;
    if (length < USER_GROUP_NAME_MIN || length > USER_GROUP_NAME_MAX) {
        return "name_length";
    }
    const lower = saved.toLowerCase();
    if (RESERVED_USER_GROUP_NAMES.includes(lower)) return "name_reserved";
    if (taken === undefined) return "groups_loading";
    if (taken.some((n) => n.toLowerCase() === lower)) return "name_taken";
    if (members === 0) return "no_members";
    return undefined;
}

/** Whether the group differs from what it was: its name (as saved) or who's in it. */
export function userGroupChanged(
    original: { name: string; members: ReadonlySet<string> } | undefined,
    name: string,
    members: ReadonlySet<string>,
): boolean {
    if (original === undefined) return userGroupName(name) !== "" || members.size > 0;
    if (userGroupName(name) !== original.name) return true;
    if (members.size !== original.members.size) return true;
    return [...members].some((m) => !original.members.has(m));
}

/**
 * The note under a user group's name, as a key and its values, and whether it warns: the length
 * rule once something's typed (outlining the field), a name the backend keeps or another group's
 * (outlining the field and in the warning colour itself), how it will be mentioned once it has a
 * name ("Mentioned as @x"), or the hint while it has none.
 */
export type UserGroupNameNote = {
    key: string;
    values?: Record<string, string | number>;
    warn: "none" | "field" | "both";
};

export function userGroupNameNote(
    name: string,
    problem: UserGroupProblem | undefined,
): UserGroupNameNote {
    if (problem === "name_length" && name.trim() !== "") {
        return {
            key: "native.groupSettings.nameRules",
            values: { min: USER_GROUP_NAME_MIN, max: USER_GROUP_NAME_MAX },
            warn: "field",
        };
    }
    if (problem === "name_reserved") {
        return {
            key: "native.communitySettings.userGroups.nameReserved",
            values: { mention: `@${userGroupName(name)}` },
            warn: "both",
        };
    }
    if (problem === "name_taken") {
        return { key: "native.communitySettings.userGroups.nameTaken", warn: "both" };
    }
    const saved = userGroupName(name);
    return saved !== ""
        ? {
              key: "native.communitySettings.userGroups.mention",
              values: { mention: `@${saved}` },
              warn: "none",
          }
        : { key: "native.communitySettings.userGroups.nameHint", warn: "none" };
}
