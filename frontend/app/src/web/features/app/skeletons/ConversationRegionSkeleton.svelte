<!-- A conversation while its screen's code loads: its loading state (ConversationSkeleton). The
     region's toolbar draws the panel toggle (and a narrow screen's Back) over it meanwhile. -->
<script lang="ts">
    import ConversationSkeleton from "../../conversation/ConversationSkeleton.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();
</script>

{#if skeleton.kind === "conversation"}
    <ConversationSkeleton kind={skeleton.header} backRoom={skeleton.backRoom} />
{/if}
