import { identityStateStore, type OpenChat, type SignInMethod, type SignInOutcome } from "@client";
import { OtherWays } from "./otherWays.svelte";

vi.mock("./ethWallet", () => ({
    ethWallets: () => [{ id: "io.rabby", name: "Rabby Wallet" }],
    signWithEthereum: async () => ({ address: "0xabc", signature: "0xsig" }),
}));

type Attempt = {
    method: SignInMethod;
    signal?: AbortSignal;
    settle: (outcome: SignInOutcome) => void;
};
let attempts: Attempt[];
let links: Omit<Attempt, "method">[];
let sendsLinks: boolean;
let outcomes: string[];
let ways: OtherWays;
const logout = vi.fn();

// answers when the test says so, or as given up when its signal is
function answered(signal: AbortSignal | undefined) {
    let settle: Attempt["settle"] = () => {};
    const outcome = new Promise<SignInOutcome>((resolve) => {
        settle = resolve;
        signal?.addEventListener("abort", () => resolve({ kind: "cancelled" }), { once: true });
    });
    return { signal, settle, outcome };
}

const flush = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
    attempts = [];
    links = [];
    outcomes = [];
    sendsLinks = true;
    logout.mockClear();
    localStorage.clear();
    identityStateStore.set({ kind: "anon" });
    const client = {
        gaTrack: () => {},
        isNativeApp: () => false,
        logout,
        updateIdentityState: (state: Parameters<typeof identityStateStore.set>[0]) =>
            identityStateStore.set(state),
        signIn(method: SignInMethod, signal?: AbortSignal) {
            const { outcome, ...attempt } = answered(signal);
            attempts.push({ method, ...attempt });
            return outcome;
        },
        async requestEmailSignIn(_address: string, signal?: AbortSignal) {
            if (!sendsLinks) {
                return { kind: "failed", reason: { key: "loginDialog.failedToSendEmail" } };
            }
            const { outcome, ...link } = answered(signal);
            links.push(link);
            return { kind: "sent", code: `code${links.length}`, signedIn: outcome };
        },
    };
    ways = new OtherWays(
        client as unknown as OpenChat,
        (key) => key,
        (outcome) => outcomes.push(outcome),
    );
});

// #11015
describe("signing in another way in a phone's browser", () => {
    test("Internet Identity's window is asked for within the tap, before any timer or load", async () => {
        void ways.pick("ii");
        // microtasks only: a browser still counts these as the tap
        for (let i = 0; i < 5; i++) await Promise.resolve();
        expect(attempts.map((a) => a.method)).toEqual([{ kind: "auth_client", provider: "ii" }]);
        expect(ways.waiting).toBe("ii");
    });

    test("an account signs in, and an identity without one goes on to sign-up", async () => {
        void ways.pick("ii");
        await flush();
        attempts[0].settle({ kind: "logged_in" });
        await flush();
        void ways.pick("nfid");
        await flush();
        attempts[1].settle({ kind: "needs_account" });
        await flush();
        expect(outcomes).toEqual(["logged_in", "registering"]);
        expect(ways.waiting).toBeUndefined();
    });

    test("a wallet's chain asks which wallet, and that one's signature signs in", async () => {
        await ways.pick("eth");
        expect(ways.step).toMatchObject({ kind: "wallets", chain: "eth" });
        expect(attempts).toHaveLength(0);
        void ways.pickWallet("io.rabby");
        await flush();
        expect(attempts[0].method).toMatchObject({
            kind: "wallet",
            token: "eth",
            address: "0xabc",
        });
        attempts[0].settle({ kind: "logged_in" });
        await flush();
        expect(outcomes).toEqual(["logged_in"]);
    });

    test("one that fails says why, and another can be picked", async () => {
        void ways.pick("ii");
        await flush();
        attempts[0].settle({
            kind: "failed",
            reason: { kind: "resource_key", key: "no good" } as never,
        });
        await flush();
        expect(ways.failure).toBe("no good");
        void ways.pick("nfid");
        await flush();
        expect(attempts).toHaveLength(2);
        expect(ways.failure).toBeUndefined();
    });

    test("leaving gives up the one waited on, and what it comes to counts for nothing", async () => {
        void ways.pick("ii");
        await flush();
        ways.leave();
        expect(attempts[0].signal?.aborted).toBe(true);
        expect(ways.waiting).toBeUndefined();
        await flush();
        expect(outcomes).toEqual([]);
        expect(ways.failure).toBeUndefined();
    });

    test("leaving while a chain's wallets load stays left", async () => {
        const picked = ways.pick("eth");
        ways.leave();
        await picked;
        expect(ways.step).toEqual({ kind: "choose" });
        expect(ways.waiting).toBeUndefined();
    });

    test("leaving signs out an identity without an account that a given-up sign-in left", async () => {
        void ways.pick("ii");
        await flush();
        identityStateStore.set({ kind: "registering" });
        ways.leave();
        await flush();
        expect(logout).toHaveBeenCalled();
    });

    test("leaving for the sign-up form keeps the identity that needs the account", async () => {
        void ways.pick("ii");
        await flush();
        identityStateStore.set({ kind: "registering" });
        attempts[0].settle({ kind: "needs_account" });
        await flush();
        // the start moves on to Pick a username, which leaves these screens
        ways.leave();
        await flush();
        expect(outcomes).toEqual(["registering"]);
        expect(logout).not.toHaveBeenCalled();
    });

    test("an emailed link shows its code and signs in once it's followed", async () => {
        void ways.pick("email");
        ways.address = " me@example.com ";
        await ways.sendLink();
        expect(ways.step).toEqual({
            kind: "email_sent",
            address: "me@example.com",
            code: "code1",
        });
        links[0].settle({ kind: "needs_account" });
        await flush();
        expect(outcomes).toEqual(["registering"]);
    });

    test("another link that can't be sent leaves the first one working", async () => {
        void ways.pick("email");
        ways.address = "me@example.com";
        await ways.sendLink();
        sendsLinks = false;
        await ways.sendLink();
        expect(ways.failure).toBe("loginDialog.failedToSendEmail");
        expect(ways.step).toMatchObject({ kind: "email_sent", code: "code1" });
        expect(links[0].signal?.aborted).toBe(false);
        links[0].settle({ kind: "logged_in" });
        await flush();
        expect(outcomes).toEqual(["logged_in"]);
    });

    test("leaving stops waiting for an emailed link", async () => {
        void ways.pick("email");
        ways.address = "me@example.com";
        await ways.sendLink();
        ways.leave();
        await flush();
        expect(links[0].signal?.aborted).toBe(true);
        expect(outcomes).toEqual([]);
    });
});
