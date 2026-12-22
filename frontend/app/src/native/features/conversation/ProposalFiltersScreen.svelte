<!-- A proposals group's filters, pushed from the conversation's menu, as the web's
     ProposalFiltersScreen and the old mobile UI's: each of its proposal types shown or collapsed in
     the conversation (`FilteredProposals`, kept per governance canister on this device), with
     Enable all and Disable all. OpenChat's own proposals group has its types in sections by
     canister, each opening and closing (`proposalActionCategories`).
     TODO(design): the native design has no filters screen; this is the settings pages' rows. -->
<script lang="ts">
    import {
        filteredProposalsStore,
        proposalTopicsStore,
        selectedChatSummaryStore,
        type OpenChat,
    } from "@client";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import {
        PROPOSAL_SECTION_LABELS,
        proposalFilterSections,
        proposalTypesInSections,
    } from "@src/logic/proposal/proposalFilters";
    import { proposalActionCategories } from "@src/stores/proposalSections";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";

    let { context }: ScreenProps<Extract<NativeScreen, { kind: "proposal_filters" }>> = $props();

    const client = getContext<OpenChat>("client");

    const chat = $derived($selectedChatSummaryStore);
    const topics = $derived([...$proposalTopicsStore]);
    const inSections = $derived(chat !== undefined && proposalTypesInSections(chat));
    const sections = $derived(proposalFilterSections(topics, inSections));

    // the store says when its filters change (the same object, changed)
    function shown(topic: number): boolean {
        return !$filteredProposalsStore?.hasFilter(topic);
    }
</script>

<div class="filters">
    <NativePageHeader title={$_("proposal.filter")} onBack={context.back} />
    <div class="body">
        <SettingsGroup>
            <SettingsAction
                label={$_("proposal.enableAll")}
                icon="check"
                onClick={() => client.enableAllProposalFilters()} />
            <SettingsAction
                label={$_("proposal.disableAll")}
                icon="minus"
                onClick={() => client.disableAllProposalFilters(topics.map(([id]) => id))} />
        </SettingsGroup>
        {#each sections as [category, types] (category)}
            {@const open = !inSections || $proposalActionCategories[category]}
            <SettingsGroup>
                {#if inSections}
                    <SettingsAction
                        label={$_(PROPOSAL_SECTION_LABELS[category])}
                        icon={open ? "chevron-up" : "chevron-down"}
                        onClick={() => proposalActionCategories.toggle(category)} />
                {/if}
                {#if open}
                    {#each types as [id, label] (id)}
                        <SettingsSwitch
                            {label}
                            on={shown(id)}
                            onChange={() => client.toggleProposalFilter(id)} />
                    {/each}
                {/if}
            </SettingsGroup>
        {/each}
    </div>
</div>

<style lang="scss">
    .filters {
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
        gap: 22px;
        padding: 8px var(--space-16) var(--scroll-end);
    }
</style>
