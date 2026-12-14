<!-- In place of what a settings page shows from the selected community's details, when they didn't
     load (selectedCommunityDetailsFailedStore): the native tree's error, whose Retry loads them
     again. -->
<script lang="ts">
    import type { OpenChat } from "@client";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    const client = getContext<OpenChat>("client");
</script>

<div class="state">
    <EmptyState
        preset="error"
        title={$_("unexpectedError")}
        body={$_("regionLoadFailed")}
        actionLabel="ui.common.retry"
        actionHandler={() => client.retryCommunityDetails()} />
</div>

<style lang="scss">
    .state {
        flex: 1;
        display: grid;
        place-items: center;
    }
</style>
