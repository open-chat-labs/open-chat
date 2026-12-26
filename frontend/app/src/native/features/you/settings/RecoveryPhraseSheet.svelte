<!-- A new recovery phrase (native design notes §3.11): what it's for, then, once asked for, its 12
     words with a Copy button, shown this once. "I've saved my phrase" goes on to confirm and link
     it. The words live only in this component while it's mounted: they're never stored. -->
<script lang="ts">
    import { generateRecoveryPhrase } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { _ } from "svelte-i18n";

    type Props = { open: boolean; replacing: boolean; onSaved: (phrase: string) => void; onClose: () => void };
    let { open, replacing, onSaved, onClose }: Props = $props();

    let phrase = $state<string>();
</script>

<BottomSheet {open} {onClose} title={$_("ui.recoveryPhrase.name")}>
    <div class="body">
        {#if phrase === undefined}
            <p>{$_("ui.recoveryPhrase.about")}</p>
            {#if replacing}<p>{$_("ui.recoveryPhrase.aboutReplace")}</p>{/if}
            <Button
                label={$_("ui.recoveryPhrase.generate")}
                icon="key"
                size="lg"
                fullWidth
                onClick={() => (phrase = generateRecoveryPhrase())} />
        {:else}
            <p>{$_("ui.recoveryPhrase.warning")}</p>
            <div class="words">
                {#each phrase.split(" ") as word, i (i)}
                    <span class="word"><span class="n">{i + 1}</span>{word}</span>
                {/each}
            </div>
            <div class="copy">
                <CopyButton value={phrase} variant="text" label="ui.recoveryPhrase.copy" />
            </div>
            <p class="strong">{$_("ui.recoveryPhrase.once")}</p>
            <p>{$_("ui.recoveryPhrase.next")}</p>
            <Button
                label={$_("ui.recoveryPhrase.saved")}
                size="lg"
                fullWidth
                onClick={() => phrase !== undefined && onSaved(phrase)} />
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    p {
        margin: 0;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    .strong {
        font-weight: var(--weight-semibold);
        color: var(--ink);
    }

    .copy {
        align-self: center;
    }

    .words {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: var(--space-8);
        color: var(--ink);
    }

    .word {
        display: flex;
        gap: var(--space-6);
        padding: var(--space-12) var(--space-10);
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        font: var(--weight-semibold) text-size(14px) / 1 var(--font-sans);
    }

    .n {
        color: var(--ink-4);
    }
</style>
