import { describe, expect, test } from "vitest";
import { ownAccountAccess } from "./ownAccountAccess";

describe("what a user may do to their own account", () => {
    // #11229 invariants 1 and 2
    test("a suspended user who is signed in can delete their account and link a sign-in method, but not edit the profile", () => {
        expect(ownAccountAccess(false, true)).toEqual({ editProfile: false, manageAccount: true });
    });

    // #11229 invariant 3
    test("an anonymous visitor is offered neither delete account nor link a method", () => {
        expect(ownAccountAccess(true, false).manageAccount).toBe(false);
        expect(ownAccountAccess(true, false).editProfile).toBe(false);
    });
});
