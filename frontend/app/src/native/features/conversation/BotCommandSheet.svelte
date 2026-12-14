<!-- A bot command's arguments, asked for when what was typed after its name isn't enough: the fields
     both new trees ask with (CommandArgs) in a sheet, as the web's BotCommandDialog. Send runs it
     (CommandPicker.submit), closing drops it (CommandPicker.cancel); either way the form closes
     (CommandPicker.form).
     TODO(design): the design has no bot command form; a picker sheet (notes §1). -->
<script lang="ts">
    import type { BotCommandResult } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import CommandArgs from "@src/core/bots/CommandArgs.svelte";
    import type { CommandForm, CommandPicker } from "@src/logic/bots/commandPicker.svelte";
    import { now } from "@src/stores/time";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";

    type Props = {
        /** The sheet is open while its form is (picker.form). */
        picker: CommandPicker;
        me: string;
        /** Who a user parameter's user is, by id. */
        userName: (userId: string) => string;
        /** It's running: `result` settles with how that went. */
        onSent: (result: Promise<BotCommandResult>) => void;
    };

    let { picker, me, userName, onSent }: Props = $props();

    const form = $derived(picker.form);
    // its name stays while the sheet slides away
    let lastShown: CommandForm | undefined;
    const shown = $derived.by(() => {
        if (form !== undefined) lastShown = form;
        return lastShown;
    });

    // Send waits for the arguments, and for a future-only date that has passed (the picker checks too)
    const ready = $derived(picker.valid && picker.pastDates($now).length === 0);

    function send() {
        if (form === undefined) return;
        const result = picker.submit(form.context);
        if (result !== undefined) onSent(result);
    }
</script>

<BottomSheet
    open={form !== undefined}
    onClose={() => picker.cancel()}
    title={shown === undefined ? "" : `/${shown.command.name}`}
    height="86%"
    keyboard={softKeyboard.covering}>
    <form
        class="body"
        onsubmit={(e) => {
            e.preventDefault();
            send();
        }}>
        {#if shown !== undefined}
            {#key shown}
                <CommandArgs {picker} command={shown.command} {me} {userName} />
            {/key}
        {/if}
    </form>
    <div class="foot">
        <Button label={$_("send")} size="lg" fullWidth disabled={!ready} onClick={send} />
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        --arg-min-h: 48px;
        --arg-radius: 14px;
        --arg-bg: var(--overlay-1);
        --arg-text: #{text-size(15px)};
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .foot {
        flex: none;
        padding: var(--space-10) var(--space-16) var(--space-12);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
