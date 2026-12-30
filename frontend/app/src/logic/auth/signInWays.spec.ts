import { AuthProvider } from "@client";
import { signInWays, type SignInWaysInputs } from "./signInWays";

const browser: SignInWaysInputs = {
    native: false,
    webAuthn: true,
    restrictTo: [],
    last: AuthProvider.PASSKEY,
};

// #11015
describe("the ways to sign in the signed-out start offers", () => {
    test("in a phone's browser are the website's", () => {
        const ways = signInWays(browser);
        expect(ways).toMatchObject({ passkey: true, recoveryPhrase: true, first: undefined });
        expect([...ways.others].sort()).toEqual(["email", "eth", "ii", "nfid", "sol"]);
    });

    test("in the apps are none of the website's, whatever a link names or was used last", () => {
        for (const inputs of [
            {},
            { restrictTo: ["II", "ETH"] },
            { last: AuthProvider.ETH },
            { webAuthn: false },
        ]) {
            expect(signInWays({ ...browser, ...inputs, native: true })).toEqual({
                passkey: true,
                recoveryPhrase: true,
                first: undefined,
                others: [],
            });
        }
    });

    test("are only those a link's ?auth= names", () => {
        const wallets = signInWays({ ...browser, restrictTo: ["II", "ETH"] });
        expect(wallets).toMatchObject({ passkey: false, recoveryPhrase: false, first: undefined });
        expect([...wallets.others].sort()).toEqual(["eth", "ii"]);
        expect(signInWays({ ...browser, restrictTo: ["PASSKEY"] })).toMatchObject({
            passkey: true,
            others: [],
        });
        // the last way used isn't let back in
        expect(
            signInWays({ ...browser, restrictTo: ["PASSKEY"], last: AuthProvider.ETH }).first,
        ).toBeUndefined();
    });

    test("have the one last used first, and once", () => {
        const ways = signInWays({ ...browser, last: AuthProvider.SOL });
        expect(ways.first).toBe("sol");
        expect(ways.others).not.toContain("sol");
    });

    test("leave a passkey out where the browser has none, not the recovery phrase", () => {
        expect(signInWays({ ...browser, webAuthn: false })).toMatchObject({
            passkey: false,
            recoveryPhrase: true,
        });
    });
});
