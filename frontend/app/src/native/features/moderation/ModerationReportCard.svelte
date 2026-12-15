<!-- A moderation report in the moderation channel (`moderation_report_content`), drawn in the
     conversation through MessageGroup's `customContent`, so a platform moderator can act from a
     phone (#11014): the web card's content on the same shared logic (logic/moderation's
     moderationReport and ModerationReportCard) and client calls, laid out for a phone's width:
     the facts one under another, the buttons full width. The report: CSAM marked, who sent and
     reported it and why, the flagged categories, a link to the message (none for a DM's, nor for
     alleged or confirmed CSAM, which is only ever seen through the vault), the reported text. For
     a platform moderator while it's pending or contested: Review media first where it has media
     (the verdicts stay locked until it's been seen, unless the moderator isn't a vault reviewer or
     the media's gone or won't play), then Uphold, Uphold as CSAM (with the urgent switch) or
     Dismiss. Once decided, the verdict and who gave it. The NCA filing state: Due (file with the
     NCA, or record a filing; copy the hashes; the manual checklist, on the website), under way
     (stale: an operator clears it), failed, filed. The access log of quarantined media. The media
     review, access log and filing are sheets the conversation hosts (`onOpen`).
     TODO(design): the design has no moderation report card; library parts with the web card's
     words. -->
<script lang="ts">
    import {
        allUsersStore,
        platformModeratorStore,
        platformOperatorStore,
        type InterpolationValues,
        type ModerationReportContent,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Pill from "@openchat/ui/src/lib/components/Pill.svelte";
    import Toggle from "@openchat/ui/src/lib/components/Toggle.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import {
        flaggedCategoryNames,
        hashMatchLine,
        reportIsCsam,
        reportIsCsamish,
        reportMessageUrl,
        reportPeople,
        reportReasons,
    } from "@src/logic/moderation/moderationReport";
    import {
        ModerationReportCard,
        type ReportCardDialog,
    } from "@src/logic/moderation/moderationReportCard.svelte";
    import { ncaReporterUrl } from "@src/utils/ncaFiling";
    import { navigate } from "@src/utils/navigation";
    import { copyToClipboard } from "@src/utils/urls";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { openOnWeb, websiteOpener } from "../../shell/onWeb";

    interface Props {
        content: ModerationReportContent;
        /** Opens the card's media review, access log or filing sheet. */
        onOpen: (sheet: ReportCardDialog) => void;
    }

    let { content, onOpen }: Props = $props();

    const client = getContext<OpenChat>("client");
    const card = new ModerationReportCard(
        client,
        () => ({
            content,
            isModerator: $platformModeratorStore,
            isOperator: $platformOperatorStore,
        }),
        { ncaReporterUrl, copy: copyToClipboard },
    );
    const gate = card.gate;

    const people = $derived(reportPeople(content, (id) => $allUsersStore.get(id)?.username));
    const reasons = $derived(reportReasons(content));
    const csam = $derived(reportIsCsam(content));
    const csamish = $derived(reportIsCsamish(content));
    const categories = $derived(flaggedCategoryNames(content.flaggedCategories));
    const url = $derived(reportMessageUrl(content));
    const matches = $derived(card.mediaMatches);
    const status = $derived(content.status.kind);
    const open = $derived(status === "pending" || status === "contested");
    const classifierLine = $derived(content.flaggedCategories === 0 && status === "pending");
    const report = $derived(card.authorityReport);
    const text = (key: string, params?: InterpolationValues) =>
        interpolateNewUi($_, i18nKey(key, params));

    function file() {
        const sheet = card.filingDialog();
        if (sheet !== undefined) onOpen(sheet);
    }

    // the checklist is a page of the website: the default browser from the apps, a new tab in a
    // browser, so the moderator keeps their place in the channel
    function openChecklist(e: MouseEvent) {
        e.preventDefault();
        const origin = client.canonicalOrigin();
        if (client.isNativeApp()) {
            openOnWeb(card.checklistUrl, origin, websiteOpener(true));
        } else {
            window.open(new URL(card.checklistUrl, origin).toString(), "_blank", "noopener");
        }
    }

    function openMessage(e: MouseEvent) {
        if (url === undefined) return;
        e.preventDefault();
        navigate(url);
    }
