<!-- Activity while its screen's code loads: the library's panel itself, loading, so its rows sit
     where the screen's will; inert, as its tabs and buttons would do nothing yet. -->
<script lang="ts">
    import ActivityPanel from "@openchat/ui/src/features/components/ActivityPanel.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();
    const nothing = () => {};
</script>

<div class="panel" inert>
    <ActivityPanel
        items={[]}
        build={(item) => item}
        loading
        onMarkRead={nothing}
        onMarkAllRead={nothing}
        onBack={skeleton.kind === "activity" && skeleton.back ? nothing : undefined} />
</div>

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
