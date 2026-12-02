<!-- A region's skeleton while its screen's code loads (regionSkeleton, #10705): the list it's about
     to show, where the screen will draw it (the chat list under its header and search, the
     messages at the bottom of the conversation), after the skeletons' delay. -->
<script lang="ts">
    import Skeleton from "@openchat/ui/src/lib/components/Skeleton.svelte";
    import { SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";
    import MessagesSkeleton from "../conversation/MessagesSkeleton.svelte";
    import type { RegionSkeleton } from "./regionSkeleton";

    let { kind }: { kind: RegionSkeleton } = $props();
</script>

{#if kind === "message"}
    <div class="messages"><MessagesSkeleton /></div>
{:else}
    <div class="list {kind}">
        <Skeleton variant={kind} count={kind === "token" ? 5 : 8} delay={SKELETON_DELAY_MS} />
    </div>
{/if}

<style lang="scss">
    .messages {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .list {
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        padding: var(--space-10);
        background: var(--surface-1);

        // ChatListPanel's rows start under its header (54px) and its search field
        &.chat {
            padding-top: calc(var(--space-10) * 3 + 54px + var(--control-xl));
        }
    }
</style>
