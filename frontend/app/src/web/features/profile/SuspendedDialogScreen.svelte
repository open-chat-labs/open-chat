<!-- A suspended user's suspension notice (#10716), from the composer's "Account suspended": why,
     until when and how to appeal, as the old notices said, and a human review of the decision
     (SuspensionReview), with how that went under it.
     TODO(design): the design has no suspension notice; DialogShell with the old notice's words. -->
<script lang="ts">
    import { currentUserStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { SuspensionReview, suspensionNotice } from "@src/logic/moderation/suspension.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";

    let { onClose }: DialogProps<Extract<LocalDialog, { kind: "suspended" }>> = $props();

    const client = getContext<OpenChat>("client");
    const review = new SuspensionReview(client);

    const details = $derived($currentUserStore.suspensionDetails);
    const notice = $derived(details === undefined ? undefined : suspensionNotice(details));
</script>

<DialogShell title={$_("accountSuspended")} width={460} height="auto" {onClose}>
    <div class="body">
        <p>{$_("suspendedNotice.intro")}</p>
        {#if notice !== undefined}
            <p>
                <span class="label">{$_("suspendedNotice.reason")}</span>
                {notice.reason}
            </p>
            <div class="secondary">
                <Markdown text={interpolateNewUi($_, notice.appeal)} />
            </div>
        {/if}
        <p class="secondary">{$_("suspendedContest.info")}</p>
        {#if review.outcome !== undefined}
            <p>{interpolateNewUi($_, review.outcome)}</p>
        {/if}
        <div class="actions">
            <Button label={$_("close")} variant="secondary" onClick={onClose} />
            <Button
                label={$_("suspendedContest.button")}
                busy={review.state === "requesting"}
                disabled={!review.canRequest}
                onClick={() => review.request()} />
        </div>
    </div>
</DialogShell>

<style lang="scss">
    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
        color: var(--ink);
    }

    p {
        margin: 0;
    }

    .label {
        font-weight: var(--weight-semibold);
    }

    .secondary {
        font-size: var(--text-sm);
        color: var(--ink-3);
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
