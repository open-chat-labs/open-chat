<!-- In place of a community or chat the lookup found none of (router/missing): it isn't there, or the
     user can't see it. The kit's empty state, with Back. -->
<script lang="ts">
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { _ } from "svelte-i18n";

    let { onBack }: { onBack: (() => void) | undefined } = $props();
</script>

<div class="state">
    <EmptyState
        preset="no-results"
        title={$_("noAccess")}
        body={$_("noAccessText")}
        actionLabel="ui.common.back"
        actionHandler={onBack}
    />
</div>

<style lang="scss">
    .state {
        display: grid;
        place-items: center;
        height: 100%;
    }
</style>
