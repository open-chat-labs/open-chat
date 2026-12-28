<!-- The bot a proposal is to publish or remove (#11199): one of the user's own to publish, any published one
     to remove, looked for by name as it's typed; then a chip that takes it back.
     TODO(design): the design has no proposal form; the library's search field, member rows and chip. -->
<script lang="ts">
    import { botState, currentUserIdStore, type ExternalBotLike, type OpenChat } from "@client";
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import MemberRow from "@openchat/ui/src/lib/components/MemberRow.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { ownedBots } from "@src/logic/bots/botBuilder.svelte";
    import { botRow } from "@src/logic/bots/botRow";
    import { botSearchTerm, findBots } from "@src/logic/bots/findBots";
    import { botAvatarUrl } from "@src/logic/chats/chatSearch";
    import { TermSearch } from "@src/logic/chats/termSearch.svelte";
    import type { ProposalForm } from "@src/logic/proposal/proposalForm.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { getContext, onDestroy } from "svelte";
    import { _ } from "svelte-i18n";
    import PickField from "./PickField.svelte";

    interface Props {
        form: ProposalForm;
    }

    let { form }: Props = $props();

    const client = getContext<OpenChat>("client");

    const publishing = $derived(form.type === "publish_bot");
    const owned = $derived(ownedBots(botState.externalBots.values(), $currentUserIdStore));

    // undefined: it couldn't be asked
    const find = async (term: string): Promise<ExternalBotLike[] | undefined> =>
        (await findBots(client, term))?.matches;

    let query = $state("");
    const search = new TermSearch(find);
    onDestroy(() => search.dispose());

    function onQuery(text: string) {
        query = text;
        search.set(botSearchTerm(text));
    }

    function pick(bot: ExternalBotLike) {
        form.selectedBot = bot;
        onQuery("");
    }

    const chosen = $derived.by(() => {
        const bot = form.selectedBot;
        return bot && { label: bot.name, photoUrl: botAvatarUrl(bot), color: swatchFor(bot.id) };
    });
</script>

{#snippet rows(bots: ExternalBotLike[] | undefined, none: string)}
    {#if bots === undefined}
        <p class="note">{$_("native.start.referrer.searchFailed")}</p>
    {:else}
        {#each bots as bot (bot.id)}
            <MemberRow {...botRow(bot)} showMenu={false} onClick={() => pick(bot)} />
        {:else}
            <p class="note">{none}</p>
        {/each}
    {/if}
{/snippet}

<PickField
    label={$_(publishing ? "proposal.maker.chooseBot" : "bots.manage.removeSearch")}
    {chosen}
    disabled={form.busy}
    onClear={() => (form.selectedBot = undefined)}>
    {#if publishing}
        {@render rows(owned, $_("bots.update_bot.nobots"))}
    {:else}
        {@const none = $_("native.groupSettings.gates.noMatches")}
        <Field
            placeholder={$_("search")}
            value={query}
            onInput={(e) => onQuery(e.currentTarget.value)}
            onClear={() => onQuery("")}
            showShortcut={false} />
        {#if search.results.kind === "searching"}
            <Spinner size={16} />
        {:else if search.results.kind === "found"}
            {@render rows(search.results.found, none)}
        {:else}
            {#await find("")}
                <Spinner size={16} />
            {:then all}
                {@render rows(all, none)}
            {/await}
        {/if}
    {/if}
</PickField>

<style lang="scss">
    .note {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }
</style>
