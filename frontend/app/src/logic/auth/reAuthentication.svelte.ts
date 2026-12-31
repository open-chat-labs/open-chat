// Signing in again to prove it's the user (resetting a forgotten pin, deleting the account), as the old trees' ReAuthenticate shows it: pick a way to sign in, then a wallet or
// an emailed link where that needs one. The client does the signing in and refuses another
// account (reAuthenticate); this holds the steps between. Only the ways linked to the account are
// offered, as any of them proves it's the user and none other can.

import {
    AuthProvider,
    selectedAuthProviderStore,
    type OpenChat,
    type ReAuthMethod,
    type ReAuthOutcome,
    type ResourceKey,
} from "@client";
import type { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { configKeys } from "@shared";
import { i18nKey } from "@src/i18n/i18n";

export type ReAuthStep =
    | "choose_provider"
    | "choose_eth_wallet"
    | "choose_sol_wallet"
    | "signing_in_with_email";

export type ReAuthSuccess = Extract<ReAuthOutcome, { kind: "success" }>;

export class ReAuthentication {
    #client: OpenChat;
    // whether it has to be the passkey this session signed in with, as when confirming a link
    #sessionsOwn: boolean;
    // the emailed link being waited on
    #emailLink: AbortController | undefined;
    // the wallet being waited on
    #wallet: AbortController | undefined;

    step = $state<ReAuthStep>("choose_provider");
    // the ways to offer: those linked to the account, or all of them until that's known
    providers = $state<Set<AuthProvider>>(new Set());
    // why the last attempt didn't sign the user in again
    error = $state<ResourceKey>();
    // the code the emailed link shows, and whether it's still waited on
    verificationCode = $state<string>();
    polling = $state(false);

    constructor(client: OpenChat, sessionsOwn = false) {
        this.#client = client;
        this.#sessionsOwn = sessionsOwn;
    }

    /** Finds out which ways to offer. */
    async loadProviders(): Promise<void> {
        this.providers = await this.#client.reAuthProviders();
    }

    /**
     * Signs in again with `provider`. Resolves with the sign-in once it's done; undefined when the
     * user has a wallet to pick next, or it failed (`error` says why) or was given up.
     */
    async login(provider: AuthProvider, email: string): Promise<ReAuthSuccess | undefined> {
        localStorage.setItem(configKeys.selectedAuthEmail, email);
        selectedAuthProviderStore.set(provider);
        this.error = undefined;
        switch (provider) {
            case AuthProvider.ETH:
                this.step = "choose_eth_wallet";
                return;
            case AuthProvider.SOL:
                this.step = "choose_sol_wallet";
                return;
            case AuthProvider.EMAIL:
                return this.#withEmail(email);
            case AuthProvider.PASSKEY:
                return this.#settle(
                    await this.#client.reAuthenticate({
                        kind: this.#sessionsOwn ? "session_passkey" : "passkey",
                    }),
                );
            case AuthProvider.II:
            case AuthProvider.NFID:
                return this.#settle(
                    await this.#client.reAuthenticate({
                        kind: "auth_client",
                        provider: provider === AuthProvider.II ? "ii" : "nfid",
                    }),
                );
        }
    }

    /** Signs in again with the account's recovery phrase. */
    async withRecoveryPhrase(phrase: string): Promise<ReAuthSuccess | undefined> {
        this.error = undefined;
        return this.#settle(await this.#client.reAuthenticate({ kind: "recovery_phrase", phrase }));
    }

    /** A wallet signed the user in (the old trees' wallet buttons do it themselves). */
    async walletConnected(
        provider: AuthProvider,
        key: ECDSAKeyIdentity,
        delegation: DelegationChain,
    ): Promise<ReAuthSuccess | undefined> {
        return this.#settle(
            await this.#client.reAuthenticate({ kind: "identity", provider, key, delegation }),
        );
    }

    /**
     * Signs in again with a wallet, which `sign` has sign the backend's message (signIn.ts's
     * signInMethod: handed in, so that only a tree which offers wallets this way loads it). One that
     * won't is an error, with the wallets still there to pick from.
     */
    async withWallet(
        sign: (signal: AbortSignal) => Promise<ReAuthMethod>,
    ): Promise<ReAuthSuccess | undefined> {
        this.#wallet?.abort();
        const { signal } = (this.#wallet = new AbortController());
        this.error = undefined;
        let method: ReAuthMethod;
        try {
            method = await sign(signal);
        } catch (err) {
            if (signal.aborted) return;
            console.warn("Unable to sign in again with a wallet", err);
            this.error = i18nKey("identity.failure.loginApprover");
            return;
        }
        const outcome = await this.#client.reAuthenticate(method, signal);
        return signal.aborted ? undefined : this.#settle(outcome);
    }

    /** Back from the wallets to the ways to sign in, giving up one being waited on. */
    cancelWallet(): void {
        this.#wallet?.abort();
        this.#wallet = undefined;
        this.error = undefined;
        this.step = "choose_provider";
    }

    /** Stops waiting for an emailed link or a wallet. */
    destroy(): void {
        this.#wallet?.abort();
        this.#wallet = undefined;
        this.#emailLink?.abort();
        this.#emailLink = undefined;
        this.polling = false;
    }

    /** Gives up on the emailed link: back to the ways to sign in. */
    cancelEmail(): void {
        this.destroy();
        this.step = "choose_provider";
    }

    /** The address the last emailed link went to, to offer again. */
    lastEmail(): string {
        return localStorage.getItem(configKeys.selectedAuthEmail) ?? "";
    }

    async #withEmail(email: string): Promise<ReAuthSuccess | undefined> {
        this.destroy();
        const link = new AbortController();
        this.#emailLink = link;
        this.step = "signing_in_with_email";
        this.verificationCode = undefined;
        // a failed check says so, and the link still works if it's followed later
        const resp = await this.#client.requestEmailReAuthentication(
            email,
            link.signal,
            () => (this.error = i18nKey("identity.failure.pollingError")),
        );
        if (resp.kind === "cancelled") return;
        if (resp.kind === "failed") {
            this.error = resp.reason;
            return;
        }
        this.verificationCode = resp.code;
        this.polling = true;
        const outcome = await resp.reAuthenticated;
        if (this.#emailLink === link) this.destroy();
        return this.#settle(outcome);
    }

    #settle(outcome: ReAuthOutcome): ReAuthSuccess | undefined {
        switch (outcome.kind) {
            case "success":
                return outcome;
            case "failed":
                this.step = "choose_provider";
                this.error = outcome.reason;
                return;
            case "cancelled":
                return;
        }
    }
}
