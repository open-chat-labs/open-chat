<!-- Setting a reminder about a message (from its long-press menu), as the web's reminder dialog:
     a preset time (in 20 minutes, 1 or 3 hours, tomorrow or next week at 9am) or one the user picks
     with the platform's date and time picker, an optional note, when it will go off, and Create.
     When it goes off and setting it are the web's (logic/conversation/reminderSet).
     TODO(design): the design has no reminder sheet; a picker sheet (notes §1) with the old words. -->
<script lang="ts">
    import { REMINDER_PRESETS, reminderPresetText, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import {
        earliestReminder,
        reminderAt,
        type ReminderWhen,
    } from "@src/logic/conversation/reminderSet";
    import { now } from "@src/stores/time";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";

    type Props = {
        open: boolean;
        onClose: () => void;
        /** Set it, to go off at `remindAt` (ms), with the note; the sheet asks to close next. */
        onCreate: (remindAt: number, note: string) => void;
    };

    let { open, onClose, onCreate }: Props = $props();

    const client = getContext<OpenChat>("client");

    let when = $state<ReminderWhen>("twentyMinutes");
    // the custom time, as the date and time field holds it (local time)
    let custom = $state("");
    let note = $state("");

    // a new opening starts afresh
    $effect.pre(() => {
        if (!open) return;
        when = "twentyMinutes";
        custom = "";
        note = "";
    });

    const choices: ReminderWhen[] = [...REMINDER_PRESETS, "custom"];
    const remindAt = $derived(reminderAt(when, custom, $now));
    const valid = $derived(remindAt !== undefined && remindAt > $now);

    function label(choice: ReminderWhen): string {
        return choice === "custom"
            ? $_("reminders.custom")
            : interpolateNewUi($_, reminderPresetText(choice));
    }

    // the time the sheet says it will go off, as the web's
    function create() {
        if (!valid || remindAt === undefined) return;
        onCreate(remindAt, note);
        onClose();
    }
</script>

<BottomSheet
    {open}
    {onClose}
    title={$_("reminders.title")}
    height="86%"
    keyboard={softKeyboard.covering}>
    <div class="body">
        <div class="choices" role="radiogroup" aria-label={$_("reminders.menu")}>
            {#each choices as choice (choice)}
                <button
                    type="button"
                    class="choice"
                    class:on={when === choice}
                    role="radio"
                    aria-checked={when === choice}
                    onclick={() => (when = choice)}>
                    <span class="text">{label(choice)}</span>
                    <span class="dot" aria-hidden="true"></span>
                </button>
            {/each}
        </div>
        {#if when === "custom"}
            <input
                class="field"
                type="datetime-local"
                min={earliestReminder($now)}
                aria-label={$_("reminders.customPlaceholder")}
                bind:value={custom} />
        {/if}
        <textarea
            class="field note"
            rows="3"
            maxlength="1000"
            placeholder={$_("reminders.notePlaceholder")}
            aria-label={`${$_("reminders.note")} (${$_("reminders.optional")})`}
            bind:value={note}></textarea>
        {#if remindAt !== undefined}
            <p class="when">
                {$_("reminders.remindAt", {
                    values: { datetime: client.toDatetimeString(new Date(remindAt)) },
                })}
            </p>
        {/if}
    </div>
    <div class="foot">
        <Button
            label={$_("reminders.create")}
            size="lg"
            fullWidth
            disabled={!valid}
            onClick={create} />
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    // picker rows, 6px apart (notes §1 Spacing), as the report sheet's
    .choices {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .choice {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 52px;
        padding: var(--space-8) var(--space-14);
        border: 0;
        border-radius: 14px;
        background: var(--overlay-1);
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active {
            background: var(--overlay-2);
        }

        &:focus-visible {
            @include focus-ring;
        }

        &.on {
            background: color-mix(in oklch, var(--accent) 14%, transparent);
        }
    }

    .text {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(14.5px) / 1.35 var(--font-sans);
    }

    // a radio: a ring, filled once picked
    .dot {
        flex: none;
        width: 22px;
        height: 22px;
        box-sizing: border-box;
        border-radius: var(--radius-circle);
        border: 2px solid var(--overlay-3);

        .on & {
            border: 6px solid var(--accent);
        }
    }

    .field {
        box-sizing: border-box;
        width: 100%;
        min-height: 48px;
        padding: var(--space-12) var(--space-14);
        border: 0;
        border-radius: 14px;
        background: var(--overlay-1);
        color: var(--ink);
        font: var(--weight-regular) text-size(15px) / 1.4 var(--font-sans);
        color-scheme: light dark;

        &::placeholder {
            color: var(--ink-4);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .note {
        resize: none;
    }

    .when {
        margin: 0;
        padding: 0 var(--space-4);
        font: var(--weight-regular) text-size(13px) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    .foot {
        flex: none;
        padding: var(--space-10) var(--space-16) var(--space-12);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
