<!-- A community's settings page (native plan 12 "Community details" → Manage, on plan 11's pages),
     pushed without a URL from its details (Manage's rows, the cover's Edit) and its page's menu
     (Invite people): Edit community, Channels (ChannelsPage), User groups (UserGroupsPage), Invite
     and share (Invite people for the community), Access gates, Rules and Permissions
     (CommunitySettingsEditor, mounted once the community is in, and for Rules its rules; an error
     with Retry shows if those didn't load, and a community that isn't selected, whose rules
     nothing loads, says to open it), Bots (BotsPage). Stats is still a placeholder
     (#10373). The community is the user's (communitiesStore) and the selected one, whose rules the
     pages read; its rules are held while the screen slides out once it isn't selected. -->
<script lang="ts">
    import {
        anonUserStore,
        communitiesStore,
        selectedCommunityDetailsFailedStore,
        selectedCommunityIdStore,
        selectedCommunityRulesStore,
        type OpenChat,
        type VersionedRules,
    } from "@client";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { communityManageAccess } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import Placeholder from "../app/Placeholder.svelte";
    import { HeldWhileLeaving } from "../conversation/heldWhileLeaving";
    import InvitePeople from "../details/InvitePeople.svelte";
    import BotsPage from "../botsSettings/BotsPage.svelte";
    import ChannelsPage from "./ChannelsPage.svelte";
    import CommunityInfoPage from "./CommunityInfoPage.svelte";
    import CommunitySettingsEditor from "./CommunitySettingsEditor.svelte";
    import DetailsFailed from "./DetailsFailed.svelte";
    import UserGroupsPage from "./UserGroupsPage.svelte";
    import { communityPageTitle, communitySettingsReady } from "./communitySettings.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "community_settings" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    const community = $derived($communitiesStore.get(screen.communityId));
    const selected = $derived(
        $selectedCommunityIdStore?.communityId === screen.communityId.communityId,
    );
    // its rules, in as it's selected (the page under the details), held as it stops being
    const heldRules = new HeldWhileLeaving<VersionedRules | undefined>(undefined);
    const rules = $derived(heldRules.of(selected, $selectedCommunityRulesStore));
    // the Rules page's draft is made from them, so it waits for them: made without, it would show
    // the default rules, and saving would put those in place of the community's
    const ready = $derived(
        communitySettingsReady(
            screen.page,
            community,
            rules,
            selected,
            $selectedCommunityDetailsFailedStore,
        ),
    );
    // a member who may not change the community sees its channels, rules and gates read only
    // (the details' Info card). That holds for one whose role the permissions let create channels
    // too: they reach no Add channel here. The native plan (12, "Community details") gives members
    // read-only Channels and puts adding channels in owners' and admins' Manage, and says nothing of
    // other roles allowed to create them, so this stays as the plan draws it.
    const readOnly = $derived(
        community !== undefined &&
            communityManageAccess(client, community, $anonUserStore).kind === "about",
    );
</script>

<div class="community-settings">
    {#if ready === "failed"}
        <NativePageHeader title={communityPageTitle(screen.page, t)} onBack={context.back} />
        <DetailsFailed onRetry={() => client.retryCommunityDetails()} />
    {:else if ready === "not_selected"}
        <NativePageHeader title={communityPageTitle(screen.page, t)} onBack={context.back} />
        <p class="not-selected">{$_("native.communitySettings.rules.notSelected")}</p>
    {:else if readOnly && ready === "ready" && community !== undefined && (screen.page === "channels" || screen.page === "rules" || screen.page === "gates")}
        <CommunityInfoPage {community} {rules} page={screen.page} {context} />
    {:else if screen.page === "bots"}
        {#if community === undefined}
            <NativePageHeader title="" onBack={context.back} />
        {:else}
            <BotsPage
                title={communityPageTitle("bots", t)}
                location={community.id}
                botsHere={selected}
                webhooksHere={false}
                {context} />
        {/if}
    {:else if screen.page === "stats"}
        <!-- not built yet (#10373) -->
        <Placeholder
            title={communityPageTitle(screen.page, t)}
            detail="N7 left this page for later (#10373)"
            root={false}
            back={context.back}
            links={[]} />
    {:else if screen.page === "invite"}
        <InvitePeople target={community} {context} />
    {:else if screen.page === "channels" || screen.page === "user_groups"}
        {#if community === undefined}
            <NativePageHeader title="" onBack={context.back} />
        {:else if screen.page === "channels"}
            <ChannelsPage {community} {context} />
        {:else}
            <UserGroupsPage {community} {context} />
        {/if}
    {:else if ready === "ready" && community !== undefined}
        <CommunitySettingsEditor {community} {rules} page={screen.page} {context} />
    {:else}
        <!-- the community (for Rules, its rules too) isn't in yet: Back stays -->
        <NativePageHeader title={communityPageTitle(screen.page, t)} onBack={context.back} />
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .community-settings {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    // as User groups' intro
    .not-selected {
        margin: 0;
        padding: 8px 20px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }
</style>
