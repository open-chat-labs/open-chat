<!-- A builder from the conversation's attach panel (native plan 08, design notes §3.4), pushed over
     the chat or thread it's for: each builder is its own component. Those not built yet stand in as
     a placeholder. -->
<script lang="ts">
    import { untrack } from "svelte";
    import type { NativeScreen } from "../../router/locations";
    import Placeholder from "../app/Placeholder.svelte";
    import type { ScreenProps } from "../app/screens";
    import PollBuilder from "./PollBuilder.svelte";
    import PrizeBuilder from "./PrizeBuilder.svelte";
    import SendCryptoBuilder from "./SendCryptoBuilder.svelte";
    import SwapOfferBuilder from "./SwapOfferBuilder.svelte";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "builder" }>> = $props();

    // the builder and where it goes as it opened: it keeps them while it slides out
    const builder = untrack(() => screen.builder);
    const messageContext = untrack(() => screen.messageContext);
    const editing = untrack(() => screen.editing);
    const defaultReceiver = untrack(() => screen.defaultReceiver);
</script>

{#if builder === "poll"}
    <PollBuilder {messageContext} {context} />
{:else if builder === "prize"}
    <PrizeBuilder {messageContext} {context} {editing} />
{:else if builder === "swap"}
    <SwapOfferBuilder {messageContext} {context} {editing} />
{:else if builder === "crypto"}
    <SendCryptoBuilder {messageContext} {context} {editing} {defaultReceiver} />
{:else}
    <Placeholder title={builder} detail="" root={false} back={context.back} links={[]} />
{/if}
