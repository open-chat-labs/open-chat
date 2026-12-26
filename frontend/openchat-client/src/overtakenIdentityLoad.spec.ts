import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The auth client's window, which signs straight in
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: {
        create: async () => ({ login: ({ onSuccess }: { onSuccess: () => void }) => onSuccess() }),
    },
}));

import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { IdentityStorage, Stream, type IdentityKeyAndChain } from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore, identityLoadFailedStore, identityStateStore } from "./state";
import { WorkerAgent } from "./workerAgent";

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
        webAuthnOrigin: "oc.app",
    } as unknown as OpenChatConfig;
}

async function session(): Promise<IdentityKeyAndChain> {
    const key = await ECDSAKeyIdentity.generate();
    const root = await ECDSAKeyIdentity.generate();
    const expiry = new Date(Date.now() + 60_000);
    return { key, delegation: await DelegationChain.create(root, key.getPublicKey(), expiry) };
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
    return { promise, resolve, reject };
}

const settle = () => new Promise((r) => setTimeout(r, 20));

const success = (ocIdentityPrincipal: string) => ({
    kind: "success",
    ocIdentityPrincipal,
    ocIdentityExpiry: Date.now() + 86_400_000,
});

// Alice's stored session is still loading when Bob signs in
describe("an identity load overtaken by a sign-in", () => {
    let alice: IdentityKeyAndChain;
    let bob: IdentityKeyAndChain;
    let logout: ReturnType<typeof vi.fn<() => Promise<void>>>;
    let setAuthIdentity: Record<"alice" | "bob", () => Promise<unknown>>;
    let sent: string[];
    let getCurrentUser: () => Promise<unknown>;

    beforeEach(async () => {
        vi.stubGlobal(
            "Worker",
            class {
                postMessage() {}
                addEventListener() {}
            },
        );
        // start-up stops in a browser with no IndexedDB (#11148); the storage itself is faked
        vi.stubGlobal("indexedDB", {});
        [alice, bob] = [await session(), await session()];
        sent = [];
        getCurrentUser = async () => ({ kind: "unknown_user" });
        setAuthIdentity = {
            alice: async () => success("oc-alice"),
            bob: async () => success("oc-bob"),
        };
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: {
            kind: string;
            identity?: { key: CryptoKeyPair };
        }) => {
            if (req.kind === "setAuthIdentity") {
                const user = req.identity?.key === alice.key.getKeyPair() ? "alice" : "bob";
                sent.push(`setAuthIdentity ${user}`);
                return setAuthIdentity[user]();
            }
            if (req.kind === "createOpenChatIdentity") {
                sent.push(req.kind);
                return Promise.resolve("already_registered");
            }
            return new Promise(() => {});
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: { kind: string }) =>
            req.kind === "getCurrentUser"
                ? Stream.fromAsync(async (resolve) =>
                      resolve((await getCurrentUser()) as never, true),
                  )
                : new Stream(() => {})) as never);
        logout = vi.fn<() => Promise<void>>(async () => {});
        vi.spyOn(OpenChat.prototype, "logout").mockImplementation(logout);
        vi.spyOn(OpenChat.prototype, "logError").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        identityStateStore.set({ kind: "anon" });
        identityLoadFailedStore.set(false);
    });

    function startAs(stored: Promise<IdentityKeyAndChain>): OpenChat {
        vi.spyOn(IdentityStorage.prototype, "getKeyAndChain")
            .mockReturnValueOnce(stored)
            .mockResolvedValue(bob);
        return new OpenChat(config());
    }

    const signInAsBob = (client: OpenChat) =>
        client.signIn({ kind: "auth_client", provider: "ii" });

    test("makes no OpenChat identity, and doesn't sign the new user out", async () => {
        const slow = deferred<unknown>();
        setAuthIdentity.alice = () => slow.promise;
        const client = startAs(Promise.resolve(alice));
        await settle();
        await signInAsBob(client);

        slow.resolve({ kind: "oc_identity_not_found" });
        await settle();

        expect(sent).toEqual(["setAuthIdentity alice", "setAuthIdentity bob"]);
        expect(logout).not.toHaveBeenCalled();
        expect(client.OcIdentityPrincipal).toBe("oc-bob");
    });

    test("doesn't replace the new user's OpenChat identity with its own", async () => {
        const slow = deferred<unknown>();
        setAuthIdentity.alice = () => slow.promise;
        const client = startAs(Promise.resolve(alice));
        await settle();
        await signInAsBob(client);

        slow.resolve(success("oc-alice"));
        await settle();

        expect(client.OcIdentityPrincipal).toBe("oc-bob");
    });

    test("never starts when the sign-in came before its session was read", async () => {
        const slow = deferred<IdentityKeyAndChain>();
        const client = startAs(slow.promise);
        await settle();
        await signInAsBob(client);

        slow.resolve(alice);
        await settle();

        expect(sent).toEqual(["setAuthIdentity bob"]);
        expect(client.OcIdentityPrincipal).toBe("oc-bob");
    });

    test("leaves the retry offered for a sign-in which failed", async () => {
        const slow = deferred<IdentityKeyAndChain>();
        setAuthIdentity.bob = () => Promise.reject(new Error("no network"));
        const client = startAs(slow.promise);
        await settle();
        await signInAsBob(client);
        expect(identityLoadFailedStore.value).toBe(true);

        slow.resolve(alice);
        await settle();

        expect(identityLoadFailedStore.value).toBe(true);
    });

    test("doesn't make its user the current one", async () => {
        const slow = deferred<unknown>();
        getCurrentUser = () => slow.promise;
        const client = startAs(Promise.resolve(alice));
        await settle();
        getCurrentUser = async () => ({ kind: "unknown_user" });
        await signInAsBob(client);

        slow.resolve({ ...currentUserStore.value, kind: "created_user", userId: "alice" });
        await settle();

        expect(currentUserStore.value.userId).not.toBe("alice");
    });

    test("doesn't sign the new user out when its own session expires", async () => {
        const tenMinutes = 10 * 60_000;
        setAuthIdentity.alice = async () => ({
            ...success("oc-alice"),
            ocIdentityExpiry: Date.now() + tenMinutes,
        });
        vi.useFakeTimers();
        const client = startAs(Promise.resolve(alice));
        await vi.advanceTimersByTimeAsync(20);
        expect(client.OcIdentityPrincipal).toBe("oc-alice");
        await signInAsBob(client);

        await vi.advanceTimersByTimeAsync(tenMinutes);

        expect(logout).not.toHaveBeenCalled();
    });
});
