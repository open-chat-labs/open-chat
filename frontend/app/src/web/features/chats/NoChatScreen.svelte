<!-- The middle with nothing selected (region "empty"): beside a chat list with no chat to open yet
     (the router opens its default chat once it has one, ROUTES.md decision 7), the activity feed
     (/notifications) or the threads. Its words are the old desktop's (`noChatSelectedText`), by the
     list's scope, and only beside a chat list with chats (`middleWithoutChatText`); otherwise it's
     blank. The toolbar keeps Back and the panel toggle, which no header gives here.
     Beside the list of a community being previewed it has the community's join bar at its foot
     (#11224, `noChatPreviewBar`), where a channel's composer would be: a community with no public
     channel has no channel to open, so no other Join.
     TODO(design): ROUTES.md names an `EmptyState` here; the design doesn't say which words, icon or
     action, nor what shows beside the activity feed, nor where a previewed community's Join goes
     (the old desktop had its card, Join and Leave in the middle). -->
<script lang="ts">
    import {
        anonUserStore,
        chatSummariesListStore,
        communitiesStore,
        cryptoBalanceStore,
        currentUserStore,
        selectedCommunitySummaryStore,
        type OpenChat,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import CommunityPreviewBar from "@openchat/ui/src/features/components/CommunityPreviewBar.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { middleWithoutChatText } from "@src/logic/chats/noChatSelected";
    import { isJoining } from "@src/logic/join/joinFlow.svelte";
    import { noChatPreviewBar } from "@src/logic/join/previewBar";
    import { navigate } from "@src/utils/navigation";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import MiddleToolbar from "../app/MiddleToolbar.svelte";
    import type { MiddleRegion, ScreenProps } from "../app/screens";
    import { join } from "../join/join";
    import { previewBarProps } from "../join/previewBar.adapter";

    let { region, context }: ScreenProps<Extract<MiddleRegion, { kind: "empty" }>> = $props();

    const client = getContext<OpenChat>("client");

    const text = $derived(
        middleWithoutChatText(region.chatList, $chatSummariesListStore.length > 0),
    );

    // the join bar of a community being previewed, with no channel of it open (#11224)
    const preview = $derived.by(() => {
        // what the client's calls read through `.value`, so the bar follows it: a lapse or a join
        // (the communities), Diamond bought or CHIT earned (the user), a top-up (balances)
        void [$communitiesStore, $currentUserStore, $cryptoBalanceStore];
        const bar = noChatPreviewBar(
            client,
            region.chatList,
            $selectedCommunitySummaryStore,
            $anonUserStore,
        );
        if (bar === undefined) return undefined;
        const { target, community } = bar;
        const props = previewBarProps(bar, community?.avatar.blobUrl, (key) =>
            interpolateNewUi($_, key),
        );
        return {
            ...props,
            busy: isJoining(target),
            // as a channel's bar joins (MessageArea): its rules, its gates, then "You joined …"
            onJoin: () => void join(client, target, context.dialogs, bar.name),
            // cancels the preview, back where it was opened from; the bar shows Back whenever
            // there's an onBack
            onBack:
                props.showBack && community !== undefined
                    ? () => navigate(client.cancelPreview(community.id))
                    : undefined,
        };
    });
</script>

<div class="no-chat">
    <MiddleToolbar {context} />
    {#if text !== undefined}
        <EmptyState
            title={interpolateNewUi($_, text.title)}
            body={interpolateNewUi($_, text.body)}
            actionLabel="" />
    {/if}
    {#if preview !== undefined}
        <div class="preview">
            <CommunityPreviewBar {...preview} />
        </div>
    {/if}
</div>

<style lang="scss">
    .no-chat {
        position: relative;
        display: grid;
        place-items: center;
        height: 100%;
    }

    // at the middle's foot, where a channel's composer has it
    .preview {
        position: absolute;
        inset-inline: 0;
        inset-block-end: 0;
        display: flex;
        flex-direction: column;
    }
</style>
