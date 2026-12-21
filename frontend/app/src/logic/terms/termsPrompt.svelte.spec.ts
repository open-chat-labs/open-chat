import { ANON_USER_ID, CURRENT_TERMS_VERSION } from "@client";
import { TermsAcceptance, termsToAccept, type TermsUser } from "./termsPrompt.svelte";

function user(accepted: number | undefined, current: number | undefined): TermsUser {
    return { userId: "user", acceptedTermsVersion: accepted, currentTermsVersion: current };
}

function client(recorded: boolean) {
    return { acceptTerms: vi.fn(async () => recorded) };
}

describe("asking again when the terms change", () => {
    // #11196 invariant 1
    test("asks a signed-in user who is behind, and nobody who is up to date", () => {
        expect(termsToAccept(user(1, 2), false)).toBe(2);
        expect(termsToAccept(user(2, 2), false)).toBeUndefined();
        // before the canister has reported its version, the frontend's own is the bar
        expect(termsToAccept(user(undefined, undefined), false)).toBe(CURRENT_TERMS_VERSION);
    });

    // #11196 invariant 1: only a recorded acceptance is a way past
    test("says so when the acceptance isn't recorded, and can be tried again", async () => {
        const c = client(false);
        const acceptance = new TermsAcceptance(c);
        await acceptance.accept(2);
        expect(acceptance.failed).toBe(true);
        expect(acceptance.busy).toBe(false);
        c.acceptTerms.mockResolvedValue(true);
        await acceptance.accept(2);
        expect(acceptance.failed).toBe(false);
    });

    // #11196 invariant 2
    test("accepts the version the canister reports, not the frontend's constant", async () => {
        const ahead = CURRENT_TERMS_VERSION + 3;
        const version = termsToAccept(user(CURRENT_TERMS_VERSION, ahead), false);
        expect(version).toBe(ahead);
        const c = client(true);
        await new TermsAcceptance(c).accept(ahead);
        expect(c.acceptTerms).toHaveBeenCalledWith(ahead);
        // nor the larger of the two: nobody on the canister's version is asked for the frontend's
        const behind = CURRENT_TERMS_VERSION - 1;
        expect(termsToAccept(user(behind, behind), false)).toBeUndefined();
    });

    // #11196 invariant 4
    test("doesn't ask a signed-out user, nor a suspended one", () => {
        expect(termsToAccept({ ...user(0, 2), userId: ANON_USER_ID }, false)).toBeUndefined();
        expect(termsToAccept(user(0, 2), true)).toBeUndefined();
    });
});
