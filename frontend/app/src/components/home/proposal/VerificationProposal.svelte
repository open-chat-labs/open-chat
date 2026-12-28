<script lang="ts">
    import { _ } from "svelte-i18n";
    import Legend from "../../Legend.svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import Input from "../../Input.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import {
        MAX_VERIFIED_NAME_LENGTH,
        MIN_VERIFIED_NAME_LENGTH,
        type VerificationForm,
    } from "@src/logic/proposal/verification.svelte";
    import CommunityFinder from "./CommunityFinder.svelte";
    import GroupFinder from "./GroupFinder.svelte";
    import { fade } from "svelte/transition";

    interface Props {
        fields: VerificationForm;
    }

    let { fields }: Props = $props();

    let selected = $derived(fields.selected);
    let level = $derived(fields.level);
</script>

<section>
    <Legend label={i18nKey("verified.choose", undefined, level, true)} />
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
        <section in:fade class="name">
            <Legend label={i18nKey("verified.preferredName")} />
            <Input
                autofocus
                disabled={selected === undefined}
                invalid={!fields.nameValid}
                bind:value={fields.name}
                minlength={MIN_VERIFIED_NAME_LENGTH}
                maxlength={MAX_VERIFIED_NAME_LENGTH}
                countdown
                placeholder={i18nKey("verified.preferredName")} />
            <p class="info">
                <Translatable resourceKey={i18nKey("verified.rename", undefined, level, true)}
                ></Translatable>
            </p>
        </section>
    {/if}
</section>

<style lang="scss">
    .info {
        color: var(--txt-light);
        @include font(light, normal, fs-80);
    }
</style>
