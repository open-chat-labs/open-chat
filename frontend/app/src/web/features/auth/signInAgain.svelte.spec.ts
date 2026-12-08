import { type OpenChat, type ReAuthMethod, type ReAuthOutcome } from "@client";
import { CANCELLED } from "@openchat/ui/src/lib/behaviours/optimistic.svelte";
import { SignInAgain } from "./signInAgain.svelte";

function setup(sessionsOwn?: boolean) {
    const reAuthenticate = vi.fn(
        async (_method: ReAuthMethod): Promise<ReAuthOutcome> => ({ kind: "cancelled" }),
    );
    const client: Pick<OpenChat, "reAuthenticate"> = { reAuthenticate };
    const flow = new SignInAgain(
        client as OpenChat,
        () => "",
        async () => undefined,
        sessionsOwn,
    );
    return { flow, reAuthenticate };
}

describe("signing in again with a passkey", () => {
    test("takes any of the user's passkeys", async () => {
        const { flow, reAuthenticate } = setup();
        await flow.onMethod("passkey", undefined).catch(() => {});
        expect(reAuthenticate.mock.calls[0][0]).toEqual({ kind: "passkey" });
    });

    /** Invariant: confirming a link can't offer the passkey being linked, which isn't one yet. */
    test("takes only the session's own when it has to be", async () => {
        const { flow, reAuthenticate } = setup(true);
        await flow.onMethod("passkey", undefined).catch(() => {});
        expect(reAuthenticate.mock.calls[0][0]).toEqual({ kind: "session_passkey" });
    });

    /** Given up (the dialog closed): CANCELLED, so the dialog says nothing. */
    test("given up, it's cancelled", async () => {
        const { flow } = setup();
        await expect(flow.onMethod("passkey", undefined)).rejects.toBe(CANCELLED);
    });

    /** #10901: a dismissed passkey prompt is the user giving it up too, though the client says
     * `failed` (as the old trees show it). */
    test("a dismissed prompt is cancelled", async () => {
        const { flow, reAuthenticate } = setup();
        reAuthenticate.mockResolvedValueOnce({
            kind: "failed",
            reason: { kind: "resource_key", key: "identity.failure.loginApprover" },
            dismissed: true,
        } as never);
        await expect(flow.onMethod("passkey", undefined)).rejects.toBe(CANCELLED);
    });

    test("a failure says why", async () => {
        const { flow, reAuthenticate } = setup();
        reAuthenticate.mockResolvedValueOnce({
            kind: "failed",
            reason: { kind: "resource_key", key: "nope" },
        } as never);
        await expect(flow.onMethod("passkey", undefined)).rejects.toHaveProperty("reason");
    });
});
