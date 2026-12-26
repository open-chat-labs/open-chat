<script lang="ts">
    import { interpolate } from "@src/i18n/i18n";
    import { Search } from "component-lib";
    import {
        i18nKey,
        type BotInstallationLocation,
        type ExternalBotLike,
        type OpenChat,
    } from "@client";
    import { findBots } from "@src/logic/bots/findBots";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import { botSearchState } from "../../stores/search.svelte";
    import BotCard from "../home/communities/explore/BotCard.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        location?: BotInstallationLocation;
        onSelect: (match: ExternalBotLike | undefined) => void;
        fill?: boolean;
        maxHeight?: string;
        excludeInstalled?: boolean;
    }

    let { location, onSelect, maxHeight, excludeInstalled }: Props = $props();

    async function onSearchEntered() {
        botSearchState.reset();
        const found = await findBots(client, botSearchState.term, location, excludeInstalled);
        if (found !== undefined) {
            botSearchState.results = found.matches;
            botSearchState.total = found.total;
        }
    }

    onMount(() => void onSearchEntered());
</script>

<Search
    onSearch={() => onSearchEntered()}
    onClear={() => (botSearchState.term = "")}
    searching={false}
    bind:value={botSearchState.term}
    placeholder={interpolate($_, i18nKey("search"))} />

<div class="matches" style={maxHeight ? `max-height: ${maxHeight}` : ""}>
    {#each botSearchState.results as match}
        <BotCard onSelect={() => onSelect(match)} bot={match} />
    {/each}
</div>

<style lang="scss">
    .matches {
        @include nice-scrollbar();
    }
</style>
