<!-- Filing a moderation report with the NCA (CSEA-IRP), or recording a filing made on the portal
     by hand, from the report's card (#11014): the web dialog on the shared form
     (logic/moderation's NcaFilingForm), in a tall sheet that sits on the keyboard. Automated
     filing, where the reporting service is configured: the moderator's priority, their contact
     details for the NCA, and out of hours for P1 and P2 an acknowledgement that they'll phone;
     once the service takes it the sheet closes and the card shows the filing under way. Recording
     a filing (platform operators): the portal reference, which the card then shows. An operator
     may switch between the two. A failure says so inline, for another try. It closes once the
     report no longer owes a filing (`stillDue`), as the web dialog does.
     TODO(design): the design has no NCA filing; a sheet (notes §1) with the web dialog's words. -->
<script lang="ts">
    import { platformOperatorStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import SegmentedTabs from "@openchat/ui/src/lib/components/SegmentedTabs.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import Toggle from "@openchat/ui/src/lib/components/Toggle.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import type { ReportCardDialog } from "@src/logic/moderation/moderationReportCard.svelte";
    import { NcaFilingForm } from "@src/logic/moderation/ncaFilingForm.svelte";
    import { NCA_PRIORITY_LABELS, ncaReporterUrl } from "@src/utils/ncaFiling";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";

    type Props = {
        /** The filing to make; none keeps the sheet closed. */
        sheet: Extract<ReportCardDialog, { kind: "nca_filing" }> | undefined;
        onClose: () => void;
    };

    let { sheet, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // one form per opening, kept while the sheet slides away
    let form = $state<NcaFilingForm>();
    let shown = $state<Extract<ReportCardDialog, { kind: "nca_filing" }>>();
    $effect.pre(() => {
        const opened = sheet;
        if (opened === undefined) return;
        untrack(() => {
            shown = opened;
            form = new NcaFilingForm(client, opened.reportIndex, opened.urgent, ncaReporterUrl);
        });
    });

    // once the report no longer owes a filing (another moderator's automated filing, another
    // operator's reference) it goes, so a manual reference can't overwrite a filing in flight
    $effect(() => {
        if (sheet !== undefined && !sheet.stillDue()) onClose();
    });

    // nothing dismisses it while a filing is on its way: its outcome has to be seen
    function close() {
        if (!form?.busy) onClose();
    }

    async function submitManual() {
        const opened = sheet;
        const outcome = await form?.submitManual();
        if (outcome?.kind === "filed" && opened !== undefined) {
            opened.onFiled(outcome.portalReference);
            onClose();
        }
    }

    async function submitAuto() {
        const opened = sheet;
        const outcome = await form?.submitAuto();
        if (outcome?.kind === "started" && opened !== undefined) {
            opened.onFilingStarted();
            onClose();
        }
    }
</script>

<BottomSheet
    open={sheet !== undefined}
    onClose={close}
    title={$_(
        form?.mode === "auto" ? "moderationReport.fileAutomatically" : "moderationReport.recordFiling",
    )}
    height="92%"
    keyboard={softKeyboard.covering}>
    {#if form !== undefined && shown !== undefined}
        <div class="body">
            <p class="text" class:urgent={shown.urgent}>
                {$_(shown.urgent ? "moderationReport.ncaDueUrgent" : "moderationReport.ncaDue")}
            </p>
            {#if form.autoAvailable && $platformOperatorStore}
                <SegmentedTabs
                    labels={[
                        $_("moderationReport.fileAutomatically"),
                        $_("moderationReport.recordFiling"),
                    ]}
                    selectedIndex={form.mode === "auto" ? 0 : 1}
                    dotOnLast={false}
                    onSelect={(i) => {
                        if (form !== undefined) form.mode = i === 0 ? "auto" : "manual";
                    }} />
            {/if}
            {#if form.mode === "manual"}
                <TextInput
                    label={$_("moderationReport.filingReference")}
                    value={form.reference}
                    onInput={(v) => {
                        if (form !== undefined) form.reference = v;
                    }} />
            {:else}
                <span class="label">{$_("moderationReport.priority")}</span>
                <div class="priorities" role="radiogroup" aria-label={$_("moderationReport.priority")}>
                    {#each NCA_PRIORITY_LABELS as [value, label] (value)}
                        <button
                            type="button"
                            class="priority"
                            class:on={form.priority === value}
                            role="radio"
                            aria-checked={form.priority === value}
                            onclick={() => {
                                if (form !== undefined) form.priority = value;
                            }}>
                            <span class="choice">{$_(label)}</span>
                            <span class="dot" aria-hidden="true"></span>
                        </button>
                    {/each}
                </div>
                <span class="label">{$_("moderationReport.reporterContact")}</span>
                <TextInput
                    label={$_("moderationReport.firstName")}
                    value={form.firstName}
                    onInput={(v) => {
                        if (form !== undefined) form.firstName = v;
                    }} />
                <TextInput
                    label={$_("moderationReport.lastName")}
                    value={form.lastName}
                    onInput={(v) => {
                        if (form !== undefined) form.lastName = v;
                    }} />
                <div class="phone">
                    <TextInput
                        label={$_("moderationReport.diallingCode")}
                        value={form.countryCallingCode}
                        onInput={(v) => {
                            if (form !== undefined) form.countryCallingCode = v;
                        }} />
                    <TextInput
                        label={$_("moderationReport.phone")}
                        value={form.phone}
                        inputmode="numeric"
                        onInput={(v) => {
                            if (form !== undefined) form.phone = v;
                        }} />
                </div>
                <TextInput
                    label={$_("moderationReport.email")}
                    value={form.email}
                    onInput={(v) => {
                        if (form !== undefined) form.email = v;
                    }} />
                {#if form.needsOohAck}
                    <div class="ooh">
                        <p class="text">{$_("moderationReport.oohWarning")}</p>
                        <Toggle
                            on={form.oohAcknowledged}
                            label={$_("moderationReport.oohAck")}
                            onChange={(on) => {
                                if (form !== undefined) form.oohAcknowledged = on;
                            }} />
                    </div>
                {/if}
            {/if}
            {#if form.failed}
                <p class="text error" role="alert">
                    {form.failureMessage ?? $_("moderationReport.failed")}
                </p>
            {/if}
        </div>
        <div class="foot">
            {#if form.mode === "manual"}
                <Button
                    label={$_("moderationReport.filingSubmit")}
                    size="lg"
                    fullWidth
                    disabled={!form.manualValid}
                    busy={form.busy}
                    onClick={() => void submitManual()} />
            {:else}
                <Button
                    label={$_("moderationReport.startFiling")}
                    size="lg"
                    fullWidth
                    disabled={!form.autoValid}
                    busy={form.busy}
                    onClick={() => void submitAuto()} />
            {/if}
        </div>
    {/if}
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

    .label {
        padding: var(--space-8) var(--space-4) 0;
        font: var(--weight-semibold) text-size(12px) / 1.2 var(--font-sans);
        color: var(--ink-4);
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }

    .text {
        margin: 0;
        font: var(--weight-regular) text-size(15px) / 1.45 var(--font-sans);
        color: var(--ink-2);

        &.urgent,
        &.error {
            color: var(--status-danger);
        }

        &.urgent {
            font-weight: var(--weight-semibold);
        }
    }

    // picker rows, 6px apart (notes §1 Spacing), as the report sheet's
    .priorities {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .priority {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 56px;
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

    .choice {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(14.5px) / 1.35 var(--font-sans);
    }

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

    .phone {
        display: grid;
        grid-template-columns: 30% minmax(0, 1fr);
        gap: var(--space-8);
    }

    .ooh {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-12);
        border-radius: 14px;
        box-shadow: inset 0 0 0 1px var(--status-danger-line);
    }

    .foot {
        flex: none;
        padding: var(--space-10) var(--space-16) calc(var(--safe-bottom) + 12px);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
