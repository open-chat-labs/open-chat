<!-- You → Account (native design notes §3.11): the sign-in methods linked to the account, Report an
     issue (OpenChat's bug report channel, as the old toasts' "report a bug") and Delete account,
     whose steps are a screen of their own (DeleteAccountScreen). A recovery phrase is
     generated and linked here, or replaced (RecoveryPhraseSheet, logic/auth/recoveryPhrase); it's
     shown once, when it's linked, and can't be viewed again, as it's never stored. A recovery email is added here (RecoveryEmailSheet), offered while no
     email is linked (in the apps, only to a session signed in with a passkey), with a notice while there's only one way to sign in. A passkey or an Internet
     Identity is linked as the web's profile links one (logic/auth/identityLinking): sign in with
     it, then again the way this session did (SignInAgainSheet). Unlinking asks the user to sign in
     again first (logic/auth/unlinkSignInMethod), and isn't offered for this session's method or the
     account's last. Wallets (Ethereum, Solana) are linked on the website. -->
<script lang="ts">
    import {
        AuthProvider,
        currentUserIdStore,
        currentUserProfileStore,
        generateRecoveryPhrase,
        passkeyPromptDismissed,
        routeForChatIdentifier,
        selectedAuthProviderStore,
        signInLastUsed,
        type LinkedAuthenticationPrincipal,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import {
        IdentityLinking,
        newPasskeyForLinking,
        sessionProvider,
        signInWithAuthClient,
        type LinkingIdentity,
    } from "@src/logic/auth/identityLinking.svelte";
    import type { ReAuthSuccess } from "@src/logic/auth/reAuthentication.svelte";
    import { hasOneSignInMethod, recoveryEmailToConfirm } from "@src/logic/auth/recoveryEmail.svelte";
    import { linkingRecoveryPhrase, recoveryPhraseAction } from "@src/logic/auth/recoveryPhrase";
    import { unlinkSignInMethod } from "@src/logic/auth/unlinkSignInMethod";
    import { navigate } from "@src/utils/navigation";
    import { BUG_REPORT_CHANNEL } from "@src/utils/support";
    import { getContext, onMount, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { useOverlay } from "../../../shell/overlays.svelte";
    import type { ScreenContext } from "../../app/screens";
    import { signInMethodRows } from "../you.adapter";
    import RecoveryEmailSheet from "./RecoveryEmailSheet.svelte";
    import RecoveryPhraseSheet from "./RecoveryPhraseSheet.svelte";
    import SignInAgainSheet from "./SignInAgainSheet.svelte";

    let { context }: { context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    // the identities linked to the account, loaded as the page opens and once one is linked or
    // unlinked
    let linked = $state<LinkedAuthenticationPrincipal[]>();
    async function load() {
        try {
            linked = await client.getAuthenticationPrincipals();
        } catch (err) {
            console.warn("Unable to load the sign-in methods", err);
            linked ??= [];
        }
    }
    onMount(load);

    // in the apps the sheet confirms with this session's passkey, so it's offered to sessions that
    // have one; in a browser it has any session sign in again
    const canAddEmail = $derived(
        linked !== undefined &&
            !linked.some((p) => p.provider === AuthProvider.EMAIL) &&
            (!client.isNativeApp() ||
                linked.some((p) => p.isCurrentIdentity && p.provider === AuthProvider.PASSKEY)),
    );
    // a passkey where this phone can make one
    const canAddPasskey = client.isNativeApp() || "PublicKeyCredential" in window;

    // adding a recovery email: the one typed at sign-up on this phone, if it's still to confirm
    let adding = $state(false);
    let emailToConfirm = $state<string>();
    function addEmail() {
        emailToConfirm = recoveryEmailToConfirm($currentUserIdStore);
        adding = true;
    }

    const methods = $derived(
        signInMethodRows(
            linked ?? [],
            (key) => $_(key),
            (lastUsed) => interpolateNewUi($_, signInLastUsed(lastUsed, $locale ?? "en")),
        ),
    );

    // ---- signing in again, to unlink a method or to confirm a new one (SignInAgainSheet, mounted
    // again each time it opens); Android's back closes it as its own close does

    type SigningInAgain = {
        title: string;
        lead: string;
        // confirming a link: only the way this session signed in
        only?: AuthProvider;
        onSignedIn: (signedInAgain: ReAuthSuccess) => Promise<ResourceKey | undefined>;
    };
    let signingInAgain = $state<SigningInAgain>();
    let sheetOpen = $state(false);
    let sheetKey = $state(0);
    let sheet: ReturnType<typeof SignInAgainSheet> | undefined = $state();
    useOverlay(
        overlays,
        () => sheetOpen,
        () => (sheet !== undefined ? sheet.close() : (sheetOpen = false)),
        () => sheet?.isBusy() ?? false,
    );

    function signInAgain(asking: SigningInAgain) {
        signingInAgain = asking;
        sheetKey++;
        sheetOpen = true;
    }

    // what it was for is done: the sheet closes, the list is loaded again, and a toast says so,
    // given its message
    function done(message?: string) {
        sheetOpen = false;
        if (message !== undefined) context.toast(message);
        void load();
    }

    function unlink(id: string, label: string) {
        signInAgain({
            title: $_("ui.profileDialog.signin.unlink"),
            lead: $_("identity.linkedAccounts.unlinkAdvice", { values: { provider: label } }),
            onSignedIn: async (signedInAgain) => {
                const failure = await unlinkSignInMethod(client, signedInAgain, id);
                if (failure !== undefined) return failure;
                done($_("ui.profileDialog.signin.unlinked", { values: { method: label } }));
            },
        });
    }

    // linking: a sign-in with the new method, then the user's own confirming it (IdentityLinking)
    let starting = $state(false);
    async function link(type: AuthProvider.PASSKEY | AuthProvider.II) {
        if (starting) return;
        starting = true;
        try {
            const initiator = await newSignIn(type);
            if (initiator === "dismissed") return;
            if (initiator === undefined) {
                context.toast($_("identity.failure.loginInitiator"));
                return;
            }
            const flow = new IdentityLinking(client);
            await flow.signedIn(initiator);
            const label = $_(`native.you.account.${type === AuthProvider.PASSKEY ? "passkey" : "ii"}`);
            signInAgain({
                title: $_("ui.authDialog.confirmTitle"),
                lead: $_("identity.signIn_approver"),
                only: sessionProvider(linked ?? [], $selectedAuthProviderStore),
                onSignedIn: async (approver) => {
                    await flow.signedIn(approver);
                    // not this session's sign-in: the user can try again
                    if (flow.stage.kind !== "ready_to_link") {
                        return flow.error ?? i18nKey("identity.failure.principalMismatch");
                    }
                    const outcome = await flow.link();
                    if (outcome.kind === "linked") {
                        done($_("ui.profileDialog.signin.linked", { values: { method: label } }));
                    } else if (flow.stage.kind !== "ready_to_link") {
                        // started over, with a new sign-in to make, so this one's done
                        sheetOpen = false;
                        context.toast(interpolateNewUi($_, outcome.reason));
                    } else {
                        return outcome.reason;
                    }
                },
            });
        } finally {
            starting = false;
        }
    }

    // ---- the recovery phrase: signing in again links a new one, and only once it's linked is the
    // one it replaces unlinked, and are its words shown, so words anyone has copied always work
    const phraseAction = $derived(linked && recoveryPhraseAction(linked));
    let phraseOpen = $state(false);
    // the words linked, only while they're shown
    let newPhrase = $state<string>();
    function closePhrase() {
        phraseOpen = false;
        newPhrase = undefined;
    }
    useOverlay(overlays, () => phraseOpen, closePhrase);

    async function linkPhrase() {
        closePhrase();
        const phrase = generateRecoveryPhrase();
        let confirm: Awaited<ReturnType<typeof linkingRecoveryPhrase>>["confirm"];
        try {
            ({ confirm } = await linkingRecoveryPhrase(client, phrase));
        } catch (err) {
            console.warn("Unable to start linking a recovery phrase", err);
            context.toast($_("identity.failure.link"));
            return;
        }
        signInAgain({
            title: $_("ui.authDialog.confirmTitle"),
            lead: $_("ui.recoveryPhrase.confirm"),
            only: sessionProvider(linked ?? [], $selectedAuthProviderStore),
            onSignedIn: async (approver) => {
                const failure = await confirm(approver);
                if (failure !== undefined) {
                    // it may be linked, with the old one still to go
                    void load();
                    return failure;
                }
                done();
                newPhrase = phrase;
                phraseOpen = true;
            },
        });
    }

    // the new method's sign-in: undefined when it didn't go through, "dismissed" when the user
    // dismissed the passkey prompt
    async function newSignIn(
        type: AuthProvider.PASSKEY | AuthProvider.II,
    ): Promise<LinkingIdentity | "dismissed" | undefined> {
        if (type === AuthProvider.II) return signInWithAuthClient(client, AuthProvider.II);
        try {
            return await newPasskeyForLinking(client, $currentUserProfileStore.username);
        } catch (err) {
            if (passkeyPromptDismissed(err)) return "dismissed";
            console.warn("Unable to create a passkey to link", err);
        }
    }
</script>

<SettingsGroup
    label={$_("native.you.account.signedInWith")}
    note={$_(
        hasOneSignInMethod(linked)
            ? "identity.recoveryEmail.oneMethod"
            : "ui.profileDialog.signin.lead",
    )}>
    {#if linked === undefined}
        <div class="settings-row method"><span class="label">…</span></div>
    {:else}
        {#each methods as method (method.id)}
            <div class="settings-row method">
                <span class="label">{method.label}</span>
                {#if method.value !== ""}<span class="value">{method.value}</span>{/if}
                {#if method.unlinkable}
                    <button
                        type="button"
                        class="unlink"
                        aria-label={`${$_("ui.profileDialog.signin.unlink")} ${method.label}`}
                        onclick={() => unlink(method.id, method.label)}>
                        {$_("ui.profileDialog.signin.unlink")}
                    </button>
                {/if}
            </div>
        {/each}
        {#if canAddPasskey}
            <SettingsAction
                icon="passkey"
                label={$_("ui.profileDialog.signin.addPasskey")}
                onClick={() => void link(AuthProvider.PASSKEY)} />
        {/if}
        <SettingsAction
            icon="ii"
            label={$_("ui.profileDialog.signin.linkIi")}
            onClick={() => void link(AuthProvider.II)} />
        {#if phraseAction !== undefined}
            <SettingsAction
                icon="key"
                label={$_(`ui.recoveryPhrase.${phraseAction}`)}
                onClick={() => (phraseOpen = true)} />
        {/if}
        {#if canAddEmail}
            <SettingsAction
                icon="mail"
                label={$_("identity.recoveryEmail.add")}
                onClick={addEmail} />
        {/if}
    {/if}
</SettingsGroup>

<SettingsGroup>
    <SettingsAction
        icon="warning"
        label={$_("native.you.account.reportIssue")}
        onClick={() => navigate(routeForChatIdentifier("community", BUG_REPORT_CHANNEL))} />
    <SettingsAction
        icon="trash"
        label={$_("danger.deleteAccount")}
        danger
        onClick={() => context.push({ kind: "delete_account" })} />
</SettingsGroup>

<RecoveryEmailSheet
    overlays={context.overlays}
    open={adding}
    email={emailToConfirm}
    onClose={() => (adding = false)}
    onLinked={load} />

{#if phraseOpen}
    <RecoveryPhraseSheet
        open={phraseOpen}
        replacing={phraseAction === "replace"}
        phrase={newPhrase}
        onGenerate={() => void linkPhrase()}
        onClose={closePhrase} />
{/if}

{#key sheetKey}
    {#if signingInAgain !== undefined}
        <SignInAgainSheet
            bind:this={sheet}
            open={sheetOpen}
            title={signingInAgain.title}
            lead={signingInAgain.lead}
            busyLabel={$_("ui.profileDialog.signin.waiting")}
            noSignIn={$_("identity.failure.loginApprover")}
            only={signingInAgain.only}
            sessionsOwn={signingInAgain.only !== undefined}
            onSignedIn={signingInAgain.onSignedIn}
            onClose={() => (sheetOpen = false)} />
    {/if}
{/key}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .method {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 60px;
        padding: 10px 16px;
        box-sizing: border-box;
    }

    .label {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(15px) / 1.2 var(--font-sans);
        overflow-wrap: anywhere;
    }

    .value {
        flex: none;
        max-width: 50%;
        font: var(--weight-medium) text-size(13px) / 1.2 var(--font-sans);
        color: var(--ink-3);
        text-align: end;
    }

    // as SettingsAction's danger label, smaller: it asks to sign in again before anything goes
    .unlink {
        flex: none;
        min-height: var(--touch-target);
        padding: 0 4px;
        border: 0;
        background: none;
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        color: var(--status-danger);
        cursor: pointer;

        &:focus-visible {
            @include focus-ring;
        }
    }
</style>
