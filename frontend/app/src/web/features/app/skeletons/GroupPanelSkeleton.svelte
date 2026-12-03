<!-- A group's or channel's quick panel while its code loads: its loading state (GroupPanelLoading),
     inert, as its buttons would do nothing yet. -->
<script lang="ts">
    import GroupPanelLoading from "../../group/GroupPanelLoading.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();
</script>

{#if skeleton.kind === "groupPanel"}
    <div class="panel" inert>
        <GroupPanelLoading scope={skeleton.scope} back={skeleton.back} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
