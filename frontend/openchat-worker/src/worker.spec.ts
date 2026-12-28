import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { CorrelatedWorkerRequest, FromWorker, WorkerRequest } from "@shared";

// The worker is a module of state driven by messages, so it is tested as the client uses it: a
// request is posted to it and its reply is awaited
const mocks = vi.hoisted(() => ({
    rollbarLogger: { error: vi.fn(), log: vi.fn(), debug: vi.fn() },
    agents: [] as { principal: string; authPrincipal: string; logger: unknown }[],
    checkExists: vi.fn<(authPrincipal: string) => Promise<boolean>>(),
    storageSet: vi.fn(),
    storageRemove: vi.fn<() => Promise<void>>(),
    // Internet Identity: the delegations it mints, the sessions ended at it, and the principals
    // whose session is over
    mint: vi.fn(),
    revoke: vi.fn<(session: unknown, ii: unknown) => Promise<void>>(),
    sessionsGone: new Set<string>(),
    // the session each sign-in made for linking came with
    linkingSessions: [] as (string | undefined)[],
    // what the identity canister answers a sign-in made for one step
    initiateLink: vi.fn<(as: string) => Promise<unknown>>(),
    approveLink: vi.fn<(as: string) => Promise<unknown>>(),
    deleteUser: vi.fn<(as: string) => Promise<unknown>>(),
}));

const identity = (principal: string) => ({ getPrincipal: () => ({ toString: () => principal }) });

// A sign-in as the tests give it: a principal, or one with an Internet Identity session
type SignedIn = string | { principal: string; session: string };
const principalOf = (signedIn: SignedIn) =>
    typeof signedIn === "string" ? signedIn : signedIn.principal;

vi.mock("@agent", () => ({
    OpenChatAgent: class extends EventTarget {
        #principal: string;
        constructor(
            id: ReturnType<typeof identity>,
            authPrincipal: string,
            config: { logger: unknown },
        ) {
            super();
            this.#principal = id.getPrincipal().toString();
            mocks.agents.push({
                principal: this.#principal,
                authPrincipal,
                logger: config.logger,
            });
        }
        dispose() {}
        // stands in for any request the agent answers
        getCurrentUser = () => Promise.resolve(this.#principal);
    },
    IdentityAgent: {
        create: (id: ReturnType<typeof identity>) => {
            const authPrincipal = id.getPrincipal().toString();
            return {
                checkOpenChatIdentityExists: () => mocks.checkExists(authPrincipal),
                getOpenChatIdentity: () =>
                    Promise.resolve({
                        identity: { ...identity(`oc-${authPrincipal}`), getDelegation: () => ({}) },
                    }),
                createOpenChatIdentity: () => Promise.resolve("already_registered"),
                initiateIdentityLink: () => mocks.initiateLink(authPrincipal),
                approveIdentityLink: () => mocks.approveLink(authPrincipal),
                deleteUser: () => mocks.deleteUser(authPrincipal),
                checkAuthPrincipal: () =>
                    Promise.resolve({
                        kind: "success",
                        webAuthnKey: `key-${authPrincipal}`,
                    }),
            };
        },
    },
    buildAuthIdentity: (json: SignedIn | { key: string; session?: string }) => {
        if (typeof json === "object" && "key" in json) {
            mocks.linkingSessions.push(json.session);
            return Promise.resolve(identity(json.key));
        }
        return Promise.resolve(identity(principalOf(json)));
    },
    mintAccountDelegation: mocks.mint,
    revokeSession: mocks.revoke,
    sessionGone: (id: ReturnType<typeof identity>) =>
        mocks.sessionsGone.has(id.getPrincipal().toString()),
    abortInFlightQueries: () => 0,
    connectionMayHaveChanged: () => {},
    monitorConnection: () => {},
    setAppHidden: () => {},
    getBotDefinition: () => Promise.resolve(undefined),
    setCachedWebAuthnKey: () => Promise.resolve(),
    setCommunityReferral: () => Promise.resolve(),
}));

vi.mock("@shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@shared")>()),
    inititaliseLogger: () => mocks.rollbarLogger,
    buildIdentityFromJson: (json: { key: string }) => Promise.resolve(identity(json.key)),
    getSessionExpiryMs: () => 0,
    IdentityStorage: {
        createForOcIdentity: () => ({
            get: () => Promise.resolve(undefined),
            set: mocks.storageSet,
            remove: mocks.storageRemove,
        }),
    },
}));

const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
let nextCorrelationId = 0;

vi.stubGlobal("postMessage", (msg: FromWorker) => {
    if (msg.kind === "worker_event") return;
    const request = pending.get(msg.correlationId);
    if (msg.kind === "worker_response") request?.resolve(msg.response);
    else request?.reject(JSON.parse(msg.error));
});

