<script lang="ts">
    import { currentUserIdStore, iconSize, type OpenChat } from "@client";
    import EmailSigninFeedback from "@shared_components/home/EmailSigninFeedback.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import { i18nKey } from "@src/i18n/i18n";
    import { forgetRecoveryEmail, RecoveryEmailLinking } from "@src/logic/auth/recoveryEmail.svelte";
    import { copyEmailCode } from "@src/utils/signin";
    import {
        Body,
        ColourVars,
        Column,
        CommonButton,
        Container,
        Row,
        Subtitle,
    } from "component-lib";
    import { getContext, onDestroy, onMount } from "svelte";
    import EmailCheckOutline from "svelte-material-icons/EmailCheckOutline.svelte";
    import ErrorMessage from "../../ErrorMessage.svelte";
    import FancyLoader from "../../icons/FancyLoader.svelte";

    // Confirming a recovery email in a session signed in with a passkey (logic/auth/recoveryEmail):
    // the link is emailed straight away, and following it is all that's asked. Putting it off is
    // the parent's to answer (onLater): a dismissed sheet has gone, so it says so in another.

    interface Props {
        email: string;
        onLater: () => void;
        onClose: () => void;
    }

    let { email, onLater, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const userId = $currentUserIdStore;
    // forgotten once this is closed, so the sheet stays to say it's confirmed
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

    /** Dismissed: closed if there's nothing left to do, put off otherwise. */
    export function dismiss() {
        // being linked when the sheet went: it carries on, and there's nothing put off to warn of
        if (linking.done || stage === "linking") {
            onClose();
        } else {
            onLater();
        }
    }

    onMount(() => void linking.send(email));
    onDestroy(() => {
        closed = true;
        linking.cancel();
        if (linked) forgetRecoveryEmail(userId);
    });
</script>

<Row crossAxisAlignment={"center"} gap={"md"}>
    <EmailCheckOutline size={$iconSize} color={ColourVars.textPrimary} />
    <Subtitle fontWeight={"bold"}>
        <Translatable resourceKey={i18nKey("identity.recoveryEmail.confirm")} />
    </Subtitle>
</Row>

<Column padding={["lg", "zero"]} gap={"lg"}>
    {#if linking.stage.kind === "sending" || linking.stage.kind === "sent"}
        <Body colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("identity.recoveryEmail.sent", { email })} />
        </Body>
        <EmailSigninFeedback
            code={linking.stage.kind === "sent" ? linking.stage.code : undefined}
            polling={linking.stage.kind === "sent"}
            onCopy={copyEmailCode} />
    {:else if stage === "linking"}
        <Body colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("identity.recoveryEmail.linking")} />
        </Body>
        <div class="loader"><FancyLoader /></div>
    {:else if stage === "confirm"}
        <Body colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("identity.recoveryEmail.followed")} />
        </Body>
    {:else if stage === "linked"}
        <Body colour={"textSecondary"}>
            <Translatable resourceKey={i18nKey("identity.recoveryEmail.linked")} />
        </Body>
    {/if}
    {#if linking.error !== undefined}
        <ErrorMessage><Translatable resourceKey={linking.error} /></ErrorMessage>
    {/if}
</Column>

<Container mainAxisAlignment={"end"} gap={"sm"} crossAxisAlignment={"end"}>
    {#if linking.done}
        <CommonButton mode={"active"} onClick={onClose} size={"small_text"}>
            <Translatable resourceKey={i18nKey("close")}></Translatable>
        </CommonButton>
    {:else if stage !== "linking"}
        <CommonButton onClick={dismiss} size={"small_text"}>
            <Translatable resourceKey={i18nKey("identity.recoveryEmail.later")}></Translatable>
        </CommonButton>
        {#if stage === "idle" || stage === "sent"}
            <CommonButton
                mode={stage === "idle" ? "active" : "default"}
                onClick={() => void linking.send(email)}
                size={"small_text"}>
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.sendAgain")}></Translatable>
            </CommonButton>
        {:else if stage === "confirm"}
            <CommonButton
                mode={"active"}
                disabled={linking.confirming}
                loading={linking.confirming}
                onClick={() => void linking.confirmWithPasskey()}
                size={"small_text"}>
                <Translatable resourceKey={i18nKey("identity.recoveryEmail.confirmWithPasskey")}
                ></Translatable>
            </CommonButton>
        {/if}
    {/if}
</Container>

<style lang="scss">
    .loader {
        width: 48px;
        margin: 0 auto;
    }
</style>
