import { AuthProvider, type OpenChat, type ReAuthOutcome } from "@client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ForgotPin } from "./forgotPin.svelte";

function setup(jwt: string | undefined) {
    const setPinNumber = vi.fn(async () => ({ kind: "success" }) as const);
    const reAuthenticate = vi.fn(
        async (): Promise<ReAuthOutcome> => ({
            kind: "success",
            provider: AuthProvider.PASSKEY,
            key: {} as never,
            delegation: {} as never,
            signInProofJwt: jwt,
        }),
    );
    const client = { setPinNumber, reAuthenticate } as unknown as OpenChat;
    return { client, setPinNumber, reAuthenticate };
}

// #10826 invariant 2: a forgotten PIN in wallet settings (changing it or turning it off) goes
// through the same sign-in again as at the transfer prompt, and the PIN never changes without it
describe("a forgotten pin in wallet settings", () => {
    afterEach(() => vi.restoreAllMocks());

    test("changing it: nothing is saved before signing in again, then only with its proof", async () => {
        const { client, setPinNumber, reAuthenticate } = setup("jwt");
        const forgot = new ForgotPin(client, () => "", { kind: "change" });
        forgot.form.newPin = "123456".split("");

        expect(forgot.signedIn).toBe(false);
        expect(await forgot.save()).toEqual({ kind: "failed" });
        expect(setPinNumber).not.toHaveBeenCalled();

        await forgot.signIn.onMethod("passkey", undefined);
        expect(reAuthenticate).toHaveBeenCalledOnce();
        expect(forgot.signedIn).toBe(true);
        expect(await forgot.save()).toMatchObject({ kind: "saved", pin: "123456" });
        expect(setPinNumber).toHaveBeenCalledWith(
            { kind: "reauthenticated", signInProofJwt: "jwt" },
            "123456",
        );
    });

    test("turning it off goes once signed in again, with its proof", async () => {
        const { client, setPinNumber } = setup("jwt");
        const cleared = vi.fn();
        const forgot = new ForgotPin(client, () => "", { kind: "clear" }, cleared);
        expect(forgot.signedIn).toBe(false);

        await forgot.signIn.onMethod("passkey", undefined);
        expect(setPinNumber).toHaveBeenCalledWith(
            { kind: "reauthenticated", signInProofJwt: "jwt" },
            undefined,
        );
        expect(cleared).toHaveBeenCalledOnce();
    });

    test("a sign-in without proof changes nothing", async () => {
        const { client, setPinNumber } = setup(undefined);
        const cleared = vi.fn();
        const forgot = new ForgotPin(client, () => "", { kind: "clear" }, cleared);

        await expect(forgot.signIn.onMethod("passkey", undefined)).rejects.toBeDefined();
        expect(setPinNumber).not.toHaveBeenCalled();
        expect(cleared).not.toHaveBeenCalled();
    });

    // #10826 invariant 3: a forgotten-PIN sign-in that is closed before it finishes changes
    // nothing, even when the sign-in (an II popup, say) succeeds after the dialog has closed
    test("a sign-in closed before it finishes changes nothing", async () => {
        const { client, setPinNumber, reAuthenticate } = setup("jwt");
        let finish: (outcome: ReAuthOutcome) => void = () => {};
        // ignores the abort signal, as a sign-in that can't be called off would
        reAuthenticate.mockImplementation(
            () => new Promise<ReAuthOutcome>((resolve) => (finish = resolve)),
        );
        const cleared = vi.fn();
        const forgot = new ForgotPin(client, () => "", { kind: "clear" }, cleared);

        const signingIn = forgot.signIn.onMethod("passkey", undefined).catch(() => {});
        await vi.waitFor(() => expect(reAuthenticate).toHaveBeenCalled());
        forgot.dispose();
        finish({
            kind: "success",
            provider: AuthProvider.PASSKEY,
            key: {} as never,
            delegation: {} as never,
            signInProofJwt: "jwt",
        });
        await signingIn;

        expect(setPinNumber).not.toHaveBeenCalled();
        expect(cleared).not.toHaveBeenCalled();
    });
});
