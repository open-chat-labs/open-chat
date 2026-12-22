<!-- A group's or channel's quick panel while its code loads: its loading state (GroupPanelLoading:
     its controls inert or unseen, as GroupPanel's `loading` has them), with a live Close or back (the
     column's, RegionScreen's). -->
<script lang="ts">
    import GroupPanelLoading from "../../group/GroupPanelLoading.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton, onClose }: SkeletonProps = $props();
</script>

{#if skeleton.kind === "groupPanel"}
    <div class="panel">
        <GroupPanelLoading scope={skeleton.scope} back={skeleton.back} {onClose} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
