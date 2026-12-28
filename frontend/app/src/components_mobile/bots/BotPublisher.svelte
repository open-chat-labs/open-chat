<script lang="ts">
    import { Body, Column } from "component-lib";
    import { i18nKey, type ExternalBotLike } from "@client";
    import Translatable from "@shared_components/Translatable.svelte";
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
    <Column padding={["zero", "md"]} gap={"lg"}>
        <Body>
            <Translatable resourceKey={i18nKey("proposal.maker.chooseBot")} />
        </Body>
        <ChooseBot ownedOnly onSelect={select} />
    </Column>
{:else}
    <BotProperties padded bot={selected} installing={false}></BotProperties>
{/if}
