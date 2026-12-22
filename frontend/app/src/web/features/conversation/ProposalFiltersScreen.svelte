<!-- The right column's proposal filters (region "proposal_filters"), from a proposals chat's menu:
     each of its proposal types shown or collapsed in the conversation (`FilteredProposals`, kept
     per governance canister on this device), with Enable all and Disable all. OpenChat's own
     proposals chat has its types in sections by canister, each opening and closing as the old
     panel's did (`proposalActionCategories`). TODO(design): the design has no filters panel; this
     is the old panel's content in the right column's chrome. -->
<script lang="ts">
    import {
        filteredProposalsStore,
        proposalTopicsStore,
        selectedChatSummaryStore,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import IconButton from "@openchat/ui/src/lib/components/IconButton.svelte";
    import PageHeader from "@openchat/ui/src/lib/components/PageHeader.svelte";
    import Toggle from "@openchat/ui/src/lib/components/Toggle.svelte";
    import {
        PROPOSAL_SECTION_LABELS,
        proposalFilterSections,
        proposalTypesInSections,
    } from "@src/logic/proposal/proposalFilters";
    import { proposalActionCategories } from "@src/stores/proposalSections";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { closeRightColumn, panelCloseAction } from "../app/rightPanel";
    import type { RightRegion, ScreenProps } from "../app/screens";

    let { region, context }: ScreenProps<Extract<RightRegion, { kind: "proposal_filters" }>> =
        $props();

    const client = getContext<OpenChat>("client");

    const chat = $derived($selectedChatSummaryStore);
    const topics = $derived([...$proposalTopicsStore]);
    const inSections = $derived(chat !== undefined && proposalTypesInSections(chat));
    const sections = $derived(proposalFilterSections(topics, inSections));

    // the store says when its filters change (the same object, changed)
    function shown(topic: number): boolean {
        return !$filteredProposalsStore?.hasFilter(topic);
    }

    function close() {
        if (panelCloseAction(region.back) === "back") client.popRightPanelHistory();
        else closeRightColumn(context.rightColumn);
    }
</script>

<div class="filters">
    <PageHeader title={$_("proposal.filter")} onBack={region.back ? close : undefined}>
        {#if !region.back}
            <IconButton variant="ghost" size="lg" icon="close" onClick={close} />
        {/if}
    </PageHeader>
    <div class="body">
        <div class="all">
            <Button
                label={$_("proposal.enableAll")}
                variant="secondary"
                icon="check"
                onClick={() => client.enableAllProposalFilters()} />
            <Button
                label={$_("proposal.disableAll")}
                variant="secondary"
                icon="minus"
                onClick={() => client.disableAllProposalFilters(topics.map(([id]) => id))} />
        </div>
        {#each sections as [category, types] (category)}
            {#if inSections}
                {@const open = $proposalActionCategories[category]}
                <section class="section">
                    <button
                        class="heading"
                        class:open
                        aria-expanded={open}
                        onclick={() => proposalActionCategories.toggle(category)}>
                        <span class="label">{$_(PROPOSAL_SECTION_LABELS[category])}</span>
                        <span class="chevron"></span>
                    </button>
                    {#if open}
                        {@render toggles(types)}
                    {/if}
                </section>
            {:else}
                {@render toggles(types)}
            {/if}
        {/each}
    </div>
</div>

{#snippet toggles(types: [number, string][])}
    <div class="toggles">
        {#each types as [id, label] (id)}
            <Toggle
                {label}
                on={shown(id)}
                onChange={() => client.toggleProposalFilter(id)} />
        {/each}
    </div>
{/snippet}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .filters {
        height: 100%;
        display: flex;
        flex-direction: column;
        background: var(--surface-1);
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-16) var(--space-24) var(--space-24);
    }

    .all {
        display: flex;
        gap: var(--space-10);
    }

    .section {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
        padding-bottom: var(--space-16);
        border-bottom: 1px solid var(--line-1);
    }

    .heading {
        all: unset;
        display: flex;
        align-items: center;
        gap: var(--space-10);
        cursor: pointer;

        &:focus-visible {
            @include focus-ring;
        }

        &.open .chevron {
            transform: rotate(180deg);
        }
    }

    .label {
        flex: 1;
        min-width: 0;
        font: var(--weight-bold) var(--text-md) / 1.3 var(--font-sans);
        color: var(--ink);
    }

    .chevron {
        @include icon(chevron-down, 16px);
        color: var(--ink-3);
    }

    .toggles {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
    }
</style>
