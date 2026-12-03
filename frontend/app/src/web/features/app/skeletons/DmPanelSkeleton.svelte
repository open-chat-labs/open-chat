<!-- A DM's panel while its code loads: its loading state (DmPanelLoading), inert, as its buttons
     would do nothing yet. -->
<script lang="ts">
    import DmPanelLoading from "../../dm/DmPanelLoading.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();
</script>

{#if skeleton.kind === "dmPanel"}
    <div class="panel" inert>
        <DmPanelLoading />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
