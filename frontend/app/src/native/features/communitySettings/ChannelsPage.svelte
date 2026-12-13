<!-- A community's Channels (native plan 12's Manage → Channels; the prototype's Channels page): the
     user's channels in it, a # (public) or a lock (private) with Public or Private under the name,
     each opening its Edit channel (the group settings page, `group_settings`), and the pinned Add
     channel for someone who may make one (Create group for a channel, `new_group` with `channel`),
     with Add embedded channel under it (TODO(design): the prototype has only Add channel; the old
     mobile app had a button for each).
     No drag grip and no "Drag to change the order members see." (the prototype's): the backend keeps
     no order for a community's channels, so reordering is skipped (decided 2026-12-07). Each row ends
     in a chevron. -->
<script lang="ts">
    import { anonUserStore, type CommunitySummary, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { communityMenuPermissions } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../app/screens";

    type Props = { community: CommunitySummary; context: ScreenContext };

    let { community, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    const canCreate = $derived(
        !$anonUserStore && communityMenuPermissions(client, community).canCreateChannel,
    );
</script>

<div class="page">
    <NativePageHeader title={$_("native.community.manage.channels")} onBack={context.back} />

    <div class="body" class:bare={!canCreate}>
        <p class="intro">{$_("native.communitySettings.channels.note")}</p>

        <SettingsGroup>
            {#each community.channels as channel (channel.id.channelId)}
                <button
                    type="button"
                    class="settings-row row"
                    onclick={() =>
                        context.push({ kind: "group_settings", chatId: channel.id, page: "edit" })}>
                    <span class="kind" class:private={!channel.public} aria-hidden="true"></span>
                    <span class="text">
                        <span class="name">{channel.name}</span>
                        <span class="sub">
                            {$_(
                                channel.public
                                    ? "native.communitySettings.channels.public"
                                    : "native.communitySettings.channels.private",
                            )}
                        </span>
                    </span>
                    <span class="chevron" aria-hidden="true"></span>
                </button>
            {:else}
                <p class="none">{$_("native.communitySettings.channels.none")}</p>
            {/each}
        </SettingsGroup>
    </div>

    {#if canCreate}
        <div class="footer">
            <Button
                label={$_("native.communitySettings.channels.add")}
                icon="plus"
                size="lg"
                fullWidth
                onClick={() => context.push({ kind: "new_group", channel: community.id })} />
            <Button
                label={$_("communities.embed")}
                variant="secondary"
                icon="embed"
                size="lg"
                fullWidth
                onClick={() =>
                    context.push({ kind: "new_group", channel: community.id, embedded: true })} />
        </div>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .page {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 8px var(--space-16) var(--space-16);

        // with no Add channel under it, the list runs to the bar's inset
        &.bare {
            padding-bottom: var(--scroll-end);
        }
    }

    .intro {
        margin: 0;
        padding: 0 4px 6px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .row {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        height: 60px;
        padding: 0 var(--space-16);
        box-sizing: border-box;
        border: 0;
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active {
            background: var(--overlay-1);
        }
    }

    .kind {
        @include icon(hash, 17px, var(--ink-3));

        &.private {
            mask: var(--icon-lock) center/contain no-repeat;
        }
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .name {
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .sub {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-4);
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-4));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .none {
        margin: 0;
        padding: 28px var(--space-16);
        text-align: center;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }

    .footer {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
