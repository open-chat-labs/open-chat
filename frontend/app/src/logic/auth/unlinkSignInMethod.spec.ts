import { AuthProvider, type LinkedAuthenticationPrincipal } from "@client";
import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type { ReAuthSuccess } from "./reAuthentication.svelte";
import {
    unlinkOnceSignedInAgain,
    unlinkSignInMethod,
    type AskToSignInAgain,
} from "./unlinkSignInMethod";

function method(principal: string, isCurrentIdentity: boolean): LinkedAuthenticationPrincipal {
    return {
        principal,
        originatingCanister: "zzzxd-webau-thnke-yr7oc-cai",
        isIIPrincipal: false,
        isCurrentIdentity,
        webAuthnKey: undefined,
        lastUsed: undefined,
        provider: AuthProvider.PASSKEY,
    };
}

async function signedInAgain(): Promise<ReAuthSuccess> {
    const key = await ECDSAKeyIdentity.generate();
    const delegation = await DelegationChain.create(key, key.getPublicKey());
    return {
        kind: "success",
        provider: AuthProvider.PASSKEY,
        key,
        delegation,
        signInProofJwt: undefined,
    };
}

function clientWith(linked: LinkedAuthenticationPrincipal[]) {
    return {
        getAuthenticationPrincipals: vi.fn(async () => linked),
        removeIdentityLink: vi.fn(async () => "success" as const),
    };
}

describe("unlinking a sign-in method", () => {
    test("invariant 2 (#10834) never removes this session's sign-in method or the account's last", async () => {
        const again = await signedInAgain();

        const two = clientWith([method("mine", true), method("other", false)]);
        expect(await unlinkSignInMethod(two, again, "mine")).toBeDefined();
        // the last one, even where this session's isn't known
        const one = clientWith([method("only", false)]);
        expect(await unlinkSignInMethod(one, again, "only")).toBeDefined();
        expect(two.removeIdentityLink).not.toHaveBeenCalled();
        expect(one.removeIdentityLink).not.toHaveBeenCalled();

        expect(await unlinkSignInMethod(two, again, "other")).toBeUndefined();
        expect(two.removeIdentityLink).toHaveBeenCalledWith("other");
    });

    test("invariant 2 (#10834) takes a sign-in again first (a type check)", async () => {
        const client = clientWith([method("mine", true), method("other", false)]);
        // @ts-expect-error unlinking needs what signing in again gave
        await unlinkSignInMethod(client, "other");
    });

    test("#11228 invariant 1: nothing is unlinked until the user, asked to, has signed in again", async () => {
        const client = clientWith([method("mine", true), method("other", false)]);
        const again = await signedInAgain();
        // the host's dialog, open until the user signs in
        let signIn = (): void => {};
        const unlinking = unlinkOnceSignedInAgain(
            client,
            "other",
            (signedIn) =>
                new Promise((resolve) => {
                    signIn = () => resolve(signedIn(again).then(() => undefined));
                }),
        );
        // asked, and left unanswered for a turn of the event loop
        await new Promise((resolve) => setTimeout(resolve));
        expect(client.removeIdentityLink).not.toHaveBeenCalled();

        signIn();
        expect(await unlinking).toEqual({ kind: "unlinked" });
        expect(client.removeIdentityLink).toHaveBeenCalledWith("other");
    });

    test("#11228 invariant 2: giving up signing in again leaves the method linked", async () => {
        const client = clientWith([method("mine", true), method("other", false)]);
        const outcome = await unlinkOnceSignedInAgain(client, "other", async () => {
            throw new Error("Signing in again given up");
        });
        expect(outcome).toEqual({ kind: "given_up" });
        expect(client.removeIdentityLink).not.toHaveBeenCalled();
    });

    test("#11228 invariant 2: a dialog closed once they've signed in again reports how the unlink ended", async () => {
        const again = await signedInAgain();
        // the host's dialog, closed with the unlink it started still under way
        const closedOnceSignedIn: AskToSignInAgain = async (signedIn) => {
            void signedIn(again);
            throw new Error("Dialog closed");
        };

        const two = clientWith([method("mine", true), method("other", false)]);
        expect(await unlinkOnceSignedInAgain(two, "other", closedOnceSignedIn)).toEqual({
            kind: "unlinked",
        });
        expect(two.removeIdentityLink).toHaveBeenCalledWith("other");

        // refused, as the account's last is: it's still linked, and nobody is told it's gone
        const one = clientWith([method("mine", true)]);
        expect(await unlinkOnceSignedInAgain(one, "mine", closedOnceSignedIn)).toMatchObject({
            kind: "failed",
        });
        expect(one.removeIdentityLink).not.toHaveBeenCalled();
    });
});
