<!-- Bots and webhooks' Add a bot (N7): the bots that can be installed in the group or community
     (exploreBots, less those installed), each opening its screen to choose its permissions and
     install it. The plan names the row only, so the list is the web's Manage → Bots one, as rows. -->
<script lang="ts">
    import {
        selectedChatBotsStore,
        selectedCommunityBotsStore,
        type ExternalBotLike,
        type OpenChat,
    } from "@client";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "bot_add" }>> = $props();

    const client = getContext<OpenChat>("client");

    let found = $state<ExternalBotLike[] | undefined>();
    let failed = $state(false);
    onMount(async () => {
        const resp = await client.exploreBots(undefined, 0, 50, screen.location, true);
        if (resp.kind === "success") found = resp.matches;
        else failed = true;
    });

    // one installed meanwhile (from this list) leaves it
    const installed = $derived(
        screen.location.kind === "community" ? $selectedCommunityBotsStore : $selectedChatBotsStore,
    );
    const bots = $derived((found ?? []).filter((b) => !installed.has(b.id)));
</script>

<div class="page">
    <NativePageHeader title={$_("native.botsSettings.addBot")} onBack={context.back} />

    <div class="body">
        {#if failed}
            <p class="note">{$_("native.botsSettings.loadFailed")}</p>
        {:else if found === undefined}
            <div class="loading"><Spinner /></div>
        {:else}
            <SettingsGroup>
                {#each bots as bot (bot.id)}
                    <button
                        type="button"
                        class="settings-row row"
                        onclick={() =>
                            context.push({ kind: "bot", location: screen.location, bot })}
                    >
                        {#if bot.avatarUrl}
                            <img class="avatar" src={bot.avatarUrl} alt="" />
                        {:else}
                            <span
                                class="avatar tile"
                                style:background={AVATAR_GRADIENTS[swatchFor(bot.id)]}
                                aria-hidden="true"><span class="bot-icon"></span></span
                            >
                        {/if}
                        <span class="text">
                            <span class="name">{bot.name}</span>
                            {#if bot.definition.description}
                                <span class="sub">{bot.definition.description}</span>
                            {/if}
                        </span>
                        <span class="chevron" aria-hidden="true"></span>
                    </button>
                {:else}
                    <p class="note">{$_("native.botsSettings.noneToAdd")}</p>
                {/each}
            </SettingsGroup>
        {/if}
    </div>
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
        padding: 8px var(--space-16) var(--scroll-end);
    }

    .loading {
        display: flex;
        justify-content: center;
        padding-top: 24px;
    }

    .row {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 64px;
        padding: 10px var(--space-16);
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

    .avatar {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 12px;
        object-fit: cover;
    }

    .tile {
        @include flex-center;
    }

    .bot-icon {
        @include icon(bot, 20px, #fff);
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
        font: var(--weight-regular) text-size(12.5px) / 1.35 var(--font-sans);
        color: var(--ink-4);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-4));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .note {
        margin: 0;
        padding: 16px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }
</style>
