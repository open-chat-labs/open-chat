<!-- Deleting a group, channel or community from its details: a sheet that says what goes, takes
     its name typed out (as the web's delete dialog, DeleteGroupDialog), and arms Delete only once
     it matches (deleteByName). The host sends the delete, with its Undo, as before.
     TODO(design): the design has no delete confirmation that asks for the name; a sheet (notes §1)
     with a field, as Report's. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import { nameTyped } from "@openchat/ui/src/lib/typedName";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import { deleteIfNamed } from "./deleteByName";

    type Props = {
        open: boolean;
        /** The group's, channel's or community's name, to be typed. */
        name: string;
        /** What goes with it, translated. */
        message: string;
        onClose: () => void;
        /** Sends the delete; called only once the name matches. */
        onDelete: () => void;
    };

    let { open, name, message, onClose, onDelete }: Props = $props();

    let typed = $state("");
    const armed = $derived(nameTyped(typed, name));

    // a new opening starts afresh
    $effect.pre(() => {
        if (open) typed = "";
    });

    function confirm() {
        deleteIfNamed(typed, name, () => {
            onClose();
            onDelete();
        });
    }
</script>

<BottomSheet
    {open}
    {onClose}
    title={$_("native.communityDetails.deleteTitle", { values: { name } })}
    keyboard={softKeyboard.covering}>
    <div class="body">
        <p class="message">{message}</p>
        <TextInput
            value={typed}
            label={$_("native.details.typeName")}
            placeholder={name}
            onInput={(value) => (typed = value)} />
    </div>
    <div class="foot">
        <Button
            label={$_("native.communityDetails.deleteConfirm")}
            variant="danger"
            icon="trash"
            size="lg"
            fullWidth
            disabled={!armed}
            onClick={confirm} />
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

    .message {
        margin: 0;
        font: var(--weight-regular) text-size(14.5px) / 1.45 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;
    }

    .foot {
        padding: var(--space-10) var(--space-16) calc(var(--safe-bottom) + 12px);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
