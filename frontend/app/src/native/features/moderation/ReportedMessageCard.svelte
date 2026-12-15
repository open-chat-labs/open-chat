<!-- The older reported message card in the moderation channel (`reported_message_content`), drawn
     in the conversation through MessageGroup's `customContent` (#11014): the web card's on the
     shared logic (logic/moderation's reportedMessage). One of the message's reports at a time
     (who, when, why, their notes), a numbered button for each, and how many of all its reports
     these are.
     TODO(design): the design has no reported message card; the web card's layout and words. -->
<script lang="ts">
    import { allUsersStore, type OpenChat, type ReportedMessageContent } from "@client";
    import Markdown from "@src/core/Markdown.svelte";
    import { reportedMessageText, reportHasNotes } from "@src/logic/moderation/reportedMessage";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        content: ReportedMessageContent;
    }

    let { content }: Props = $props();

    const client = getContext<OpenChat>("client");

    let index = $state(0);
    const report = $derived(content.reports[index]);
    const message = $derived(
        report === undefined
            ? undefined
            : reportedMessageText(report, {
                  username: (id) => $allUsersStore.get(id)?.username,
                  datetime: (date) => client.toDatetimeString(date),
                  translate: $_,
              }),
    );
</script>

<section class="reported">
    {#if report !== undefined && message !== undefined}
        <div class="msg"><Markdown text={message} /></div>
        {#if reportHasNotes(report)}
            <span class="label">{$_("report.notes")}</span>
            <p class="notes">{report.notes}</p>
        {/if}
    {/if}
    <div class="selectors" role="group">
        {#each content.reports as r, i (i)}
            <button
                type="button"
                class="selector"
                class:selected={report === r}
                aria-pressed={report === r}
                onclick={() => (index = i)}>
                {i + 1}
            </button>
        {/each}
    </div>
    <p class="smallprint">
        {$_("report.showing", {
            values: { count: content.reports.length, total: content.total.toLocaleString() },
        })}
    </p>
</section>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .reported {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
        padding: var(--space-12) var(--space-14);
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink);
        overflow-wrap: anywhere;
    }

    .label {
        font: var(--weight-semibold) text-size(11px) / 1.4 var(--font-sans);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-4);
    }

    .notes {
        margin: 0;
        padding: var(--space-8) var(--space-12);
        border-radius: 12px;
        background: var(--surface-2);
        white-space: pre-wrap;
        color: var(--ink-2);
    }

    .selectors {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-8);
    }

    // a touch target's size (notes §2)
    .selector {
        min-width: 36px;
        height: 36px;
        padding: 0 var(--space-8);
        border: none;
        border-radius: var(--radius-pill);
        background: var(--overlay-1);
        color: var(--ink);
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }

        &.selected {
            background: var(--accent);
            color: var(--on-accent);
        }
    }

    .smallprint {
        margin: 0;
        font-size: text-size(12px);
        color: var(--ink-3);
    }
</style>
