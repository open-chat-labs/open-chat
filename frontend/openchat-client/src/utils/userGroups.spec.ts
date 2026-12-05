import { describe, expect, test } from "vitest";
import { userGroupName } from "./userGroups";

// Invariant: a user group name the backend would refuse is refused before saving, and the name
// shown is the name saved (validate_user_group_name: 3 to 25 characters, no whitespace, not reserved)
describe("userGroupName", () => {
    test("spaces are saved as underscores, and that is the name shown", () => {
        expect(userGroupName("  Core devs  ")).toEqual({ name: "Core_devs", problem: undefined });
    });

    test("a name shorter than 3 or longer than 25 characters is refused", () => {
        expect(userGroupName("ab").problem).toBeDefined();
        expect(userGroupName("a".repeat(26)).problem).toBeDefined();
        expect(userGroupName("a".repeat(25)).problem).toBeUndefined();
        expect(userGroupName("😀😀").problem).toBeDefined();
    });

    test("a reserved name is refused whatever its case", () => {
        expect(userGroupName("Everyone").problem).toBeDefined();
    });
});
