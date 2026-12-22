<!-- The composer's "+" → Meme fighter (native plan 08, design notes §3.4), pushed over the chat or
     thread: the Meme Fighter maker in a frame, as the web's (startMemeMaker: only the maker's
     origin, in its own frame, is listened to), in the theme's surface, ink and accent. Once a meme
     is made it shows, to send or to start again from. It's sent at once, as the web's is and as a
     poll is (#10376: a meme isn't something a draft holds), at the size it shows at, replying to
     what the draft replies to, and the screen goes back to the chat with the attach panel closed.
     The design's own templates and editor aren't built: the app has no templates (the library's
     MemeFighterDialog renders ones it doesn't have). Declined (the chat's rules), it stays;
     refused, it stays and says so. -->
<script lang="ts">
    import type { MessageContext, OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { memeFighterContent, memeMakerStyle, startMemeMaker } from "@src/utils/memeFighter";
    import { getContext, onDestroy } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../app/screens";
    import { builderHost } from "./builderHost";

    type Props = { messageContext: MessageContext; context: ScreenContext };

    let { messageContext, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    // the composer that opened it, told once the meme's gone (its attach panel goes too)
    const host = builderHost();

    let memeUrl = $state<string>();
    let iframe = $state<HTMLIFrameElement>();
    let img = $state<HTMLImageElement>();
    let busy = $state(false);
    let stopListening: (() => void) | undefined;

    const style = memeMakerStyle((name) =>
        getComputedStyle(document.documentElement).getPropertyValue(name),
    );

    function stopMaker() {
        stopListening?.();
        stopListening = undefined;
    }

    onDestroy(stopMaker);

    // the maker loads into the frame as it's shown, and again after starting again
    $effect(() => {
        const frame = iframe;
        if (!frame) return;
        stopMaker();
        stopListening = startMemeMaker(frame, style, (url) => (memeUrl = url));
    });

    function startAgain() {
        memeUrl = undefined;
    }

    async function send() {
        if (memeUrl === undefined || img === undefined || busy) return;
        busy = true;
        const outcome = await client.sendContent(
            messageContext,
            memeFighterContent(memeUrl, img.getBoundingClientRect()),
        );
        busy = false;
        if (outcome.kind === "posted") {
            host?.done();
            context.back?.();
        } else if (outcome.kind !== "rules_declined" && outcome.kind !== "pin_cancelled") {
            context.toast($_("native.builders.meme.failed"));
        }
    }
</script>

<div class="builder" role="region" aria-label={$_("native.builders.meme.title")}>
    <NativePageHeader title={$_("native.builders.meme.title")} onBack={context.back} />

    <div class="maker">
        {#if memeUrl !== undefined}
            <img
                bind:this={img}
                class="meme"
                src={memeUrl}
                alt={$_("native.builders.meme.yourMeme")}
            />
        {:else}
            <iframe bind:this={iframe} title={$_("native.builders.meme.maker")}></iframe>
        {/if}
    </div>

    {#if memeUrl !== undefined}
        <div class="foot">
            <Button
                label={$_("native.builders.meme.startAgain")}
                variant="secondary"
                size="lg"
                fullWidth
                disabled={busy}
                onClick={startAgain}
            />
            <Button
                label={$_("native.builders.meme.send")}
                icon="send"
                size="lg"
                fullWidth
                {busy}
                onClick={send}
            />
        </div>
    {/if}
</div>

<style lang="scss">
    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .maker {
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    iframe {
        width: 100%;
        height: 100%;
        border: none;
        border-radius: var(--radius-lg);
        background: var(--surface-1);
    }

    .meme {
        max-width: 100%;
        max-height: 100%;
        border-radius: var(--radius-lg);
    }

    .foot {
        flex: none;
        display: flex;
        gap: var(--space-10);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
