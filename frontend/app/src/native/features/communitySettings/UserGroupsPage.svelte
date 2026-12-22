<!-- A community's User groups (native plan 12's Manage → User groups: "members picked from the
     community"; the prototype's User groups page): its groups as they're mentioned ("@moderators")
     on an accent @ tile, with their size under the name, each opening its page (`user_group`), and
     the pinned New user group for someone who may manage them. The client holds the groups in full
     only for the selected community; one opened without being selected (the switcher's
     long-press → Manage) lists its own groups, which don't open, and says to open the community;
     while the selected one's details load, a spinner shows in place of the list, or an error with
     Retry if they didn't, with no New user group (userGroupsView). -->
<script lang="ts">
    import {
        selectedCommunityDetailsFailedStore,
        selectedCommunityIdStore,
        selectedCommunityUserGroupsStore,
        selectedServerCommunityStore,
        type CommunitySummary,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../app/screens";
    import DetailsFailed from "./DetailsFailed.svelte";
    import { heldUserGroups, userGroupRows, userGroupsView } from "./communitySettings.adapter";

    type Props = { community: CommunitySummary; context: ScreenContext };

    let { community, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });
    const view = $derived(
        userGroupsView(
            community,
            heldUserGroups(
                community.id.communityId,
                $selectedCommunityIdStore?.communityId,
                $selectedServerCommunityStore?.communityId.communityId,
                $selectedCommunityDetailsFailedStore,
                $selectedCommunityUserGroupsStore.values(),
            ),
            client.canManageUserGroups(community.id),
        ),
    );
    const rows = $derived(view.kind === "groups" ? userGroupRows(view.groups, t) : []);
    const opens = $derived(view.kind === "groups" && view.open);
    const creates = $derived(view.kind === "groups" && view.create);

    function open(userGroupId: number | undefined) {
        context.push({ kind: "user_group", communityId: community.id, userGroupId });
    }
</script>

<div class="page">
    <NativePageHeader title={$_("native.community.manage.userGroups")} onBack={context.back} />

    <div class="body" class:bare={!creates}>
        <p class="intro">
            {$_(
                view.kind !== "groups" || opens
                    ? "native.communitySettings.userGroups.intro"
                    : "native.communitySettings.userGroups.notSelected",
            )}
        </p>

        {#if view.kind === "loading"}
            <div class="loading"><Spinner /></div>
        {:else if view.kind === "failed"}
            <DetailsFailed onRetry={() => client.retryCommunityDetails()} />
        {:else}
            <SettingsGroup>
                {#each rows as row (row.id)}
                    {#if opens}
                        <button
                            type="button"
                            class="settings-row row"
                            onclick={() => open(row.id)}>
                            <span class="tile" aria-hidden="true">@</span>
                            <span class="text">
                                <span class="name">{row.mention}</span>
                                <span class="members">{row.members}</span>
                            </span>
                            <span class="chevron" aria-hidden="true"></span>
                        </button>
                    {:else}
                        <div class="settings-row row still">
                            <span class="tile" aria-hidden="true">@</span>
                            <span class="text">
                                <span class="name">{row.mention}</span>
                                <span class="members">{row.members}</span>
                            </span>
                        </div>
                    {/if}
                {:else}
                    <p class="none">{$_("native.communitySettings.userGroups.none")}</p>
                {/each}
            </SettingsGroup>
        {/if}
    </div>

    {#if creates}
        <div class="footer">
            <Button
                label={$_("native.communitySettings.userGroups.new")}
                icon="plus"
                size="lg"
                fullWidth
                onClick={() => open(undefined)} />
        </div>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .page {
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
        gap: 12px;
        padding: 8px var(--space-16) var(--space-16);
    }

    // with no New user group under it, the list runs to the bar's inset
    .body.bare {
        padding-bottom: var(--scroll-end);
    }

    .intro {
        margin: 0;
        padding: 0 4px 4px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .row {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 64px;
        padding: 10px var(--space-16);
        box-sizing: border-box;
        border: 0;
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active:not(.still) {
            background: var(--overlay-1);
        }

        &.still {
            cursor: default;
        }
    }

    .tile {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: var(--accent-soft);
        @include flex-center;
        font: var(--weight-bold) text-size(15px) / 1 var(--font-mono);
        color: var(--accent);
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .name {
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .members {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-4);
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-4));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .loading {
        display: flex;
        justify-content: center;
        padding: 28px 0;
    }

    .none {
        margin: 0;
        padding: 28px var(--space-16);
        text-align: center;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
