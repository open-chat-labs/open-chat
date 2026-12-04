<script lang="ts">
    import type { ChatSummary, OpenChat } from "@client";
    import {
        filteredProposalsStore,
        iconSize,
        mobileWidth,
        proposalTopicsStore,
    } from "@client";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import Close from "svelte-material-icons/Close.svelte";
    import { i18nKey } from "../../i18n/i18n";
    import { proposalActionCategories } from "../../stores/proposalSections";
    import {
        PROPOSAL_SECTION_LABELS,
        proposalFilterSections,
        proposalTypesInSections,
    } from "@src/logic/proposal/proposalFilters";
    import Checkbox from "../Checkbox.svelte";
    import CollapsibleCard from "../CollapsibleCard.svelte";
    import HoverIcon from "../HoverIcon.svelte";
    import LinkButton from "../LinkButton.svelte";
    import SectionHeader from "../SectionHeader.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    interface Props {
        selectedChat: ChatSummary;
        onClose: () => void;
    }

    let { selectedChat, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    let topics = $derived([...$proposalTopicsStore]);
    let groupTopics = $derived(proposalTypesInSections(selectedChat));
    let grouped = $derived(proposalFilterSections(topics, groupTopics));

    function kebab(name: string): string {
        return `topic_${name.toLowerCase().split(" ").join("_")}`;
    }
</script>

<SectionHeader shadow flush={$mobileWidth}>
    <h4><Translatable resourceKey={i18nKey("proposal.filter")} /></h4>
    <span title={$_("close")} class="close" onclick={onClose}>
        <HoverIcon>
            <Close size={$iconSize} color={"var(--icon-txt)"} />
        </HoverIcon>
    </span>
</SectionHeader>

<div class="proposal-filters">
    <div class="controls">
        <LinkButton onClick={() => client.enableAllProposalFilters()} underline={"hover"}
            ><Translatable resourceKey={i18nKey("proposal.enableAll")} /></LinkButton>
        <LinkButton
            onClick={() => client.disableAllProposalFilters(topics.map(([id]) => id))}
            underline={"hover"}
            ><Translatable resourceKey={i18nKey("proposal.disableAll")} /></LinkButton>
    </div>
    {#each grouped as [category, topicsInCategory]}
        {#if groupTopics}
            <CollapsibleCard
                onToggle={() => proposalActionCategories.toggle(category)}
                open={$proposalActionCategories[category]}
                headerText={i18nKey(PROPOSAL_SECTION_LABELS[category])}>
                {#each topicsInCategory as [id, label]}
                    <div class="toggle">
                        <Checkbox
                            id={kebab(label)}
                            onChange={() => client.toggleProposalFilter(id)}
                            label={i18nKey(label)}
                            checked={!$filteredProposalsStore?.hasFilter(id)} />
                    </div>
                {/each}
            </CollapsibleCard>
        {:else}
            {#each topicsInCategory as [id, label]}
                <div class="toggle">
                    <Checkbox
                        id={kebab(label)}
                        onChange={() => client.toggleProposalFilter(id)}
                        label={i18nKey(label)}
                        checked={!$filteredProposalsStore?.hasFilter(id)} />
                </div>
            {/each}
        {/if}
    {/each}
</div>

<style lang="scss">
    h4 {
        flex: 1;
        margin: 0;
        @include font-size(fs-120);
    }
    .close {
        flex: 0 0 30px;
    }

    .toggle {
        margin-bottom: $sp4;
    }

    .proposal-filters {
        background-color: var(--bg);
        padding: $sp4;
        padding-bottom: 0;
        @include nice-scrollbar();

        @include mobile() {
            height: 100%;
        }
    }

    .controls {
        display: flex;
        gap: $sp4;
        align-items: center;
        margin-bottom: $sp4;
    }
</style>
