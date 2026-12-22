import { describe, expect, test } from "vitest";
import {
    USER_GROUP_NAME_MAX,
    USER_GROUP_NAME_MIN,
    userGroupChanged,
    userGroupName,
    userGroupNameNote,
    userGroupProblem,
} from "./userGroups";

describe("a user group's name", () => {
    test("is trimmed, with its spaces underscores", () => {
        expect(userGroupName("  front end  team ")).toBe("front_end_team");
    });
});

describe("what stops a user group being saved", () => {
    test("a name of 3 to 25 characters as it's saved", () => {
        expect(userGroupProblem("ab", 1, [])).toBe("name_length");
        expect(userGroupProblem("  ab  ", 1, [])).toBe("name_length");
        expect(userGroupProblem("abc", 1, [])).toBeUndefined();
        expect(userGroupProblem("a".repeat(26), 1, [])).toBe("name_length");
    });

    test("another group's name, case aside", () => {
        expect(userGroupProblem("Mods", 1, ["mods"])).toBe("name_taken");
        expect(userGroupProblem("dev team", 1, ["dev_team"])).toBe("name_taken");
    });

    test("at least one member", () => {
        expect(userGroupProblem("mods", 0, [])).toBe("no_members");
    });

    // as the backend counts them (chars().count()): an emoji is one character, not two UTF-16 units
    test("its length in characters", () => {
        expect(userGroupProblem("🦀🦀", 1, [])).toBe("name_length");
        expect(userGroupProblem("🦀🦀🦀", 1, [])).toBeUndefined();
        expect(userGroupProblem("🦀".repeat(25), 1, [])).toBeUndefined();
        expect(userGroupProblem("🦀".repeat(26), 1, [])).toBe("name_length");
    });

    // Invariant: a name the backend refuses (validate_user_group_name) is never offered to save
    test("a name the backend keeps for itself, case aside", () => {
        for (const name of [
            "channel",
            "group",
            "admins",
            "moderators",
            "owners",
            "here",
            "everyone",
            "all",
        ]) {
            expect(userGroupProblem(name, 1, [])).toBe("name_reserved");
        }
        expect(userGroupProblem("Moderators", 1, [])).toBe("name_reserved");
        expect(userGroupProblem(" ALL ", 1, [])).toBe("name_reserved");
        expect(userGroupProblem("mods", 1, [])).toBeUndefined();
    });

    test("not while the community's groups aren't in, as whether it's taken can't be told", () => {
        expect(userGroupProblem("mods", 1, undefined)).toBe("groups_loading");
        expect(userGroupProblem("ab", 1, undefined)).toBe("name_length");
    });
});

describe("whether a user group has changed", () => {
    const original = { name: "mods", members: new Set(["a", "b"]) };

    test("a new one, once anything's entered", () => {
        expect(userGroupChanged(undefined, "", new Set<string>())).toBe(false);
        expect(userGroupChanged(undefined, " ", new Set<string>())).toBe(false);
        expect(userGroupChanged(undefined, "", new Set(["a"]))).toBe(true);
    });

    test("its name as saved, or who's in it", () => {
        expect(userGroupChanged(original, "mods ", new Set(["b", "a"]))).toBe(false);
        expect(userGroupChanged(original, "admins", new Set(["a", "b"]))).toBe(true);
        expect(userGroupChanged(original, "mods", new Set(["a", "c"]))).toBe(true);
        expect(userGroupChanged(original, "mods", new Set(["a"]))).toBe(true);
    });
});

describe("the note under a user group's name", () => {
    test("the hint while it has no name", () => {
        expect(userGroupNameNote("  ", userGroupProblem("  ", 1, []))).toEqual({
            key: "native.communitySettings.userGroups.nameHint",
            warn: "none",
        });
    });

    test("the length rule once something too short or long is typed, outlining the field", () => {
        expect(userGroupNameNote("ab", userGroupProblem("ab", 1, []))).toEqual({
            key: "native.groupSettings.nameRules",
            values: { min: USER_GROUP_NAME_MIN, max: USER_GROUP_NAME_MAX },
            warn: "field",
        });
    });

    test("a name the backend keeps, warning in the note as well", () => {
        expect(userGroupNameNote("Admins", userGroupProblem("Admins", 1, []))).toEqual({
            key: "native.communitySettings.userGroups.nameReserved",
            values: { mention: "@Admins" },
            warn: "both",
        });
    });

    test("how it's mentioned while the groups load", () => {
        expect(userGroupNameNote("mods", userGroupProblem("mods", 1, undefined))).toEqual({
            key: "native.communitySettings.userGroups.mention",
            values: { mention: "@mods" },
            warn: "none",
        });
    });

    test("another group's name, warning in the note as well", () => {
        expect(userGroupNameNote("Mods", userGroupProblem("Mods", 1, ["mods"]))).toEqual({
            key: "native.communitySettings.userGroups.nameTaken",
            warn: "both",
        });
    });

    test("how it's mentioned, as it's saved, once it has a name", () => {
        expect(userGroupNameNote(" dev team", userGroupProblem(" dev team", 0, []))).toEqual({
            key: "native.communitySettings.userGroups.mention",
            values: { mention: "@dev_team" },
            warn: "none",
        });
    });
});
