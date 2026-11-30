<!-- A suspended user's suspension notice (#10716), from the composer's "Account suspended", as the
     web's SuspendedDialogScreen: why, until when and how to appeal, in the old notices' words, and
     a human review of the decision (SuspensionReview), with how that went under it.
     TODO(design): the design has no suspension notice; a bottom sheet with the old notice's words. -->
<script lang="ts">
    import { currentUserStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { SuspensionReview, suspensionNotice } from "@src/logic/moderation/suspension.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        open: boolean;
        onClose: () => void;
    };

    let { open, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const review = new SuspensionReview(client);

    const details = $derived($currentUserStore.suspensionDetails);
    const notice = $derived(details === undefined ? undefined : suspensionNotice(details));
</script>

<BottomSheet {open} {onClose} title={$_("accountSuspended")}>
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
    </div>
    <div class="foot">
        <Button
            label={$_("suspendedContest.button")}
            size="lg"
            fullWidth
            busy={review.state === "requesting"}
            disabled={!review.canRequest}
            onClick={() => review.request()} />
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
        font: var(--weight-regular) text-size(14.5px) / 1.45 var(--font-sans);
        color: var(--ink);
    }

    p {
        margin: 0;
    }

    .label {
        font-weight: var(--weight-semibold);
    }

    .secondary {
        font-size: text-size(13px);
        color: var(--ink-3);
    }

    .foot {
        flex: none;
        padding: var(--space-10) var(--space-16) var(--space-12);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
