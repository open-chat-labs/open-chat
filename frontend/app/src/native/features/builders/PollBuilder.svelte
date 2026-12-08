<!-- The composer's "+" → Poll (native plan 08, design notes §3.4), pushed over the chat or thread:
     the question (it grows as it's typed), the answers (SortableInputList: a new empty row once the
     last is filled), how long it runs (six lengths as 3 × 2 chips), and, pinned at the bottom, the
     Settings row (its sheet: public votes, multiple answers, lock votes, hide results) over the
     button, which says what's missing until the poll can go, then Publish poll. A poll is published
     at once (it doesn't attach), replying to what the draft replies to, and the screen goes back to
     the chat with the attach panel closed. What holds a poll back is the web's dialog's too
     (lib/pollDraft); declined (the chat's rules), it stays; refused, it stays and says so. -->
<script lang="ts">
    import { newPollContent, type MessageContext, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import SortableInputList from "@openchat/ui/src/lib/components/SortableInputList.svelte";
    import {
        POLL_DEFAULT_DURATION,
        POLL_DURATIONS,
        pollAnswerRows,
        pollBlock,
        pollCanChange,
        pollDraft,
        pollQuestion,
        type PollBlock,
    } from "@openchat/ui/src/lib/pollDraft";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { newPoll, pollLimits } from "@src/logic/builders/poll";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { aboveKeyboard, softKeyboard } from "../../aboveKeyboard.svelte";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import { builderHost } from "./builderHost";

    type Props = { messageContext: MessageContext; context: ScreenContext };

    let { messageContext, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    // the composer that opened it, told when the poll's gone (its attach panel goes too)
    const host = builderHost();

    let question = $state("");
    let answers = $state<string[]>(["", ""]);
    let duration = $state(POLL_DEFAULT_DURATION);
    let publicVotes = $state(false);
    let multiple = $state(false);
    let locked = $state(false);
    let hideResults = $state(false);
    let settingsOpen = $state(false);
    let busy = $state(false);

    useOverlay(
        untrack(() => context.overlays),
        () => settingsOpen,
        () => (settingsOpen = false),
    );

    const block = $derived(pollBlock(question, answers, pollLimits));
    const canChange = $derived(pollCanChange(multiple, locked));

    const BLOCKED: Record<PollBlock, string> = {
        question: "native.builders.poll.addQuestion",
        answers: "native.builders.poll.addTwoAnswers",
        duplicate: "native.builders.poll.answersDifferent",
        tooLong: "native.builders.poll.answerTooLong",
    };
    const cta = $derived(
        $_(block === undefined ? "native.builders.poll.publish" : BLOCKED[block]),
    );

    // the library's lengths, in the app's words: "ui.pollBuilderDialog.durations.day1" → "day1"
    const durationLabel = (i: number) =>
        $_(`native.builders.poll.durations.${POLL_DURATIONS[i][0].split(".").pop()}`);

    const summary = $derived(
        [
            publicVotes ? "publicVotes" : "anonymous",
            multiple ? "multiple" : "single",
            canChange ? "canChange" : "locked",
            hideResults ? "resultsHidden" : "resultsVisible",
        ]
            .map((k) => $_(`native.builders.poll.summary.${k}`))
            .join(" · "),
    );

    // the question grows with what's typed
    function grow(field: HTMLTextAreaElement) {
        field.style.height = "auto";
        field.style.height = `${field.scrollHeight}px`;
    }

    async function publish() {
        if (block !== undefined || busy) return;
        busy = true;
        const form = { question, answers, duration, publicVotes, multiple, locked, hideResults };
        // stamped as it's sent, not when its length was picked
        const poll = pollDraft(form, durationLabel(duration), Date.now());
        const outcome = await client.sendContent(
            messageContext,
            newPollContent(newPoll(poll), Date.now()),
        );
        busy = false;
        if (outcome.kind === "posted") {
            host?.published();
            context.back?.();
        }
        else if (outcome.kind !== "rules_declined" && outcome.kind !== "pin_cancelled")
            context.toast($_("native.builders.poll.failed"));
    }
</script>

<div class="builder" role="region" aria-label={$_("native.builders.poll.title")}>
    <NativePageHeader title={$_("native.builders.poll.title")} onBack={context.back} />

    <div class="scroll" {@attach aboveKeyboard()}>
        <section>
            <div class="label"><ListSectionLabel label={$_("native.builders.poll.question")} /></div>
            <textarea
                class="question"
                rows="2"
                value={question}
                oninput={(e) => {
                    grow(e.currentTarget);
                    question = pollQuestion(e.currentTarget.value, pollLimits);
                }}
                placeholder={$_("native.builders.poll.questionPlaceholder")}
                aria-label={$_("native.builders.poll.questionLabel")}></textarea>
        </section>

        <section class="answers">
            <div class="label"><ListSectionLabel label={$_("native.builders.poll.answers")} /></div>
            <SortableInputList
                values={answers}
                onChange={(values) => (answers = pollAnswerRows(values))}
                min={2}
                max={pollLimits.answersMax}
                maxLength={pollLimits.answerMax}
                measure={pollLimits.answerLength}
                itemLabel={$_("native.builders.poll.answer")}
                label={$_("native.builders.poll.answers")} />
        </section>

        <section>
            <div class="label"><ListSectionLabel label={$_("native.builders.poll.endsAfter")} /></div>
            <div class="durations" role="radiogroup" aria-label={$_("native.builders.poll.durationLabel")}>
                {#each POLL_DURATIONS as _length, i}
                    <button
                        type="button"
                        class="duration"
                        class:on={i === duration}
                        role="radio"
                        aria-checked={i === duration}
                        onclick={() => (duration = i)}>{durationLabel(i)}</button>
                {/each}
            </div>
        </section>
    </div>

    <div class="foot">
        <button
            type="button"
            class="settings-row"
            aria-haspopup="dialog"
            onclick={() => (settingsOpen = true)}>
            <span class="gear"></span>
            <span class="settings-text">
                <span class="settings-title">{$_("native.builders.poll.settings")}</span>
                <span class="settings-summary">{summary}</span>
            </span>
            <span class="chevron"></span>
        </button>
        <Button
            label={cta}
            icon="send"
            size="lg"
            fullWidth
            {busy}
            disabled={block !== undefined}
            onClick={publish} />
    </div>
</div>

<BottomSheet
    open={settingsOpen}
    onClose={() => (settingsOpen = false)}
    title={$_("native.builders.poll.settings")}
    actionLabel={$_("native.builders.poll.done")}
    onAction={() => (settingsOpen = false)}
    keyboard={softKeyboard.covering}>
    <div class="settings">
        <SettingsSwitch
            label={$_("native.builders.poll.publicVotes")}
            help={$_("native.builders.poll.publicVotesHelp")}
            on={publicVotes}
            onChange={(on) => (publicVotes = on)} />
        <SettingsSwitch
            label={$_("native.builders.poll.multiple")}
            help={$_("native.builders.poll.multipleHelp")}
            on={multiple}
            onChange={(on) => (multiple = on)} />
        <SettingsSwitch
            label={$_("native.builders.poll.lockVotes")}
            help={$_("native.builders.poll.lockVotesHelp")}
            on={!canChange}
            disabled={multiple}
            onChange={(on) => (locked = on)} />
        <SettingsSwitch
            label={$_("native.builders.poll.hideResults")}
            help={$_("native.builders.poll.hideResultsHelp")}
            on={hideResults}
            onChange={(on) => (hideResults = on)} />
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-32);
        padding: var(--space-10) var(--space-16) var(--space-16);
    }

    section {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding-inline-start: var(--space-2);
    }

    .question {
        min-height: 72px;
        box-sizing: border-box;
        padding: 13px var(--space-14);
        border: 0;
        outline: none;
        resize: none;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        font: var(--weight-medium) text-size(16px) / 1.45 var(--font-sans);
        color: var(--ink);

        &::placeholder {
            color: var(--ink-3);
        }

        &:focus-visible {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }
    }

    // the answers' rows on the same fill as the question (plan 08)
    .answers {
        --field: var(--overlay-1);
    }

    .durations {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--space-6);
    }

    .duration {
        all: unset;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 40px;
        padding: 0 var(--space-4);
        white-space: nowrap;
        border-radius: var(--radius-pill);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        letter-spacing: -0.01em;
        color: var(--ink-2);
        cursor: pointer;
        user-select: none;

        &.on {
            background: var(--accent-soft);
            box-shadow: inset 0 0 0 1.5px var(--accent);
            color: var(--accent-bright);
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .foot {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-10);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }

    .settings-row {
        all: unset;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 56px;
        padding: 13px var(--space-16);
        box-sizing: border-box;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        cursor: pointer;

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .gear {
        @include icon(gear, 18px, var(--ink-3));
    }

    .settings-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    .settings-title {
        font: var(--weight-semibold) text-size(14.5px) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .settings-summary {
        font: var(--weight-regular) text-size(12px) / 1.4 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-3));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .settings {
        display: flex;
        flex-direction: column;
        padding: 0 var(--space-4) 52px;
    }
</style>
