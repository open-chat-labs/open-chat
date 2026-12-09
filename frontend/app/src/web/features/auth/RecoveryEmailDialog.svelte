<!-- Confirming the recovery email typed when signing up (logic/auth/recoveryEmail), once the app is
     up: the link is emailed straight away and waited on; once it's followed, the passkey the
     account was just made with confirms it, which links it. Closing gives it up; the profile's
     sign-in methods offer the address again.
     TODO(design): no design for this dialog. -->
<script lang="ts">
    import { currentUserIdStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { forgetRecoveryEmail, RecoveryEmailLinking } from "@src/logic/auth/recoveryEmail.svelte";
    import { getContext, onDestroy, onMount } from "svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        email: string;
        onClose: () => void;
    }

    let { email, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const userId = currentUserIdStore.value;
    const linking = new RecoveryEmailLinking(client, () => forgetRecoveryEmail(userId));
    const stage = $derived(linking.stage.kind);

    // the passkey prompt is up, or its sign-in is being checked and linked
    let confirming = $state(false);

    async function confirm() {
        confirming = true;
        try {
            await linking.confirmWithPasskey();
        } finally {
            confirming = false;
        }
    }

    onMount(() => void linking.send(email));
    // closed, however: the link is no longer waited for
    onDestroy(() => linking.cancel());
</script>

<DialogShell title={$_("identity.recoveryEmail.confirm")} width={420} height="auto" {onClose}>
    <div class="body">
        {#if stage === "sending"}
            <p class="text">{$_("ui.profileDialog.signin.sending")}</p>
        {:else if linking.stage.kind === "sent"}
            <p class="text">{$_("identity.recoveryEmail.sent", { values: { email } })}</p>
            <p class="text">{$_("loginDialog.checkEmail")}</p>
            <span class="code">{linking.stage.code}</span>
        {:else if stage === "confirm"}
            <p class="text">{$_("identity.recoveryEmail.followed")}</p>
        {:else if stage === "linked"}
            <p class="text">{$_("identity.recoveryEmail.linked")}</p>
        {/if}
        {#if linking.error !== undefined}
            <p class="error" role="alert">{interpolateNewUi($_, linking.error)}</p>
        {/if}
        <div class="actions">
            {#if stage === "idle" || stage === "sent"}
                <Button
                    label="ui.authDialog.resendLink"
                    variant={stage === "idle" ? "primary" : "secondary"}
                    onClick={() => void linking.send(email)} />
            {:else if stage === "confirm"}
                <Button
                    label={$_("identity.recoveryEmail.confirmWithPasskey")}
                    busy={confirming}
                    onClick={confirm} />
            {:else if stage === "linked"}
                <Button label={$_("close")} onClick={onClose} />
            {/if}
        </div>
    </div>
</DialogShell>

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
        margin-block-start: var(--space-4);
    }
</style>
