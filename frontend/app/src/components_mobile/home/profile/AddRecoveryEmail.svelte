<script lang="ts">
    import { iconSize, type OpenChat } from "@client";
    import Translatable from "@shared_components/Translatable.svelte";
    import { i18nKey } from "@src/i18n/i18n";
    import {
        Body,
        ColourVars,
        Column,
        CommonButton,
        Container,
        Row,
        Subtitle,
    } from "component-lib";
    import { getContext, onMount } from "svelte";
    import EmailCheckOutline from "svelte-material-icons/EmailCheckOutline.svelte";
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
    // which sheet: not known until the session's sign-in has been looked at
    let passkeySession = $state<boolean>();
    let confirmView = $state<ConfirmRecoveryEmail>();
    // the confirmation was put off: a sheet of its own says what that leaves undone
    let putOff = $state(false);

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

    function dismiss() {
        if (confirmView != null) {
            confirmView.dismiss();
        } else {
            onClose();
        }
    }
</script>

{#if putOff}
    <LinkAccountsModal {onClose}>
        <Row crossAxisAlignment={"center"} gap={"md"}>
            <EmailCheckOutline size={$iconSize} color={ColourVars.textPrimary} />
            <Subtitle fontWeight={"bold"}>
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.confirm")} />
            </Subtitle>
        </Row>
        <Column padding={["lg", "zero"]}>
            <Body colour={"textSecondary"}>
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.notSaved")} />
            </Body>
        </Column>
        <Container mainAxisAlignment={"end"} gap={"sm"} crossAxisAlignment={"end"}>
            <CommonButton mode={"active"} onClick={onClose} size={"small_text"}>
                <Translatable resourceKey={i18nKey("close")}></Translatable>
            </CommonButton>
        </Container>
    </LinkAccountsModal>
{:else if passkeySession !== undefined}
    <LinkAccountsModal onClose={dismiss}>
        {#if passkeySession && email !== undefined}
            <ConfirmRecoveryEmail
                bind:this={confirmView}
                {email}
                onLater={() => (putOff = true)}
                {onClose} />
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
{/if}
