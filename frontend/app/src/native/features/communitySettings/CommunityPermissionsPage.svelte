<!-- A community's permissions (native plan 12's Manage → Permissions, on plan 11's page): the
     Members card (change roles, edit the community, invite, remove) and the Channels card (public
     and private channels, user groups), a row per permission with the lowest role that has it at
     the end (owners, admins or everyone; in the accent where it's not the default) opening the role
     menu, and Reset to defaults (a text link under the cards, as the design has it). A community has no message or thread permissions: those are each
     channel's. It edits the draft until it's saved. Someone whose role can't change them (the
     owner's, as the backend has it) sees the roles only. -->
<script lang="ts">
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsValue from "@openchat/ui/src/native/SettingsValue.svelte";
    import type { UpdateCommunityState } from "@src/logic/groupOrCommunity/community.svelte";
    import { defaultCommunityPermissions } from "@src/stores/community";
    import { untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useMenuOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import {
        changedCommunityPermissions,
        COMMUNITY_PERMISSION_CARDS,
        communityPermissionRows,
        communityRoleOf,
        communityRoleOptions,
        type CommunityPermission,
    } from "./communitySettings.adapter";

    type Props = { editor: UpdateCommunityState; readOnly: boolean; context: ScreenContext };

    let { editor, readOnly, context }: Props = $props();

    // a role menu, which Android's back closes before it pops the page
    const menuChange = useMenuOverlay(untrack(() => context.overlays));

    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });
    const permissions = $derived(editor.candidateCommunity.permissions);
    const roles = $derived(communityRoleOptions(t));

    function set(key: CommunityPermission, id: string) {
        const role = communityRoleOf(id);
        if (role !== undefined) {
            editor.candidateCommunity.permissions = { ...permissions, [key]: role };
        }
    }

    function reset() {
        editor.candidateCommunity.permissions = defaultCommunityPermissions();
    }

    const changed = $derived(changedCommunityPermissions(permissions) > 0);
</script>

<div class="permissions">
    {#each COMMUNITY_PERMISSION_CARDS as card (card.card)}
        <SettingsGroup
            label={$_(
                card.card === "members"
                    ? "native.groupSettings.permissions.members"
                    : "native.communitySettings.permissions.channels",
            )}>
            {#each communityPermissionRows(permissions, card.card, t) as row (row.key)}
                <SettingsValue
                    label={row.label}
                    options={roles}
                    value={row.value}
                    accent={row.changed}
                    {readOnly}
                    onChange={(id) => set(row.key as CommunityPermission, id)}
                    onMenuChange={menuChange} />
            {/each}
        </SettingsGroup>
    {/each}

    {#if !readOnly && changed}
        <!-- the design's: a text link under the cards -->
        <button type="button" class="reset" onclick={reset}>
            {$_("native.groupSettings.permissions.reset")}
        </button>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .reset {
        align-self: center;
        min-height: var(--touch-target);
        padding: 0 var(--space-16);
        border: 0;
        background: none;
        font: var(--weight-semibold) text-size(14px) / 1 var(--font-sans);
        color: var(--accent-bright);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .permissions {
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 8px var(--space-16) 0;
    }
</style>
