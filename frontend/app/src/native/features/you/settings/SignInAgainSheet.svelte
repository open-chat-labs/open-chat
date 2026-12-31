<!-- Signing in again to show it's the user (logic/auth/reAuthentication, as the old trees'
     ReAuthenticate), before something only they may do: deleting the account (DeleteAccountScreen),
     unlinking a sign-in method or confirming a new one (AccountPage). It offers the ways linked to
     the account this phone can use (a passkey, Internet Identity, Google via NFID, or an emailed
     link), or only `only`. A wallet's sign-in (Ethereum, Solana) is offered in a phone's browser, not
     in the apps, which never load its code (#11015). Then
     `onSignedIn` does what it was for with that sign-in, saying why if it couldn't. The host mounts
     it again each time it opens, and closes it for Android's back through `close`, which stops
     waiting for an emailed link and refuses while `onSignedIn` runs (`isBusy`). -->
<script lang="ts">
    import { AuthProvider, isRecoveryPhrase, signInOptions, type OpenChat, type ResourceKey } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import PhraseBoxes from "@openchat/ui/src/lib/components/PhraseBoxes.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { recoveryPhraseOffer } from "@src/logic/auth/recoveryPhrase";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import { ReAuthentication, type ReAuthSuccess } from "@src/logic/auth/reAuthentication.svelte";
    import type { AuthWallet, WalletChain } from "@src/logic/auth/signInMethods";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        open: boolean;
        title: string;
        /** What signing in again is for. */
        lead: string;
        /** Said while `onSignedIn` runs. */
        busyLabel: string;
        /** Said when none of the ways offered works on this phone. */
        noSignIn: string;
        /** The only way to offer (the way this session signed in, to confirm a link). */
        only?: AuthProvider;
        /** It has to be the passkey this session signed in with (confirming a link). */
        sessionsOwn?: boolean;
        /** Does what signing in again was for: undefined once done, else why it couldn't. */
        onSignedIn: (signedInAgain: ReAuthSuccess) => Promise<ResourceKey | undefined>;
        onClose: () => void;
    };

    let {
        open,
        title,
        lead,
        busyLabel,
        noSignIn,
        only,
        sessionsOwn = false,
        onSignedIn,
        onClose,
    }: Props = $props();

    const client = getContext<OpenChat>("client");

    const reAuth = new ReAuthentication(
        client,
        untrack(() => sessionsOwn),
    );
    let phraseOffer = $state<"none" | "offered" | "only">("none");
    let phrase = $state("");
    // the user chose the phrase over the other ways: its boxes, in their place
    let withWords = $state(false);
    onMount(async () => {
        void reAuth.loadProviders();
        phraseOffer = await recoveryPhraseOffer(client, sessionsOwn);
    });

    async function withPhrase() {
        if (busy || working) return;
        if (!isRecoveryPhrase(phrase)) {
            failure = i18nKey("identity.recoveryPhrase.invalid");
            return;
        }
        busy = true;
        failure = undefined;
        try {
            const success = await reAuth.withRecoveryPhrase(phrase);
            if (success !== undefined) {
                phrase = "";
                await signedIn(success);
            }
        } finally {
            busy = false;
        }
    }
    // closed: a sign-in still going on then counts for nothing, however it ends
    let closed = false;
    onDestroy(() => {
        closed = true;
        reAuth.destroy();
    });

    // the ways this phone can sign in again with: no wallets in the apps
    const WALLETS: AuthProvider[] = [AuthProvider.ETH, AuthProvider.SOL];
    const noWallets = client.isNativeApp();
    const options = $derived(
        signInOptions(reAuth.providers, {
            webAuthn: "PublicKeyCredential" in window,
            native: client.isNativeApp(),
        }).filter((p) => !(noWallets && WALLETS.includes(p)) && phraseOffer !== "only" && (only === undefined || p === only)),
    );

    const LABELS: Record<AuthProvider, string> = {
        [AuthProvider.PASSKEY]: "native.you.account.passkey",
        [AuthProvider.II]: "native.you.account.ii",
        [AuthProvider.EMAIL]: "native.you.account.email",
        [AuthProvider.NFID]: "native.you.account.nfid",
        [AuthProvider.ETH]: "native.you.account.eth",
        [AuthProvider.SOL]: "native.you.account.sol",
    };

    let email = $state(reAuth.lastEmail());
    let busy = $state(false);
    // doing what it was for, or why that failed
    let working = $state(false);
    let failure = $state<ResourceKey>();

    const error = $derived.by(() => {
        const reason = failure ?? reAuth.error;
        return reason !== undefined ? interpolateNewUi($_, reason) : undefined;
    });

    async function signIn(provider: AuthProvider) {
        if (busy || working) return;
        if (provider === AuthProvider.EMAIL && !email.includes("@")) return;
        busy = true;
        failure = undefined;
        try {
            const success = await reAuth.login(provider, email.trim());
            if (success !== undefined) await signedIn(success);
            if (reAuth.step === "choose_eth_wallet") await listWallets("eth");
            if (reAuth.step === "choose_sol_wallet") await listWallets("sol");
        } finally {
            busy = false;
        }
    }

    // a wallet's chain picked: which wallet, listed once its code has loaded, then its signature
    // Going back gives up an attempt, whose result then counts for nothing
    let walletAttempt = 0;
    let wallets = $state.raw<{ chain: WalletChain; list: AuthWallet[] }>();
    async function listWallets(chain: WalletChain) {
        const attempt = ++walletAttempt;
        wallets = undefined;
        try {
            const { loadWallets } = await import("@src/logic/auth/signIn");
            const list = await loadWallets(chain);
            if (attempt === walletAttempt) wallets = { chain, list };
        } catch (err) {
            if (attempt !== walletAttempt) return;
            console.warn("Unable to list the wallets", err);
            reAuth.cancelWallet();
            failure = i18nKey("identity.failure.unexpectedError");
        }
    }

    let pickedWallet = $state<string>();
    async function withWallet(chain: WalletChain, id: string) {
        if (busy || working) return;
        const attempt = ++walletAttempt;
        busy = true;
        pickedWallet = id;
        failure = undefined;
        try {
            const { signInMethod } = await import("@src/logic/auth/signIn");
            const success = await reAuth.withWallet((signal) =>
                signInMethod(client, chain, id, signal),
            );
            if (success !== undefined) await signedIn(success);
        } finally {
            if (attempt === walletAttempt) {
                pickedWallet = undefined;
                busy = false;
            }
        }
    }

    function leaveWallets() {
        walletAttempt++;
        reAuth.cancelWallet();
        failure = undefined;
        pickedWallet = undefined;
        busy = false;
    }

    // done, it stays as it is until the host closes it (or the app signs out, deleted)
    async function signedIn(signedInAgain: ReAuthSuccess) {
        if (closed) return;
        working = true;
        try {
            failure = await onSignedIn(signedInAgain);
        } catch (err) {
            console.warn("Unable to do what signing in again was for", err);
            failure = i18nKey("identity.failure.unexpectedError");
        }
        if (failure !== undefined) working = false;
    }

    /** Closes it, stopping an emailed link's sign-in; not once `onSignedIn` is running. */
    export function close() {
        if (working) return;
        closed = true;
        reAuth.destroy();
        onClose();
    }

    /** Whether it can't close: `onSignedIn` is running, or has done what it was for. */
    export function isBusy(): boolean {
        return working;
    }
