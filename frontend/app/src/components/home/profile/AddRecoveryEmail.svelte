<script lang="ts">
    import type { OpenChat } from "@client";
    import { getContext, onMount } from "svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import Overlay from "../../Overlay.svelte";
    import ConfirmRecoveryEmail from "./ConfirmRecoveryEmail.svelte";
    import LinkAccounts from "./LinkAccounts.svelte";
    import LinkAccountsModal from "./LinkAccountsModal.svelte";

    // Adding a recovery email (logic/auth/recoveryEmail). With an address, the one typed when
    // signing up, in a session signed in with a passkey: the link is emailed straight away and
    // following it is all that's asked. Otherwise the person picks what to add and signs in again.

    interface Props {
        email?: string;
        onClose: () => void;
    }

    let { email: givenEmail, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    // as it was when opened: it's forgotten once confirmed, while this is still up
    const email = givenEmail;
    // which dialog: not known until the session's sign-in has been looked at
    let passkeySession = $state<boolean>();
    let confirmView = $state<ConfirmRecoveryEmail>();

    onMount(async () => {
        if (email === undefined) {
            passkeySession = false;
            return;
        }
        try {
            passkeySession = (await client.sessionPasskeySignIn()) !== undefined;
        } catch {
            passkeySession = false;
        }
    });

    // a confirmation put off says what that leaves undone before it closes
    function dismiss() {
        if (confirmView != null) {
            confirmView.dismiss();
        } else {
            onClose();
        }
    }
</script>

{#if passkeySession !== undefined}
    <!-- the confirmation closes by its own buttons, so putting it off always says what that means:
         an overlay dismissed has already gone -->
    <Overlay dismissible={!(passkeySession && email !== undefined)} onClose={dismiss}>
        <LinkAccountsModal onClose={dismiss}>
            {#if passkeySession && email !== undefined}
                <ConfirmRecoveryEmail bind:this={confirmView} {email} {onClose} />
            {:else}
                <LinkAccounts
                    explanations={[i18nKey("identity.recoveryEmail.explain")]}
                    iiPrincipal={undefined}
                    linkInternetIdentity={false}
                    recoveryEmail={email}
                    onProceed={onClose}
                    {onClose} />
            {/if}
        </LinkAccountsModal>
    </Overlay>
{/if}
