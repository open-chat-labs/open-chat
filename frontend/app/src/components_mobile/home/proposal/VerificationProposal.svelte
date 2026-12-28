<script lang="ts">
    import { Body, Column, Input } from "component-lib";
    import {
        MAX_VERIFIED_NAME_LENGTH,
        MIN_VERIFIED_NAME_LENGTH,
        type VerificationForm,
    } from "@src/logic/proposal/verification.svelte";
    import { _ } from "svelte-i18n";
    import { i18nKey, interpolate } from "../../../i18n/i18n";
    import Translatable from "@shared_components/Translatable.svelte";
    import CommunityFinder from "./CommunityFinder.svelte";
    import GroupFinder from "./GroupFinder.svelte";

    interface Props {
        fields: VerificationForm;
    }

    let { fields }: Props = $props();

    let selected = $derived(fields.selected);
    let level = $derived(fields.level);
</script>

<Column gap={"lg"}>
    {#if level === "community"}
        <CommunityFinder
            selected={selected?.kind === "community_match" ? selected : undefined}
            onSelect={(match) => fields.select(match)} />
    {/if}
    {#if level === "group"}
        <GroupFinder
            selected={selected?.kind === "group_match" ? selected : undefined}
            onSelect={(match) => fields.select(match)} />
    {/if}

    {#if selected !== undefined && fields.setting}
        <Input
            autofocus
            disabled={selected === undefined}
            error={!fields.nameValid}
            bind:value={fields.name}
            minlength={MIN_VERIFIED_NAME_LENGTH}
            maxlength={MAX_VERIFIED_NAME_LENGTH}
            countdown
            placeholder={interpolate($_, i18nKey("verified.preferredName"))}>
            {#snippet subtext()}
                <Translatable resourceKey={i18nKey("verified.preferredName")} />
            {/snippet}
        </Input>
        <Column padding={["zero", "md"]}>
            <Body colour={"textSecondary"}>
                <Translatable resourceKey={i18nKey("verified.rename", undefined, level, true)}
                ></Translatable>
            </Body>
        </Column>
    {/if}
</Column>

<style lang="scss">
    .info {
        color: var(--txt-light);
        @include font(light, normal, fs-80);
    }
</style>