</script>

<BottomSheet {open} onClose={close} {title}>
    <div class="body">
        {#if working}
            <div class="state">
                <Spinner />
                <span>{busyLabel}</span>
            </div>
        {:else if reAuth.step === "signing_in_with_email"}
            <div class="state">
                <Spinner />
                <span>{$_("native.you.account.checkEmail", { values: { email } })}</span>
                {#if reAuth.verificationCode !== undefined}
                    <span class="code">{reAuth.verificationCode}</span>
                {/if}
            </div>
            <Button
                label={$_("cancel")}
                variant="secondary"
                size="lg"
                fullWidth
                onClick={() => reAuth.cancelEmail()} />
        {:else if reAuth.step === "choose_eth_wallet" || reAuth.step === "choose_sol_wallet"}
            {#if wallets === undefined}
                <div class="state"><Spinner /></div>
            {:else}
                {@const { chain, list } = wallets}
                <p class="lead">
                    {$_(
                        pickedWallet === undefined
                            ? "ui.authDialog.chooseWallet"
                            : "ui.authDialog.waitWallet",
                        { values: { name: chain === "eth" ? "Ethereum" : "Solana" } },
                    )}
                </p>
                {#each list as wallet (wallet.id)}
                    <Button
                        label={wallet.name}
                        icon="wallet"
                        variant="secondary"
                        size="lg"
                        fullWidth
                        disabled={busy}
                        onClick={() => void withWallet(chain, wallet.id)} />
                {/each}
            {/if}
            <Button label={$_("cancel")} variant="ghost" size="lg" fullWidth onClick={leaveWallets} />
        {:else}
            <p class="lead">{lead}</p>
            {#if !withWords}
                {#each options as provider (provider)}
                    {#if provider === AuthProvider.EMAIL}
                        <label class="field">
                            <input
                                type="email"
                                value={email}
                                oninput={(e) => (email = e.currentTarget.value)}
                                placeholder={$_("native.you.account.emailPlaceholder")}
                                aria-label={$_("native.you.account.email")}
                                autocomplete="email"
                                autocapitalize="none" />
                        </label>
                        <Button
                            label={$_("native.you.account.sendLink")}
                            icon="mail"
                            variant="secondary"
                            size="lg"
                            fullWidth
                            disabled={busy || !email.includes("@")}
                            onClick={() => void signIn(provider)} />
                    {:else}
                        <Button
                            label={$_(LABELS[provider])}
                            icon={provider === AuthProvider.PASSKEY ? "passkey" : "key"}
                            variant={provider === options[0] ? "primary" : "secondary"}
                            size="lg"
                            fullWidth
                            disabled={busy}
                            onClick={() => void signIn(provider)} />
                    {/if}
                {:else}
                    {#if phraseOffer === "none"}<p class="lead">{noSignIn}</p>{/if}
                {/each}
            {/if}
            {#if phraseOffer === "offered" && !withWords}
                <Button
                    label={$_("ui.recoveryPhrase.use")}
                    icon="key"
                    variant="secondary"
                    size="lg"
                    fullWidth
                    disabled={busy}
                    onClick={() => (withWords = true)} />
            {:else if phraseOffer !== "none"}
                <PhraseBoxes
                    bind:value={phrase}
                    label="ui.recoveryPhrase.name"
                    size="lg"
                    disabled={busy}
                    onEdit={() => (failure = undefined)}
                    onSubmit={() => void withPhrase()} />
                <p class="lead">{$_("ui.recoveryPhrase.paste")}</p>
                <Button
                    label={$_("ui.common.continue")}
                    size="lg"
                    fullWidth
                    disabled={busy || phrase.trim().split(/\s+/).length !== 12}
                    onClick={() => void withPhrase()} />
            {/if}
        {/if}
        {#if error !== undefined && !working}
            <p class="error">{error}</p>
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .lead,
    .error {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .error {
        color: var(--status-danger);
    }

    .state {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-16) 0;
        text-align: center;
        font: var(--weight-medium) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .code {
        font: var(--weight-bold) text-size(22px) / 1 var(--font-mono);
        letter-spacing: 0.12em;
        color: var(--ink);
    }

    .field {
        display: flex;
        align-items: center;
        height: 52px;
        padding: 0 var(--space-16);
        border-radius: 14px;
        background: var(--overlay-1);

        &:focus-within {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }
    }

    input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ink);
        font: var(--weight-medium) text-size(16px) / 1 var(--font-sans);

        &::placeholder {
            color: var(--ink-4);
        }
    }
</style>
