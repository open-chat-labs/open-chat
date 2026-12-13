<!-- A bot command's arguments, asked for when what was typed after its name isn't enough: the fields
     both new trees ask with (CommandArgs), in a dialog. Send runs it (CommandPicker.submit),
     Cancel or closing drops it (CommandPicker.cancel); either way the form closes
     (CommandPicker.form).
     TODO(design): the design has no bot command dialog. -->
<script lang="ts">
    import {
        type BotCommandResult,
        type FlattenedCommand,
        type MessageContext,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import CommandArgs from "@src/core/bots/CommandArgs.svelte";
    import type { CommandPicker } from "@src/logic/bots/commandPicker.svelte";
    import { now } from "@src/stores/time";
    import { _ } from "svelte-i18n";

    interface Props {
        picker: CommandPicker;
        command: FlattenedCommand;
        context: MessageContext;
        me: string;
        /** Who a user parameter's user is, by id. */
        userName: (userId: string) => string;
        /** It's running: `result` settles with how that went. */
        onSent: (result: Promise<BotCommandResult>) => void;
    }

    let { picker, command, context, me, userName, onSent }: Props = $props();

    // the future-only dates that have passed: Send waits (the picker checks too)
    const past = $derived(picker.pastDates($now));

    let sending = $state(false);

    function send() {
        if (sending) return;
        const result = picker.submit(context);
        if (result === undefined) return;
        sending = true;
        onSent(result);
    }

    function cancel() {
        picker.cancel();
    }
</script>

<DialogShell title={`/${command.name}`} width={460} height="auto" onClose={cancel}>
    <form
        class="body"
        onsubmit={(e) => {
            e.preventDefault();
            send();
        }}>
        <CommandArgs {picker} {command} {me} {userName} />
        <div class="actions">
            <Button label={$_("cancel")} variant="secondary" onClick={cancel} />
            <Button label={$_("send")} disabled={!picker.valid || past.length > 0 || sending} onClick={send} />
        </div>
    </form>
</DialogShell>

<style lang="scss">
    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
