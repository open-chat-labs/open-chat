<!-- The join bar in place of the composer while a group, channel or community is previewed (N8b, native plan 04
     "Joining", 12 "Preview and join"): what's previewed, over Join. What Join joins is logic/join's previewBar;
     "You joined …" or why it didn't go through comes as a toast, and the composer takes the bar's place once
     joined. A private group's or channel's invitation has Decline next to Join (client.cancelPreview: declined, and
     the preview dropped), back to the list. -->
<script lang="ts">
    import {
        anonUserStore,
        communitiesStore,
        communityPreviewOriginStore,
        cryptoBalanceStore,
        currentUserStore,
        selectedCommunitySummaryStore,
        type MultiUserChat,
        type MultiUserChatIdentifier,
        type OpenChat,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Icon from "@openchat/ui/src/lib/components/Icon.svelte";
    import { chatPreviewBar } from "@src/logic/join/previewBar";
    import { navigate } from "@src/utils/navigation";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { Overlays } from "../../shell/overlays.svelte";
    import { autoJoin } from "./autoJoin.svelte";
    import { joinBarView } from "./joinBar.adapter";
    import JoinButton from "./JoinButton.svelte";

    interface Props {
        chat: MultiUserChat;
        overlays: Overlays;
        toast: (message: string) => void;
        /** Opens Diamond over the screen showing, for a Diamond requirement (JoinSheet). */
        onDiamond: () => void;
    }

    let { chat, overlays, toast, onDiamond }: Props = $props();

    const client = getContext<OpenChat>("client");

    const bar = $derived.by(() => {
        // what the client's calls read through `.value`, so the bar follows it: a lapse or a join
        // (the communities), Diamond bought or CHIT earned (the user), a top-up (balances)
        void [$communitiesStore, $currentUserStore, $cryptoBalanceStore];
        return chatPreviewBar(client, chat, {
            community: $selectedCommunitySummaryStore,
            guest: $anonUserStore,
            origin: $communityPreviewOriginStore,
        });
    });
    const view = $derived(joinBarView(bar, chat));

    // a ?autojoin link joins as if Join had been pressed, where it can be
    let button = $state<ReturnType<typeof JoinButton>>();
    $effect(() => {
        const ready = button;
        if (ready === undefined || !autoJoin.waitingFor(chat.id)) return;
        untrack(() => {
            autoJoin.taken();
            if (!view.disabled) void ready.join();
        });
    });

    function decline(id: MultiUserChatIdentifier) {
        navigate(client.cancelPreview(id));
    }
</script>

<div class="join-bar">
    <span class="note">
        <Icon icon="eye" size={15} />
        {interpolateNewUi($_, view.note)}
    </span>
    <div class="actions">
        {#if view.decline !== undefined}
            {@const id = view.decline}
            <Button
                label={$_("native.join.decline")}
                variant="secondary"
                size="lg"
                fullWidth
                onClick={() => decline(id)} />
        {/if}
        <JoinButton bind:this={button} {bar} {view} {overlays} {toast} {onDiamond} />
    </div>
</div>

<style lang="scss">
    // the design's bar: a 1px rule on top, the note over a full-width Join
    .join-bar {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px 16px 0;
        background: var(--surface-0);
        box-shadow: inset 0 1px 0 var(--line-1);
    }

    .actions {
        display: flex;
        gap: 10px;
    }

    .note {
        display: flex;
        align-items: center;
        gap: 8px;
        font: 500 13px/1.4 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;

        :global(.icon) {
            flex: none;
        }
    }
</style>
