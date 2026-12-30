<!-- A new recovery phrase (native design notes §3.11): what it's for, with "Generate", which the
     host confirms and links it for; then, opened again with the `phrase` it linked, its 12 words
     with a Copy button, shown this once. They're never stored. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import PhraseBoxes from "@openchat/ui/src/lib/components/PhraseBoxes.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        open: boolean;
        replacing: boolean;
        /** The words, once they're linked. */
        phrase?: string;
        onGenerate: () => void;
        onClose: () => void;
    };
    let { open, replacing, phrase, onGenerate, onClose }: Props = $props();
</script>

<BottomSheet
    {open}
    {onClose}
    title={phrase === undefined
        ? $_("ui.recoveryPhrase.name")
        : $_("ui.profileDialog.signin.linked", {
              values: { method: $_("ui.recoveryPhrase.name") },
          })}>
    <div class="body">
        {#if phrase === undefined}
            <p>{$_("ui.recoveryPhrase.about")}</p>
            {#if replacing}<p>{$_("ui.recoveryPhrase.aboutReplace")}</p>{/if}
            <p>{$_("ui.recoveryPhrase.next")}</p>
            <Button
                label={$_("ui.recoveryPhrase.generate")}
                icon="key"
                size="lg"
                fullWidth
                onClick={onGenerate} />
        {:else}
            <p>{$_("ui.recoveryPhrase.warning")}</p>
            <PhraseBoxes value={phrase} label="ui.recoveryPhrase.name" size="lg" readonly />
            <div class="copy">
                <CopyButton value={phrase} variant="text" label="ui.recoveryPhrase.copy" />
            </div>
            <p class="strong">{$_("ui.recoveryPhrase.once")}</p>
            <Button
                label={$_("ui.recoveryPhrase.saved")}
                size="lg"
                fullWidth
                onClick={onClose} />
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
</style>
