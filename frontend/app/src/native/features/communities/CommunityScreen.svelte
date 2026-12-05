<!-- The Communities tab's root (/community/x): a community being previewed (not joined, or lapsed), or a
     guest's, shows its preview (CommunityPreview, N8b PR 3); a member's, its page (CommunityHome, N8a: the
     header, the threads, the channels and the switcher); a spinner while the client looks it up, and the
     kit's empty state with Back once the lookup has found none (missingCommunities). -->
<script lang="ts">
    import { communitiesStore } from "@client";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { previewingCommunity } from "@src/logic/join/previewBar";
    import { navigate } from "@src/utils/navigation";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import CommunityHome from "./CommunityHome.svelte";
    import CommunityPreview from "./CommunityPreview.svelte";
    import { communityMissing } from "./missingCommunities.svelte";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "communities" }>> =
        $props();

    const community = $derived($communitiesStore.get(screen.communityId));

    // pushed over Explore (as a preview is), so Back goes there; Explore itself should it be the root
    function back() {
        if (context.back !== undefined) context.back();
        else navigate("/communities");
    }
</script>

{#if community === undefined}
    <div class="state">
        {#if communityMissing(screen.communityId)}
            <EmptyState
                preset="no-results"
                title={$_("noAccess")}
                body={$_("noAccessText")}
                actionLabel="ui.common.back"
                actionHandler={back} />
        {:else}
            <Spinner />
        {/if}
    </div>
{:else if previewingCommunity(community)}
    <CommunityPreview {community} {context} />
{:else}
    <CommunityHome {community} {context} />
{/if}

<style lang="scss">
    .state {
        display: grid;
        place-items: center;
        height: 100%;
    }
</style>
