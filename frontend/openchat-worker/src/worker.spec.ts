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
}));

const identity = (principal: string) => ({ getPrincipal: () => ({ toString: () => principal }) });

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
                checkAuthPrincipal: () =>
                    Promise.resolve({
                        kind: "success",
                        webAuthnKey: `key-${authPrincipal}`,
                    }),
            };
        },
    },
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
    buildIdentityFromJson: (json: string) => Promise.resolve(identity(json)),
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

const signIn = (authPrincipal: string | undefined) =>
    send({ kind: "setAuthIdentity", identity: authPrincipal, isIIPrincipal: false } as never);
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
});
