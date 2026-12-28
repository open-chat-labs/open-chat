<!-- Confirming the recovery email typed when signing up (logic/auth/recoveryEmail), once the app is
     up: the link is emailed straight away and waited on; once it's followed the address is linked,
     by the passkey sign-in the account was just made with (asked for again only if that can't be
     used), or by signing in again the way this session did, if that wasn't with a passkey. Leaving it for later says what that means first; the profile's sign-in methods offer
     the address again.
     TODO(design): no design for this dialog. -->
<script lang="ts">
    import { currentUserIdStore, type AuthProvider, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import {
        forgetRecoveryEmail,
        recoveryEmailSendable,
        RecoveryEmailLinking,
        rememberRecoveryEmail,
    } from "@src/logic/auth/recoveryEmail.svelte";
    import { getContext, onDestroy, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import SignInAgainDialog from "./SignInAgainDialog.svelte";
    import { SignInAgain } from "./signInAgain.svelte";

    interface Props {
        email: string;
        onClose: () => void;
    }

    let { email, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const userId = currentUserIdStore.value;
    const linking = new RecoveryEmailLinking(
        client,
        () => forgetRecoveryEmail(userId),
        () => forgetRecoveryEmail(userId),
    );
    const stage = $derived(linking.stage.kind);

    // the address being confirmed: the one given, until another is tried in its place
    // svelte-ignore state_referenced_locally
    let address = $state(email);
    // typed in place of an address that couldn't be added
    let another = $state("");

    function tryAnother() {
        if (!recoveryEmailSendable(another)) return;
        address = another.trim();
        another = "";
        rememberRecoveryEmail(userId, address);
        void linking.send(address);
    }

    // the passkey prompt is up, or its sign-in is being checked and linked
    let confirming = $state(false);

    // left for later: what that means is said before the dialog goes
    let deferred = $state(false);

    function close() {
        if (linking.done || deferred) {
            // an address tried and then found to be taken isn't kept either
            if (stage === "taken") forgetRecoveryEmail(userId);
            return onClose();
        }
        // being linked: it stays up to say how that went
        if (stage === "linking" || linking.confirming) return;
        linking.cancel();
        deferred = true;
    }

    async function confirm() {
        confirming = true;
        try {
            if (linking.stage.kind === "confirm" && linking.stage.passkey) {
                await linking.confirmWithPasskey();
            } else {
                await signInAgain();
            }
        } finally {
            confirming = false;
        }
    }

    // a session that didn't sign in with a passkey signs in again the way it did, which links the
    // address. Closing that dialog leaves the address to confirm
    let signingInAgain = $state<{ flow: SignInAgain; only: AuthProvider }>();

    async function signInAgain() {
        const only = await linking.confirmingProvider();
        // or left for later meanwhile
        if (only === undefined || linking.stage.kind !== "confirm") return;
        const flow = new SignInAgain(
            client,
            (key) => interpolateNewUi($_, key),
            async (approver) => {
                const confirmed = await linking.confirm(approver);
                // not this session's sign-in: the user can try again
                if (!confirmed && linking.stage.kind === "confirm") return linking.error;
                signingInAgain = undefined;
            },
            true,
        );
        signingInAgain = { flow, only };
    }

    function closeSignInAgain() {
        signingInAgain?.flow.dispose();
        signingInAgain = undefined;
    }

    onMount(() => void linking.send(email));
    // closed, however: the link is no longer waited for
    onDestroy(() => {
        closeSignInAgain();
        linking.cancel();
    });
</script>

<DialogShell
    title={$_(
        stage === "taken" && !deferred
            ? "identity.recoveryEmail.takenTitle"
            : "identity.recoveryEmail.confirm",
    )}
    width={420}
    height="auto"
    onClose={close}>
    <div class="body">
        {#if deferred}
            <p class="text">{$_("identity.recoveryEmail.notSaved")}</p>
        {:else if stage === "sending"}
            <p class="text">{$_("ui.profileDialog.signin.sending")}</p>
        {:else if linking.stage.kind === "sent"}
            <p class="text">{$_("identity.recoveryEmail.sent", { values: { email: address } })}</p>
            <p class="text">{$_("loginDialog.checkEmail")}</p>
            <span class="code">{linking.stage.code}</span>
        {:else if stage === "linking"}
            <p class="text" aria-live="polite">{$_("identity.recoveryEmail.linking")}</p>
        {:else if stage === "confirm"}
            <p class="text">{$_("identity.recoveryEmail.followed")}</p>
        {:else if stage === "linked"}
            <p class="text">{$_("identity.recoveryEmail.linked")}</p>
        {/if}
        {#if stage === "taken" && !deferred}
            <p class="text">{$_("identity.recoveryEmail.taken")}</p>
            <TextInput
                value={another}
                placeholder={$_("identity.recoveryEmail.another")}
                onInput={(value) => (another = value)} />
        {:else if linking.error !== undefined && !deferred}
            <p class="error" role="alert">{interpolateNewUi($_, linking.error)}</p>
        {/if}
        <div class="actions">
            {#if stage === "taken" && !deferred}
                <Button label={$_("close")} variant="secondary" onClick={close} />
                <Button
                    label={$_("identity.recoveryEmail.tryAnother")}
                    disabled={!recoveryEmailSendable(another)}
                    onClick={tryAnother} />
            {:else if deferred || linking.done}
                <Button label={$_("close")} onClick={onClose} />
            {:else if stage === "idle" || stage === "sent"}
                <Button
                    label={$_("identity.recoveryEmail.later")}
                    variant="secondary"
                    onClick={close} />
                <Button
                    label="ui.authDialog.resendLink"
                    variant={stage === "idle" ? "primary" : "secondary"}
                    onClick={() => void linking.send(address)} />
            {:else if linking.stage.kind === "confirm"}
                <Button
                    label={$_("identity.recoveryEmail.later")}
                    variant="secondary"
                    onClick={close} />
                <Button
                    label={$_(
                        linking.stage.passkey
                            ? "identity.recoveryEmail.confirmWithPasskey"
                            : "loginDialog.signin",
                    )}
                    busy={confirming || linking.confirming}
                    onClick={confirm} />
            {/if}
        </div>
    </div>
</DialogShell>

{#if signingInAgain !== undefined}
    <SignInAgainDialog
        flow={signingInAgain.flow}
        reason={$_("identity.recoveryEmail.followed")}
        only={signingInAgain.only}
        onClose={closeSignInAgain} />
{/if}

<style lang="scss">
    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
    }

    .text {
        margin: 0;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .code {
        font: var(--weight-semibold) var(--text-2xl) / 1.2 var(--font-mono);
        letter-spacing: 0.12em;
        color: var(--ink);
        user-select: all;
    }

    .error {
        margin: 0;
        font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-sans);
        color: var(--status-danger);
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
        margin-block-start: var(--space-4);
    }
</style>
