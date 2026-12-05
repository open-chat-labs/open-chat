<script lang="ts">
    import { CommonButton, Container, Switch } from "component-lib";
    import type { ChatSummary, OpenChat } from "@client";
    import { filteredProposalsStore, proposalTopicsStore } from "@client";
    import { getContext } from "svelte";
    import Check from "svelte-material-icons/CheckCircleOutline.svelte";
    import Minus from "svelte-material-icons/MinusCircleOutline.svelte";
    import { i18nKey } from "../../i18n/i18n";
    import { proposalActionCategories } from "../../stores/proposalSections";
    import {
        PROPOSAL_SECTION_LABELS,
        proposalFilterSections,
        proposalTypesInSections,
    } from "@src/logic/proposal/proposalFilters";
    import CollapsibleCard from "../CollapsibleCard.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import SlidingPageContent from "./SlidingPageContent.svelte";

    interface Props {
        selectedChat: ChatSummary;
    }

    let { selectedChat }: Props = $props();

    const client = getContext<OpenChat>("client");
    let topics = $derived([...$proposalTopicsStore]);
    let groupTopics = $derived(proposalTypesInSections(selectedChat));
    let grouped = $derived(proposalFilterSections(topics, groupTopics));
</script>

<SlidingPageContent title={i18nKey("proposal.filter")}>
    <Container gap={"lg"} padding={"lg"} direction={"vertical"}>
        <Container gap={"md"}>
            <CommonButton onClick={() => client.enableAllProposalFilters()}>
                {#snippet icon(color, size)}
                    <Check {color} {size} />
                {/snippet}
                <Translatable resourceKey={i18nKey("proposal.enableAll")} />
            </CommonButton>
            <CommonButton
                onClick={() => client.disableAllProposalFilters(topics.map(([id]) => id))}>
                {#snippet icon(color, size)}
                    <Minus {color} {size} />
                {/snippet}
                <Translatable resourceKey={i18nKey("proposal.disableAll")} />
            </CommonButton>
        </Container>
        {#each grouped as [category, topicsInCategory]}
            {#if groupTopics}
                <CollapsibleCard
                    onToggle={() => proposalActionCategories.toggle(category)}
                    open={$proposalActionCategories[category]}
                    headerText={i18nKey(PROPOSAL_SECTION_LABELS[category])}>
                    <Container gap={"lg"} direction={"vertical"}>
                        {#each topicsInCategory as [id, label]}
                            <Switch
                                width={"fill"}
                                reverse
                                onChange={() => client.toggleProposalFilter(id)}
                                checked={!$filteredProposalsStore?.hasFilter(id)}>
                                <Translatable resourceKey={i18nKey(label)}></Translatable>
                            </Switch>
                        {/each}
                    </Container>
                </CollapsibleCard>
            {:else}
                <Container gap={"lg"} direction={"vertical"}>
                    {#each topicsInCategory as [id, label]}
                        <Switch
                            width={"fill"}
                            reverse
                            onChange={() => client.toggleProposalFilter(id)}
                            checked={!$filteredProposalsStore?.hasFilter(id)}>
                            <Translatable resourceKey={i18nKey(label)}></Translatable>
                        </Switch>
                    {/each}
                </Container>
            {/if}
        {/each}
    </Container>
</SlidingPageContent>
