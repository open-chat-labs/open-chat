<script lang="ts">
    import { Column } from "component-lib";
    import type { ExternalBotLike } from "@client";
    import { i18nKey } from "../../../i18n/i18n";
    import BotExplorer from "../../bots/BotExplorer.svelte";
    import Legend from "../../Legend.svelte";
    import SelectedMatch from "./SelectedMatch.svelte";

    interface Props {
        selected: ExternalBotLike | undefined;
    }

    let { selected = $bindable() }: Props = $props();
</script>

<Column>
    <Legend label={i18nKey("bots.manage.removeSearch")} />
    {#if selected !== undefined}
        <SelectedMatch onRemove={() => (selected = undefined)} match={selected}></SelectedMatch>
    {:else}
        <BotExplorer maxHeight={"450px"} fill onSelect={(match) => (selected = match)}></BotExplorer>
    {/if}
</Column>