</script>

{#snippet checklist()}
    <a class="link" href={card.checklistUrl} onclick={openChecklist}>
        {$_("moderationReport.filingChecklist")}
    </a>
{/snippet}

{#snippet fact(label: string)}
    <dt>{label}</dt>
{/snippet}

<div class="moderation">
    <section class="card">
        <header class="head" class:csam>
            <h4 class="title">{$_("moderationReport.title")}</h4>
            {#if csam}
                <Pill label={$_("moderationReport.csam")} tone="danger" size="sm" />
            {/if}
        </header>
        {#if csamish}
            <p class="band">{$_("moderationReport.vaultOnly")}</p>
        {/if}
        <dl class="facts">
            {@render fact($_("moderationReport.sender"))}
            <dd>{people.sender}</dd>
            {@render fact($_("moderationReport.reporters"))}
            <dd>
                {people.reporters.length === 0
                    ? $_("moderationReport.pipeline")
                    : people.reporters.join(", ")}
            </dd>
            {#if reasons.length > 0}
                {@render fact($_("report.reason"))}
                <dd>{reasons.map((r) => interpolateNewUi($_, r)).join("; ")}</dd>
            {/if}
            {#if categories.length > 0}
                {@render fact($_("moderationReport.categories"))}
                <dd class="pills">
                    {#each categories as category (category)}
                        <Pill label={category} tone="warning" size="sm" />
                    {/each}
                </dd>
            {/if}
            {@render fact($_("moderationReport.context"))}
            <dd>
                {#if csamish}
                    {$_("moderationReport.linkUnavailable")}
                {:else if url !== undefined}
                    <a class="link" href={url} onclick={openMessage}>
                        {$_("moderationReport.viewMessage")}
                    </a>
                {:else}
                    {$_("moderationReport.privateChat")}
                {/if}
            </dd>
        </dl>
        {#if content.contentExcerpt !== undefined}
            <div class="excerpt">
                <span class="label">{$_("moderationReport.reportedMessage")}</span>
                <blockquote><Markdown text={content.contentExcerpt} /></blockquote>
            </div>
        {/if}
        {#if card.canResolve && card.hasMedia}
            <div class="band media" class:csam>
                <span class="strong">
                    {$_(
                        csam
                            ? "moderationReport.quarantinedAttachment"
                            : "moderationReport.attachment",
                    )}
                </span>
                <span class="muted">
                    {$_(
                        csam
                            ? "moderationReport.quarantinedAttachmentHint"
                            : "moderationReport.attachmentHint",
                    )}
                </span>
                <Button
                    label={$_("moderationReport.reviewMedia")}
                    fullWidth
                    onClick={() => onOpen(card.mediaReviewDialog())} />
            </div>
        {/if}
        {#if content.autoSanctioned && card.hasMedia}
            <div class="band">
                <Button
                    label={$_("vaultLog.button")}
                    variant="secondary"
                    fullWidth
                    onClick={() => onOpen(card.accessLogDialog())} />
            </div>
        {/if}
    </section>

    {#if matches.length > 0}
        <p class="line">{$_("moderationReport.hashMatched")} {hashMatchLine(matches)}</p>
    {/if}

    {#if open && (classifierLine || status === "contested" || content.autoSanctioned)}
        <div class="line">
            {#if classifierLine}
                <span>
                    {$_(
                        content.classificationFailed
                            ? "moderationReport.classifierFailed"
                            : "moderationReport.classifierClean",
                    )}
                </span>
            {/if}
            {#if status === "contested"}
                <span class="strong danger">{$_("moderationReport.contested")}</span>
            {/if}
            {#if content.autoSanctioned}
                <span>{$_("moderationReport.sanctionPending")}</span>
            {/if}
        </div>
    {/if}

    {#if status === "upheld" || status === "upheld_as_csam" || status === "dismissed"}
        <div class="line verdict" class:csam={status === "upheld_as_csam"}>
            {#if status === "dismissed"}
                <Pill label={$_("moderationReport.resolvedDismissed")} tone="neutral" />
                <span class="muted">
                    {text("moderationReport.resolvedBySanctionReversed", {
                        moderator: people.moderator,
                    })}
                </span>
            {:else if status === "upheld"}
                <Pill label={$_("moderationReport.resolvedUpheld")} tone="success" />
                <span class="muted">
                    {text("moderationReport.resolvedBy", { moderator: people.moderator })}
                </span>
            {:else}
                <Pill label={$_("moderationReport.resolvedUpheldCsam")} tone="danger" />
                <span class="muted">
                    {text(
                        content.autoSanctioned
                            ? "moderationReport.resolvedBySanctionStands"
                            : "moderationReport.resolvedBy",
                        { moderator: people.moderator },
                    )}
                </span>
            {/if}
        </div>
    {/if}

    {#if report !== undefined}
        <div class="line filing" class:due={report.kind !== "filed" && report.kind !== "attempting"}>
            {#if report.kind === "due"}
                <span class="strong" class:danger={report.urgent}>
                    {$_(report.urgent ? "moderationReport.ncaDueUrgent" : "moderationReport.ncaDue")}
                </span>
                {#if card.canOpenFiling}
                    <Button
                        label={$_(
                            card.automatedFiling
                                ? "moderationReport.fileWithNca"
                                : "moderationReport.recordFiling",
                        )}
                        fullWidth
                        onClick={file} />
                {/if}
                {#if card.hasMedia || matches.length > 0}
                    <Button
                        label={$_(
                            card.hashCopyState === "idle"
                                ? "moderationReport.copyHashes"
                                : card.hashCopyState === "copied"
                                  ? "moderationReport.hashesCopied"
                                  : "moderationReport.hashesFailed",
                        )}
                        variant="secondary"
                        fullWidth
                        disabled={card.hashCopyState !== "idle"}
                        onClick={() => void card.copyHashes()} />
                {/if}
                {@render checklist()}
            {:else if report.kind === "attempting"}
                <span class="strong" class:danger={card.attemptIsStale}>
                    {text(
                        card.attemptIsStale
                            ? "moderationReport.ncaAttemptingStale"
                            : "moderationReport.ncaAttempting",
                        { when: new Date(Number(report.startedAt)).toLocaleString() },
                    )}
                </span>
                {#if card.attemptIsStale}
                    {#if card.isOperator && !card.attemptCleared}
                        <Button
                            label={$_("moderationReport.clearAttempt")}
                            variant="danger"
                            fullWidth
                            busy={card.clearingAttempt}
                            onClick={() => void card.clearAttempt()} />
                    {/if}
                    {@render checklist()}
                    {#if card.clearAttemptFailed}
                        <span class="danger">{$_("moderationReport.clearAttemptFailed")}</span>
                    {/if}
                {/if}
            {:else if report.kind === "contingency_required"}
                <span class="strong danger raw">
                    {text("moderationReport.ncaContingency", { error: report.error })}
                </span>
                {#if card.canOpenFiling}
                    <Button label={$_("moderationReport.retryFiling")} fullWidth onClick={file} />
                {/if}
                {@render checklist()}
            {:else if report.kind === "validation_failed"}
                <span class="strong danger raw">
                    {text("moderationReport.ncaValidationFailed", { error: report.error })}
                </span>
                {@render checklist()}
            {:else}
                <span class="raw">{$_("moderationReport.ncaFiled")}: {report.portalReference}</span>
            {/if}
        </div>
    {/if}

    {#if card.canResolve && gate.reviewerRequired}
        <p class="note danger">{$_("moderationReport.reviewerRequired")}</p>
    {:else if card.canResolve && card.needsMediaReview && gate.fetchFailed}
        <p class="note danger">{$_("moderationReport.mediaFetchFailed")}</p>
    {:else if card.canResolve && !card.needsMediaReview}
        {#if gate.unavailable}
            <p class="note danger">{$_("moderationReport.mediaUnavailable")}</p>
        {/if}
        {#if gate.unplayable}
            <p class="note danger">{$_("moderationReport.mediaUnplayable")}</p>
        {/if}
        <div class="verdicts">
            <Button
                label={$_("moderationReport.uphold")}
                fullWidth
                disabled={card.resolved}
                busy={card.busy}
                onClick={() => void card.resolve("upheld")} />
            <div class="csam-verdict">
                <Toggle
                    on={card.urgent}
                    label={$_("moderationReport.urgentTitle")}
                    help={$_("moderationReport.urgentHint")}
                    onChange={(on) => (card.urgent = on)} />
                <Button
                    label={$_("moderationReport.upholdCsam")}
                    variant="danger"
                    fullWidth
                    disabled={card.resolved}
                    busy={card.busy}
                    onClick={() => void card.resolve("upheld_as_csam")} />
            </div>
            <Button
                label={$_("moderationReport.dismiss")}
                variant="secondary"
                fullWidth
                disabled={card.resolved}
                busy={card.busy}
                onClick={() => void card.resolve("dismissed")} />
        </div>
    {/if}

    {#if card.failed}
        <p class="note danger" role="alert">
            {card.failureReason ?? $_("moderationReport.failed")}
        </p>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .moderation {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        width: 100%;
        min-width: 0;
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink);
    }

    .card {
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
    }

    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-8);
        padding: var(--space-12) var(--space-14);
        background: var(--surface-2);

        &.csam {
            background: var(--status-danger-soft);
        }
    }

    .title {
        margin: 0;
        font: var(--weight-semibold) text-size(15px) / 1.3 var(--font-sans);
    }

    .band {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        margin: 0;
        padding: var(--space-12) var(--space-14);
        background: var(--surface-2);

        &.csam {
            background: var(--status-danger-soft);
        }

        &.media :global(button) {
            margin-top: var(--space-6);
        }
    }

    // a phone's width: each fact's label over its value
    .facts {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: var(--space-12) var(--space-14);

        dt {
            font: var(--weight-semibold) text-size(11px) / 1.4 var(--font-sans);
            letter-spacing: 0.04em;
            text-transform: uppercase;
            color: var(--ink-4);

            &:not(:first-child) {
                margin-top: var(--space-10);
            }
        }

        dd {
            margin: var(--space-2) 0 0;
            overflow-wrap: anywhere;
        }
    }

    .pills {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-4);
    }

    .excerpt {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        padding: var(--space-12) var(--space-14);
        background: var(--surface-2);

        .label {
            font: var(--weight-semibold) text-size(11px) / 1.4 var(--font-sans);
            letter-spacing: 0.04em;
            text-transform: uppercase;
            color: var(--ink-4);
        }

        blockquote {
            margin: 0;
            padding-left: var(--space-12);
            border-left: 3px solid var(--status-danger);
            font-style: italic;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
    }

    .line {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-8);
        margin: 0;
        padding: var(--space-12) var(--space-14);
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        overflow-wrap: anywhere;

        &.csam,
        &.due {
            background: var(--status-danger-soft);
        }

        &.filing {
            align-items: stretch;
        }
    }

    // the verdicts in a panel of their own, inset as the card's other blocks
    .verdicts {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-12) var(--space-14);
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
    }

    // the CSAM verdict with its urgent switch, in the danger tint
    .csam-verdict {
        display: flex;
        flex-direction: column;
        gap: var(--space-10);
        padding: var(--space-12);
        border-radius: 12px;
        background: var(--status-danger-soft);
    }

    .note {
        margin: 0;
    }

    .strong {
        font-weight: var(--weight-semibold);
    }

    .muted {
        color: var(--ink-3);
    }

    .danger {
        color: var(--status-danger);
    }

    // failure states quote raw error strings with long unbroken tokens (canister ids, urls)
    .raw {
        overflow-wrap: anywhere;
        min-width: 0;
    }

    .link {
        align-self: flex-start;
        color: var(--accent);
        text-decoration: underline;
        min-height: 32px;
        display: inline-flex;
        align-items: center;
    }
</style>
