<!-- A platform moderator reviewing a moderation report's media, from its card (#11014): the web
     dialog's review on the shared state machine (logic/moderation's VaultMediaReview), in a tall
     sheet. Nothing is fetched until the moderator passes the warning (Review); quarantined media
     comes through the vault, each view access-logged, smallest file first, each shown as it loads,
     with the progress; closing cancels a fetch under way. The outcome goes back to the card as it
     closes, opening its verdicts once every file has been seen.
     TODO(design): the design has no media review; a sheet (notes §1) with the web dialog's words. -->
<script lang="ts">
    import { formatFileSize, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import type { ReportCardDialog } from "@src/logic/moderation/moderationReportCard.svelte";
    import { VaultMediaReview } from "@src/logic/moderation/vaultMediaReview.svelte";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        /** The review to show; none keeps the sheet closed. */
        sheet: Extract<ReportCardDialog, { kind: "vault_media" }> | undefined;
        onClose: () => void;
    };

    let { sheet, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // one review per opening, kept while the sheet slides away; however it closes (the veil, a
    // drag, Android's back through the host), the review ends then: a fetch under way stops and
    // the outcome goes to the card
    let review = $state<VaultMediaReview>();
    let quarantined = $state(false);
    $effect.pre(() => {
        const opened = sheet;
        untrack(() => {
            review?.dispose();
            if (opened === undefined) return;
            quarantined = opened.quarantined;
            review = new VaultMediaReview(
                client,
                opened.blobReferences,
                opened.quarantined,
                opened.onResult,
            );
        });
    });

    onDestroy(() => review?.dispose());

    const progress = $derived.by(() => {
        const p = review?.progress;
        if (p === undefined) return undefined;
        return interpolateNewUi(
            $_,
            p.total === undefined
                ? i18nKey("vaultViewer.progressUnsized", { file: p.file, files: p.files })
                : i18nKey("vaultViewer.progress", {
                      file: p.file,
                      files: p.files,
                      received: formatFileSize(p.received),
                      total: formatFileSize(p.total),
                  }),
        );
    });
</script>

<BottomSheet
    open={sheet !== undefined}
    {onClose}
    title={$_(quarantined ? "vaultViewer.title" : "vaultViewer.titleLive")}
    height="92%">
    {#if review !== undefined}
        <div class="body">
            {#if review.stage === "interstitial"}
                <p class="text">
                    {$_(quarantined ? "vaultViewer.interstitial" : "vaultViewer.interstitialLive")}
                </p>
            {:else if review.stage === "not_authorized"}
                <p class="text">{$_("vaultViewer.notAuthorized")}</p>
            {:else if review.stage === "not_found"}
                <p class="text">{$_("vaultViewer.notFound")}</p>
            {:else if review.stage === "error"}
                <p class="text error">{$_("vaultViewer.error")}</p>
            {:else}
                {#each review.items as item, i (item.url)}
                    <div class="item">
                        {#if item.mimeType.startsWith("image/")}
                            <img class="media" src={item.url} alt="" />
                        {:else if item.mimeType.startsWith("video/")}
                            <!-- svelte-ignore a11y_media_has_caption -->
                            <video
                                class="media"
                                src={item.url}
                                controls
                                playsinline
                                preload="none"
                                onerror={() => review?.markUnplayable(i)}></video>
                        {:else if item.mimeType.startsWith("audio/")}
                            <audio
                                src={item.url}
                                controls
                                preload="none"
                                onerror={() => review?.markUnplayable(i)}></audio>
                        {:else}
                            <p class="text">{item.mimeType}</p>
                        {/if}
                        {#if item.unplayable}
                            <p class="text error">
                                {interpolateNewUi(
                                    $_,
                                    i18nKey("vaultViewer.unplayable", {
                                        mimeType: item.mimeType,
                                        size: formatFileSize(item.size),
                                    }),
                                )}
                            </p>
                        {/if}
                    </div>
                {/each}
                {#if review.stage === "loading"}
                    <p class="text">
                        {$_(quarantined ? "vaultViewer.loading" : "vaultViewer.loadingLive")}
                    </p>
                    {#if progress !== undefined}
                        <p class="text">{progress}</p>
                    {/if}
                    <p class="text muted">{$_("vaultViewer.closeCancels")}</p>
                {/if}
            {/if}
        </div>
        <div class="foot">
            {#if review.stage === "interstitial"}
                <Button
                    label={$_("vaultViewer.proceed")}
                    size="lg"
                    fullWidth
                    onClick={() => void review?.fetchAll()} />
                <Button
                    label={$_("vaultViewer.cancel")}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onClick={onClose} />
            {:else}
                <Button
                    label={$_("vaultViewer.close")}
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onClick={onClose} />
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
        gap: var(--space-16);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .item {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .text {
        margin: 0;
        font: var(--weight-regular) text-size(15px) / 1.45 var(--font-sans);
        color: var(--ink-2);
    }

    .muted {
        font-size: text-size(13px);
        color: var(--ink-3);
    }

    .error {
        color: var(--status-danger);
    }

    .media {
        align-self: center;
        width: auto;
        height: auto;
        object-fit: contain;
        max-width: 100%;
        max-height: 60vh;
        border-radius: 12px;
    }

    .foot {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-10) var(--space-16) calc(var(--safe-bottom) + 12px);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
