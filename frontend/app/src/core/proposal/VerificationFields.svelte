<!-- Whose verification a proposal is about (#11199): a public community or group, looked for by name as
     it's typed, then a chip that takes it back; and, to verify it, the name it's to have. The values are the
     form every tree shares (VerificationForm).
     TODO(design): the design has no proposal form; the library's search field, member rows and chip. -->
<script lang="ts">
    import { i18nKey, type OpenChat, type ResourceKey } from "@client";
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import MemberRow from "@openchat/ui/src/lib/components/MemberRow.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import UserChip from "@openchat/ui/src/lib/components/UserChip.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { TermSearch } from "@src/logic/chats/termSearch.svelte";
    import {
        findCommunities,
        findGroups,
        MAX_VERIFIED_NAME_LENGTH,
        type VerificationForm,
        type VerificationMatch,
    } from "@src/logic/proposal/verification.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { getContext, onDestroy } from "svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        fields: VerificationForm;
        disabled: boolean;
    }

    let { fields, disabled }: Props = $props();

    const client = getContext<OpenChat>("client");

    let query = $state("");
    // undefined: it couldn't be asked
    const search = new TermSearch<VerificationMatch[] | undefined>(async (term) => {
        const found = await (fields.level === "community"
            ? findCommunities(client, term)
            : findGroups(client, term));
        return found?.matches;
    });
    onDestroy(() => search.dispose());

    function onQuery(text: string) {
        query = text;
        search.set(text.trim());
    }

    function pick(match: VerificationMatch) {
        fields.select(match);
        onQuery("");
    }

    const text = (key: ResourceKey) => interpolateNewUi($_, key);
    const idOf = (match: VerificationMatch) =>
        match.kind === "community_match" ? match.id.communityId : match.chatId.groupId;
    const avatarOf = (match: VerificationMatch) =>
        match.kind === "community_match"
            ? client.communityAvatarUrl(match.id.communityId, match.avatar)
            : client.groupAvatarUrl({ ...match, id: match.chatId });

    const nameLength = $derived(`${fields.name.length}/${MAX_VERIFIED_NAME_LENGTH}`);
</script>

<div class="who">
    <span class="label">{text(
            i18nKey(fields.setting ? "verified.choose" : "verified.revoke", undefined, fields.level, true),
        )}</span>
    {#if fields.selected !== undefined}
        <div class="chosen">
            <UserChip
                label={fields.selected.name}
                photoUrl={avatarOf(fields.selected)}
                color={swatchFor(idOf(fields.selected))}
                showRemove={!disabled}
                onRemove={() => fields.select(undefined)} />
        </div>
    {:else}
        <Field
            placeholder={$_(
                fields.level === "community" ? "communities.search" : "searchGroupsPlaceholder",
            )}
            value={query}
            onInput={(e) => onQuery(e.currentTarget.value)}
            onClear={() => onQuery("")}
            showShortcut={false} />
        {#if search.results.kind === "searching"}
            <Spinner size={16} />
        {:else if search.results.kind === "found"}
            {#if search.results.found === undefined}
                <p class="note">{$_("native.start.referrer.searchFailed")}</p>
            {:else}
                {#each search.results.found as match (idOf(match))}
                    <MemberRow
                        title={match.name}
                        image={avatarOf(match)}
                        color={swatchFor(idOf(match))}
                        tag={match.verified ? "ui.exploreCommunities.verified" : ""}
                        showMenu={false}
                        onClick={() => pick(match)} />
                {:else}
                    <p class="note">{$_("native.groupSettings.gates.noMatches")}</p>
                {/each}
            {/if}
        {/if}
    {/if}
</div>
{#if fields.selected !== undefined && fields.setting}
    <TextInput
        label={$_("verified.preferredName")}
        aside={nameLength}
        help={text(i18nKey("verified.rename", undefined, fields.level, true))}
        value={fields.name}
        error={fields.nameValid ? "" : nameLength}
        {disabled}
        onInput={(v) => (fields.name = v)} />
{/if}

<style lang="scss">
    .who {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .label {
        font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
        color: var(--ink-2);
    }

    .chosen {
        display: flex;
    }

    .note {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }
</style>
