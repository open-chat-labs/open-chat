<script lang="ts">
    import { i18nKey, supportedLanguagesByCode } from "@src/i18n/i18n";
    import { Avatar, BodySmall, Chip, Container, Subtitle } from "component-lib";
    import {
        communityFlagLabels,
        type CommunityMatch,
        type CommunitySummary,
        type OpenChat,
    } from "@client";
    import { getContext } from "svelte";
    import WithVerifiedBadge from "../../../icons/WithVerifiedBadge.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import Markdown from "@src/core/Markdown.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        community: CommunityMatch | CommunitySummary;
        onClick?: () => void;
    }

    let { community, onClick }: Props = $props();
</script>

<Container {onClick} padding={["sm", "zero"]} direction={"vertical"}>
    <Container overflow={"hidden"} gap={"md"}>
        <Avatar
            radius={"lg"}
            size={"xxl"}
            url={client.communityAvatarUrl(community.id.communityId, community.avatar)}>
        </Avatar>
        <Container direction={"vertical"}>
            <Container gap={"sm"} crossAxisAlignment={"center"}>
                <WithVerifiedBadge
                    verified={community.verified}
                    tooltip={i18nKey("verified.verified", undefined, "community")}>
                    <Subtitle fontWeight={"bold"}>
                        {community.name}
                    </Subtitle>
                </WithVerifiedBadge>
            </Container>
            <BodySmall colour={"textSecondary"}>
                <Markdown twoLine inline={false} text={community.description} />
            </BodySmall>
            <BodySmall colour={"secondary"}>
                {community.memberCount.toLocaleString()} member(s), {supportedLanguagesByCode[
                    community.primaryLanguage
                ]?.name}
            </BodySmall>
            {#if community.kind === "community_match"}
                <Container gap={"sm"} wrap>
                    {#each communityFlagLabels(community.flags) as flag}
                        <Chip mode={"default"}>
                            <Translatable resourceKey={flag} />
                        </Chip>
                    {/each}
                </Container>
            {/if}
        </Container>
    </Container>
</Container>
