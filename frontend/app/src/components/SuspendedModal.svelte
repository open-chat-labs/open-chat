<script lang="ts">
    import { currentUserStore, type OpenChat } from "@client";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { i18nKey, interpolate } from "../i18n/i18n";
    import { SuspensionReview, suspensionNotice } from "@src/logic/moderation/suspension.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import Button from "./Button.svelte";
    import ModalContent from "./ModalContent.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        onClose: () => void;
    }

    let { onClose }: Props = $props();

    const review = new SuspensionReview(client);

    function buildNoticeText(): string {
        const notice = suspensionNotice($currentUserStore.suspensionDetails!);
        return `${$_("suspendedNotice.intro")}

${$_("suspendedNotice.reason")}
"${notice.reason}"

${interpolate($_, notice.appeal)}`;
    }
</script>

<ModalContent {onClose}>
    {#snippet header()}
        <Translatable resourceKey={i18nKey("accountSuspended")} />
    {/snippet}
    {#snippet body()}
        <Markdown text={buildNoticeText()} />
        <div class="contest">
            <Translatable resourceKey={i18nKey("suspendedContest.info")} />
            <Button
                loading={review.state === "requesting"}
                disabled={!review.canRequest}
                onClick={() => review.request()}>
                <Translatable resourceKey={i18nKey("suspendedContest.button")} />
            </Button>
            {#if review.outcome !== undefined}
                <Translatable resourceKey={review.outcome} />
            {/if}
        </div>
    {/snippet}
</ModalContent>

<style lang="scss">
    .contest {
        display: flex;
        flex-direction: column;
        gap: $sp3;
        margin-top: $sp4;
    }
</style>
