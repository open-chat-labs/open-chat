import { AuthProvider, type OpenChat, type ReAuthMethod } from "@client";
import { ReAuthentication, type ReAuthSuccess } from "./reAuthentication.svelte";

describe("the ways to sign in again", () => {
    test("are all of them until the linked ones are known, then only those", async () => {
        const client: Pick<OpenChat, "reAuthProviders"> = {
            reAuthProviders: async () => new Set([AuthProvider.EMAIL]),
        };
        const reAuth = new ReAuthentication(client as OpenChat);
        expect(reAuth.providers).toEqual(new Set());
        await reAuth.loadProviders();
        expect(reAuth.providers).toEqual(new Set([AuthProvider.EMAIL]));
    });
});

describe("signing in again with an emailed link", () => {
    test("can be given up, going back to the ways to sign in", async () => {
        let aborted = false;
        const client: Pick<OpenChat, "requestEmailReAuthentication"> = {
            requestEmailReAuthentication: (_email, signal) =>
                new Promise((resolve) =>
                    signal?.addEventListener("abort", () => {
                        aborted = true;
                        resolve({ kind: "cancelled" });
                    }),
                ),
        };
        const reAuth = new ReAuthentication(client as OpenChat);
        const signingIn = reAuth.login(AuthProvider.EMAIL, "me@example.com");
        expect(reAuth.step).toBe("signing_in_with_email");
        expect(reAuth.lastEmail()).toBe("me@example.com");
        reAuth.cancelEmail();
        expect(await signingIn).toBeUndefined();
        expect(aborted).toBe(true);
        expect(reAuth.step).toBe("choose_provider");
    });
});

// #11015: an account whose only method is a wallet can sign in again in a phone's browser
describe("signing in again with a wallet", () => {
    const method: ReAuthMethod = {
        kind: "wallet",
        token: "eth",
        address: "0xabc",
        signature: "0xsig",
    };
    const success = { kind: "success" } as ReAuthSuccess;
    const reAuthenticate = vi.fn<OpenChat["reAuthenticate"]>(async () => success);
    const picking = async () => {
        const reAuth = new ReAuthentication({ reAuthenticate } as unknown as OpenChat);
        await reAuth.login(AuthProvider.ETH, "");
        expect(reAuth.step).toBe("choose_eth_wallet");
        return reAuth;
    };
    beforeEach(() => reAuthenticate.mockClear());

    test("gives the client what the wallet signed", async () => {
        const reAuth = await picking();
        expect(await reAuth.withWallet(async () => method)).toBe(success);
        expect(reAuthenticate.mock.calls[0][0]).toEqual(method);
    });

    test("a wallet that won't sign says so, with the wallets still there to pick from", async () => {
        const reAuth = await picking();
        const signedIn = await reAuth.withWallet(() => Promise.reject(new Error("rejected")));
        expect(signedIn).toBeUndefined();
        expect(reAuth.error).toBeDefined();
        expect(reAuth.step).toBe("choose_eth_wallet");
        expect(reAuthenticate).not.toHaveBeenCalled();
    });

    test("a wallet given up on proves nothing, even if it signs later", async () => {
        const reAuth = await picking();
        let sign: (method: ReAuthMethod) => void = () => {};
        const signing = reAuth.withWallet(() => new Promise((resolve) => (sign = resolve)));
        reAuth.cancelWallet();
        sign(method);
        expect(await signing).toBeUndefined();
        expect(reAuth.step).toBe("choose_provider");
        expect(reAuth.error).toBeUndefined();
    });
});
