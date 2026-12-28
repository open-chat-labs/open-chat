<script lang="ts">
    import { i18nKey, type ExternalBotLike } from "@client";
    import Legend from "../Legend.svelte";
    import ChooseBot from "./ChooseBot.svelte";
    import BotProperties from "./install/BotProperties.svelte";

    interface Props {
        selected: ExternalBotLike | undefined;
    }

    let { selected = $bindable() }: Props = $props();

    function select(bot: ExternalBotLike) {
        selected = bot;
    }
</script>

{#if selected === undefined}
    <Legend large label={i18nKey("proposal.maker.chooseBot")} />
    <ChooseBot ownedOnly onSelect={select} />
{:else}
    <BotProperties padded bot={selected} installing={false}></BotProperties>
{/if}

<style lang="scss">
</style>
