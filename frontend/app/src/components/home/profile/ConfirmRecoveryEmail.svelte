<script lang="ts">
    import { currentUserIdStore, iconSize, type OpenChat } from "@client";
    import EmailSigninFeedback from "@shared_components/home/EmailSigninFeedback.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import { forgetRecoveryEmail, RecoveryEmailLinking } from "@src/logic/auth/recoveryEmail.svelte";
    import { getContext, onDestroy, onMount } from "svelte";
    import EmailCheckOutline from "svelte-material-icons/EmailCheckOutline.svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import { copyEmailCode } from "../../../utils/signin";
    import AlertBox from "../../AlertBox.svelte";
    import Button from "../../Button.svelte";
    import ButtonGroup from "../../ButtonGroup.svelte";
    import ErrorMessage from "../../ErrorMessage.svelte";
    import FancyLoader from "../../icons/FancyLoader.svelte";

    // Confirming a recovery email in a session signed in with a passkey (logic/auth/recoveryEmail):
    // the link is emailed straight away, and following it is all that's asked. Putting it off says
    // what that leaves undone.

    interface Props {
        email: string;
        onClose: () => void;
    }

    let { email, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const userId = $currentUserIdStore;
    // forgotten once this is closed, so the dialog stays to say it's confirmed
    let linked = false;
    let closed = false;
    // linked, or found to be another account's: either way the address is done with
    const settled = () => {
        linked = true;
        // settled after this was closed: nothing is left to say it
        if (closed) forgetRecoveryEmail(userId);
    };
    const linking = new RecoveryEmailLinking(client, settled, settled);
    const stage = $derived(linking.stage.kind);
    // putting it off was asked for
    let later = $state(false);
    const warn = $derived(later && !linking.done);

    /** Dismissed: a confirmation put off says what that leaves undone before it closes. */
    export function dismiss() {
        if (later || linking.done) {
            onClose();
        } else if (stage !== "linking") {
            later = true;
        }
    }

    onMount(() => void linking.send(email));
    onDestroy(() => {
        closed = true;
        linking.cancel();
        if (linked) forgetRecoveryEmail(userId);
    });
</script>

<div class="header">
    <EmailCheckOutline size={$iconSize} color={"var(--txt)"} />
    <div class="title">
        <Translatable resourceKey={i18nKey("identity.recoveryEmail.confirm")} />
    </div>
</div>

<div class="body">
    {#if warn}
        <AlertBox>
            <p class="info">
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.notSaved")} />
            </p>
        </AlertBox>
    {:else}
        {#if linking.stage.kind === "sending" || linking.stage.kind === "sent"}
            <p class="info">
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.sent", { email })} />
            </p>
            <EmailSigninFeedback
                code={linking.stage.kind === "sent" ? linking.stage.code : undefined}
                polling={linking.stage.kind === "sent"}
                onCopy={copyEmailCode} />
        {:else if stage === "linking"}
            <p class="info">
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.linking")} />
            </p>
            <div class="loader"><FancyLoader /></div>
        {:else if stage === "confirm"}
            <p class="info">
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.followed")} />
            </p>
        {:else if stage === "linked"}
            <p class="info">
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.linked")} />
            </p>
        {/if}
        {#if linking.error !== undefined}
            <ErrorMessage><Translatable resourceKey={linking.error} /></ErrorMessage>
        {/if}
    {/if}
</div>

<div class="footer">
    <ButtonGroup>
        {#if warn || linking.done}
            <Button onClick={onClose}><Translatable resourceKey={i18nKey("close")} /></Button>
        {:else if stage !== "linking"}
            <Button secondary onClick={dismiss}
                ><Translatable resourceKey={i18nKey("identity.recoveryEmail.later")} /></Button>
            {#if stage === "idle" || stage === "sent"}
                <Button secondary={stage === "sent"} onClick={() => void linking.send(email)}
                    ><Translatable resourceKey={i18nKey("identity.recoveryEmail.sendAgain")} /></Button>
            {:else if stage === "confirm"}
                <Button
                    loading={linking.confirming}
                    disabled={linking.confirming}
                    onClick={() => void linking.confirmWithPasskey()}
                    ><Translatable
                        resourceKey={i18nKey("identity.recoveryEmail.confirmWithPasskey")} /></Button>
            {/if}
        {/if}
    </ButtonGroup>
</div>

<style lang="scss">
    .header {
        @include font(bold, normal, fs-130, 29);
        display: flex;
        align-items: center;
        gap: $sp3;
    }

    .body,
    .header {
        margin-bottom: $sp5;
    }

    .info {
        margin-bottom: $sp4;
    }

    .loader {
        width: 48px;
        margin: 0 auto;
    }
</style>
