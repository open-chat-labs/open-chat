import { AuthProvider, type LinkedAuthenticationPrincipal } from "@client";
import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type { ReAuthSuccess } from "./reAuthentication.svelte";
import { unlinkSignInMethod } from "./unlinkSignInMethod";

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
});
