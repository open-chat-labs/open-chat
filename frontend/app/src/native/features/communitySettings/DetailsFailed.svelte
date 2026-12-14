<!-- In place of what a settings page shows from the selected community's or chat's details, when they
     didn't load (selectedCommunityDetailsFailedStore, selectedChatDetailsFailedStore): the native
     tree's error, whose Retry (`onRetry`) loads them again. -->
<script lang="ts">
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { _ } from "svelte-i18n";

    let { onRetry }: { onRetry: () => void } = $props();
</script>

<div class="state">
    <EmptyState
        preset="error"
        title={$_("unexpectedError")}
        body={$_("regionLoadFailed")}
        actionLabel="ui.common.retry"
        actionHandler={onRetry} />
</div>

<style lang="scss">
    .state {
        flex: 1;
        display: grid;
        place-items: center;
    }
</style>
