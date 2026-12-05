import { pinNumberFailureStore, type OpenChat, type ResourceKey } from "@client";
import { i18nKey } from "@src/i18n/i18n";
import { PinNumberForm, type PinSaveOutcome } from "@src/logic/pin/pinNumberForm.svelte";
import type { ForgotPinWhile } from "@src/stores/pinNumber";
import { SignInAgain } from "../auth/signInAgain.svelte";

// "I've forgotten my pin", as the old UIs' SetPinNumberModal in { kind: "forgot", while }: while
// the client waits for one (the transfer prompt), or while changing or turning it off (wallet
// settings). Sign in again (SignInAgain, through the client's reAuthenticate), then choose a new
// pin; turning it off goes straight away once signed in (`onCleared`). PinNumberForm does the
// resetting, and never without the sign-in's proof.

export class ForgotPin {
    readonly form: PinNumberForm;
    readonly signIn: SignInAgain;

    constructor(
        client: OpenChat,
        translate: (key: ResourceKey) => string,
        while_: ForgotPinWhile = { kind: "enter" },
        onCleared: () => void = () => {},
    ) {
        pinNumberFailureStore.set(undefined);
        this.form = new PinNumberForm(client, { kind: "forgot", while: while_ });
        this.signIn = new SignInAgain(client, translate, async (outcome) => {
            const cleared = await this.form.reauthenticated(outcome.signInProofJwt);
            if (cleared?.kind === "failed") {
                // back to forgotten, so signing in again tries again
                this.form.forgot();
                return i18nKey("identity.failure.unexpectedError");
            }
            if (cleared?.kind === "saved") onCleared();
            return this.form.error;
        });
    }

    /** Signed in again: the user goes on to choose a new pin. */
    get signedIn(): boolean {
        return this.form.operation.kind === "change";
    }

    /** Closing: stops waiting on a sign-in or an emailed link. */
    dispose = (): void => {
        this.signIn.dispose();
    };

    /** Saves the new pin; `saved` carries it, to answer the waiting request with. */
    save(): Promise<PinSaveOutcome> {
        return this.form.save();
    }
}
