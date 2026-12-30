// Signing in to the native tree in a phone's browser with one of the website's other methods
// (#11015): Internet Identity, NFID, an Ethereum or Solana wallet, or an emailed link. The sign-ins
// are the ones AuthDialog's hosts make (signIn.ts); this holds the steps between them: which wallet,
// which address, and the emailed link's code. The apps never load it.

import type { OpenChat } from "@client";
import { isCancelled } from "@openchat/ui/src/lib/behaviours/optimistic.svelte";
import type { SignedIn } from "./authFlow";
import { createAuth, loadWallets, type Auth } from "./signIn";
import type { AuthFailure, AuthWallet, WalletChain } from "./signInMethods";
import type { OtherWay } from "./signInWays";

export type OtherWaysStep =
    | { kind: "choose" }
    | { kind: "wallets"; chain: WalletChain; wallets: AuthWallet[] }
    | { kind: "email" }
    // `code` goes in on the page the link opens
    | { kind: "email_sent"; address: string; code: string };

export class OtherWays {
    #auth: Auth;
    #translate: (key: string) => string;
    #onSignedIn: (outcome: SignedIn) => void;
    // which attempt is the current one: what an earlier one comes to counts for nothing
    #attempt = 0;
    // whether there's anything to give up. Not $state: it's asked as screens go, when $state reads
    // as it was before the change that removed them
    #active = false;

    step = $state.raw<OtherWaysStep>({ kind: "choose" });
    // the way being signed in with, and the wallet
    waiting = $state<OtherWay>();
    wallet = $state<string>();
    // why the last one failed, in words
    failure = $state<string>();
    address = $state("");

    /**
     * `onSignedIn` hears of every sign-in that goes through, an emailed link's too: with an account,
     * or with none yet, which goes on to sign-up. `translate` words the reasons one failed.
     */
    constructor(
        client: OpenChat,
        translate: (key: string) => string,
        onSignedIn: (outcome: SignedIn) => void,
    ) {
        this.#translate = translate;
        this.#onSignedIn = onSignedIn;
        this.#auth = createAuth(client, {
            translate,
            onEmailSignedIn: (outcome) => this.#signedIn(outcome),
        });
        this.address = this.#auth.lastEmail();
    }

    /**
     * A way was tapped. Internet Identity's and NFID's window opens straight from the tap: iOS blocks
     * one that waits for anything first. A wallet asks which, and an emailed link asks for the address.
     */
    async pick(way: OtherWay): Promise<void> {
        if (this.waiting !== undefined) return;
        switch (way) {
            case "ii":
            case "nfid":
                return this.#signIn(way, () => this.#auth.onMethod(way, "login"));
            case "email":
                this.failure = undefined;
                this.step = { kind: "email" };
                return;
            case "eth":
            case "sol": {
                const wallets = await this.#run(way, () => loadWallets(way));
                if (wallets !== undefined) this.step = { kind: "wallets", chain: way, wallets };
            }
        }
    }

    async pickWallet(id: string): Promise<void> {
        if (this.step.kind !== "wallets" || this.waiting !== undefined) return;
        const { chain } = this.step;
        this.wallet = id;
        await this.#signIn(chain, () => this.#auth.onMethod(chain, "login", id));
    }

    /** Emails the link, or another; the sign-in comes once it's followed, on any device. */
    async sendLink(): Promise<void> {
        const address = this.address.trim();
        if (!emailSendable(address)) return;
        const sent = await this.#run(
            "email",
            async () => this.#auth.onRequestEmailLink(address),
            "ui.authDialog.linkFailed",
        );
        if (sent === undefined) return;
        this.#active = true;
        this.step = { kind: "email_sent", address, code: sent.code };
    }

    /** Back to the ways, giving up what this step was waiting on. */
    back(): void {
        if (this.step.kind === "email" || this.step.kind === "email_sent") {
            this.#auth.onCancelEmailLink();
            this.#active = false;
        }
        this.leave();
    }

    /**
     * The screens have gone, or it's back to the start: gives up a sign-in still going on, and signs
     * out an identity without an account that it comes to. One that has gone through is left alone.
     */
    leave(): void {
        this.#attempt++;
        if (this.#active) this.#auth.cancel();
        this.#active = false;
        this.waiting = this.wallet = this.failure = undefined;
        this.step = { kind: "choose" };
    }

    async #signIn(way: OtherWay, signIn: () => Promise<SignedIn>): Promise<void> {
        const outcome = await this.#run(way, signIn);
        if (outcome !== undefined) this.#signedIn(outcome);
    }

    #signedIn(outcome: SignedIn): void {
        this.#active = false;
        this.#onSignedIn(outcome);
    }

    // one at a time; undefined when it failed (`failure` says why) or was given up. An emailed link
    // sent before is still waited on when another can't be
    async #run<T>(
        way: OtherWay,
        action: () => Promise<T>,
        otherwise = "ui.authDialog.methodFailed",
    ): Promise<T | undefined> {
        if (this.waiting !== undefined) return undefined;
        const attempt = ++this.#attempt;
        const before = this.#active;
        this.#active = true;
        this.waiting = way;
        this.failure = undefined;
        try {
            const result = await action();
            return attempt === this.#attempt ? result : undefined;
        } catch (err) {
            if (attempt === this.#attempt && !isCancelled(err)) {
                if (!isAuthFailure(err)) console.warn("Unable to sign in", err);
                this.failure = isAuthFailure(err) ? err.reason : this.#translate(otherwise);
            }
            return undefined;
        } finally {
            if (attempt === this.#attempt) {
                this.#active = before;
                this.waiting = this.wallet = undefined;
            }
        }
    }
}

/** Whether what's typed looks like an address to email a link to. */
export function emailSendable(address: string): boolean {
    return /^\S+@\S+\.\S+$/.test(address.trim());
}

function isAuthFailure(err: unknown): err is AuthFailure {
    return typeof err === "object" && err !== null && "reason" in err;
}
