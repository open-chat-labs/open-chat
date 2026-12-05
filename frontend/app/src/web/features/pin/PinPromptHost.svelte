<!-- One waiting PIN request (pinNumberResolverStore), answered once (PinAnswer). AppScreen keys it
     by the request, so each request starts fresh. "I've forgotten my pin" swaps the prompt for
     signing in again and choosing a new PIN (ForgotPinDialogs), which answers the request; closing
     that goes back to the prompt, still waiting. -->
<script lang="ts">
    import { type OpenChat, type ResourceKey } from "@client";
    import type { PinNumberResolver } from "@shared";
    import { interpolateNewUi } from "@i18n/i18n";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { ForgotPin } from "./forgotPin.svelte";
    import ForgotPinDialogs from "./ForgotPinDialogs.svelte";
    import PinDialog from "./PinDialog.svelte";
    import { PinAnswer } from "@src/logic/composer/sendPrompts";

    let { request }: { request: PinNumberResolver } = $props();

    const client = getContext<OpenChat>("client");
    const answer = new PinAnswer(untrack(() => request));
    const translate = (key: ResourceKey) => interpolateNewUi($_, key);

    let forgot = $state<ForgotPin | undefined>();

    function openForgot() {
        forgot = new ForgotPin(client, translate);
    }

    function closeForgot() {
        forgot?.dispose();
        forgot = undefined;
    }

    // going away mid-way (signed out, or a new request) stops waiting on an emailed link
    onDestroy(() => forgot?.dispose());
</script>

{#if forgot === undefined}
    <PinDialog
        onEnter={(pin) => answer.enter(pin)}
        onClose={() => answer.close()}
        onForgot={openForgot} />
{:else}
    <ForgotPinDialogs flow={forgot} onSaved={(pin) => answer.enter(pin)} onClose={closeForgot} />
{/if}