function send(request: WorkerRequest): Promise<unknown> {
    const correlationId = nextCorrelationId++;
    return new Promise((resolve, reject) => {
        pending.set(correlationId, { resolve, reject });
        const data: CorrelatedWorkerRequest = { ...request, correlationId };
        self.dispatchEvent(new MessageEvent("message", { data }));
    });
}

const signIn = (signedIn: SignedIn | undefined) =>
    send({ kind: "setAuthIdentity", identity: signedIn, isIIPrincipal: false } as never);
const currentUser = () => send({ kind: "getCurrentUser" });
const webAuthnKey = () => send({ kind: "currentUserWebAuthnKey" });

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
}

describe("worker", () => {
    beforeEach(async () => {
        vi.spyOn(console, "debug").mockImplementation(() => {});
        mocks.checkExists.mockReset().mockResolvedValue(true);
        mocks.storageSet.mockReset().mockResolvedValue(undefined);
        mocks.storageRemove.mockReset().mockResolvedValue(undefined);
        mocks.mint.mockReset();
        mocks.revoke.mockReset().mockResolvedValue(undefined);
        mocks.sessionsGone.clear();
        mocks.linkingSessions.length = 0;
        mocks.initiateLink.mockReset().mockResolvedValue("success");
        mocks.approveLink.mockReset().mockResolvedValue({ kind: "success" });
        mocks.deleteUser.mockReset().mockResolvedValue({ kind: "success" });
        mocks.agents.length = 0;
        await import("./worker");
        await send({ kind: "init" } as never);
    });

    afterAll(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test("the agent logs through the logger which reports to Rollbar", async () => {
        await signIn("alice");
        expect(mocks.agents.at(-1)?.logger).toBe(mocks.rollbarLogger);
    });

    test("after signing in as nobody, nothing answers for the previous user", async () => {
        await signIn("alice");
        expect(await webAuthnKey()).toBe("key-alice");

        await signIn(undefined);
        expect(await webAuthnKey()).toBeUndefined();
        await expect(send({ kind: "authPrincipalLinked" })).rejects.toMatchObject({
            message: "IdentityAgent not initialized",
        });
    });

    test("a sign-in overtaken by a later one doesn't replace its agent or stored identity", async () => {
        const slow = deferred<boolean>();
        mocks.checkExists.mockImplementation((principal) =>
            principal === "alice" ? slow.promise : Promise.resolve(true),
        );

        const alice = signIn("alice");
        await signIn("bob");
        slow.resolve(true);
        await alice;

        expect(await currentUser()).toBe("oc-bob");
        expect(await webAuthnKey()).toBe("key-bob");
        expect(mocks.agents.at(-1)).toMatchObject({ principal: "oc-bob", authPrincipal: "bob" });
        expect(mocks.storageSet.mock.calls.map(([, , principal]) => principal)).toEqual(["bob"]);
    });

    test("making an identity for an overtaken sign-in doesn't stop the later one", async () => {
        const slow = deferred<boolean>();
        mocks.checkExists.mockImplementation((principal) =>
            principal === "alice" ? Promise.resolve(false) : slow.promise,
        );
        expect(await signIn("alice")).toEqual({ kind: "oc_identity_not_found" });

        const bob = signIn("bob");
        await send({ kind: "createOpenChatIdentity", webAuthnCredentialId: undefined });
        slow.resolve(true);
        await bob;

        expect(await currentUser()).toBe("oc-bob");
    });

    test("a sign-in overtaken by a logout doesn't bring the user back", async () => {
        const slow = deferred<boolean>();
        mocks.checkExists.mockReturnValue(slow.promise);

        const alice = signIn("alice");
        await send({ kind: "logout" });
        slow.resolve(true);
        await alice;

        await expect(currentUser()).rejects.toMatchObject({
            message: "Worker has no agent to handle request: getCurrentUser",
        });
        expect(mocks.storageSet).not.toHaveBeenCalled();
    });

    test("a request which needs no agent is answered after a logout", async () => {
        await signIn("alice");
        await send({ kind: "logout" });

        await expect(send({ kind: "abortInFlightQueries" })).resolves.toBeUndefined();
        expect(await webAuthnKey()).toBeUndefined();
        await expect(currentUser()).rejects.toMatchObject({
            message: "Worker has no agent to handle request: getCurrentUser",
        });
    });

    test("a logout overtaken by a sign-in leaves the new user signed in", async () => {
        await signIn("alice");
        const slow = deferred<void>();
        mocks.storageRemove.mockReturnValue(slow.promise);

        const logout = send({ kind: "logout" });
        await signIn("bob");
        slow.resolve();
        await logout;

        expect(await currentUser()).toBe("oc-bob");
        expect(await webAuthnKey()).toBe("key-bob");
    });

    // Internet Identity signs a session in: the account's delegations are asked of it with that
    describe("an Internet Identity session", () => {
        const II = { canisterId: "rdmx6-jaaaa-aaaaa-aaadq-cai", icUrl: "https://icp-api.io" };

        beforeEach(() =>
            send({
                kind: "init",
                internetIdentityCanister: II.canisterId,
                icUrl: II.icUrl,
            } as never),
        );

        test("the first delegation of a sign-in is asked of Internet Identity", async () => {
            mocks.mint.mockResolvedValue("minted");

            const minted = await send({ kind: "mintAccountDelegation", session: "s" } as never);

            expect(minted).toBe("minted");
            expect(mocks.mint).toHaveBeenCalledWith("s", II);
        });

        test("a sign-in whose session is over is no sign-in", async () => {
            mocks.checkExists.mockImplementation(async () => {
                mocks.sessionsGone.add("alice");
                throw new Error("The session behind this identity no longer exists");
            });

            expect(await signIn({ principal: "alice", session: "s" })).toEqual({
                kind: "auth_identity_not_found",
            });
        });

        test("any other failure to look up the OpenChat identity is the load's to report", async () => {
            mocks.checkExists.mockRejectedValue(new Error("offline"));

            await expect(signIn({ principal: "alice", session: "s" })).rejects.toMatchObject({
                message: "offline",
            });
        });

        test("logging out ends the session at Internet Identity", async () => {
            await signIn({ principal: "alice", session: "s" });

            await send({ kind: "logout" });

            expect(mocks.revoke).toHaveBeenCalledExactlyOnceWith("s", II);

            // and only the once
            await send({ kind: "logout" });
            expect(mocks.revoke).toHaveBeenCalledOnce();
        });

        test("a logout doesn't fail with it", async () => {
            mocks.revoke.mockRejectedValue(new Error("offline"));
            await signIn({ principal: "alice", session: "s" });

            await expect(send({ kind: "logout" })).resolves.toBeUndefined();
        });

        // The page leaves once it's logged out, which ends the worker: a request not sent by
        // then never is
        test("a logout waits for it, but not for long", async () => {
            await signIn({ principal: "alice", session: "s" });
            const ended = deferred<void>();
            mocks.revoke.mockReturnValue(ended.promise);
            vi.useFakeTimers();
            try {
                let loggedOut = false;
                const logout = send({ kind: "logout" }).then(() => (loggedOut = true));

                await vi.advanceTimersByTimeAsync(1000);
                expect(loggedOut).toBe(false);

                await vi.advanceTimersByTimeAsync(1000);
                await logout;
                expect(loggedOut).toBe(true);
            } finally {
                vi.useRealTimers();
            }
        });

        test("a sign-in without a session has none to end", async () => {
            await signIn("alice");

            await send({ kind: "logout" });

            expect(mocks.revoke).not.toHaveBeenCalled();
        });

        test("the session ended is the one signed in now", async () => {
            await signIn({ principal: "alice", session: "alice's" });
            await signIn({ principal: "bob", session: "bob's" });

            await send({ kind: "logout" });

            expect(mocks.revoke).toHaveBeenCalledExactlyOnceWith("bob's", II);
        });
    });

    // Linking, deleting the account and proving a sign-in are each done as a sign-in made for
    // that step. A request refused because that sign-in has run out is reported as a session
    // that has, which signs the user out if it reaches the client.
    describe("a sign-in made for one step", () => {
        const ranOut = Object.assign(new Error("Invalid delegation expiry"), {
            name: "SessionExpiryError",
        });
        const link = (initiatorSession?: string) =>
            send({
                kind: "linkIdentities",
                initiatorKey: "internet-identity",
                initiatorDelegation: {},
                initiatorSession,
                initiatorIsIIPrincipal: true,
                initiatorWebAuthnKey: undefined,
                approverKey: "email",
                approverDelegation: {},
            } as never);

        test("links the two sign-ins", async () => {
            expect(await link()).toEqual({ kind: "success" });
            expect(mocks.initiateLink).toHaveBeenCalledWith("internet-identity");
            expect(mocks.approveLink).toHaveBeenCalledWith("email");
        });

        test("Internet Identity's comes with its session, to outlast its first delegation", async () => {
            await link("session");

            expect(mocks.linkingSessions).toEqual(["session"]);
        });

        test("one that has run out fails the link, and signs nobody out", async () => {
            mocks.initiateLink.mockRejectedValue(ranOut);

            expect(await link()).toBe("sign_in_ran_out");

            mocks.initiateLink.mockResolvedValue("success");
            mocks.approveLink.mockRejectedValue(ranOut);

            expect(await link()).toBe("sign_in_ran_out");
        });

        test("any other failure to link is still thrown", async () => {
            mocks.approveLink.mockRejectedValue(new Error("offline"));

            await expect(link()).rejects.toMatchObject({ message: "offline" });
        });

        test("one that has run out doesn't delete the account, and signs nobody out", async () => {
            mocks.deleteUser.mockRejectedValue(ranOut);

            expect(
                await send({ kind: "deleteUser", identityKey: "email", delegation: {} } as never),
            ).toBe(false);
        });
    });
});
