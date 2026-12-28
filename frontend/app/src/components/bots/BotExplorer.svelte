<script lang="ts">
    import {
        i18nKey,
        type BotInstallationLocation,
        type BotMatch as BotMatchType,
        type ExternalBotLike,
        type OpenChat,
    } from "@client";
    import { findBots } from "@src/logic/bots/findBots";
    import { getContext, onMount } from "svelte";
    import { botSearchState } from "../../stores/search.svelte";
    import Search from "../Search.svelte";
    import BotProperties from "./install/BotProperties.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        location?: BotInstallationLocation;
        onSelect: (match: ExternalBotLike | undefined) => void;
        fill?: boolean;
        maxHeight?: string;
        installingBot?: BotMatchType | undefined;
        excludeInstalled?: boolean;
    }

    let {
        location,
        onSelect,
        fill = false,
        maxHeight,
        installingBot,
        excludeInstalled,
    }: Props = $props();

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
    {fill}
    onPerformSearch={() => onSearchEntered()}
    searching={false}
    bind:searchTerm={botSearchState.term}
    placeholder={i18nKey("search")} />

<div class="matches" style={maxHeight ? `max-height: ${maxHeight}` : ""}>
    {#each botSearchState.results as match}
        <BotProperties
            showAvatar
            padded
            installing={match === installingBot}
            onClick={onSelect}
            bot={match} />
    {/each}
</div>

<style lang="scss">
    .matches {
        @include nice-scrollbar();
    }
</style>
