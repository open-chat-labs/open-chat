<!-- A message list's first messages loading (#10705): the library's message skeleton, laid out as
     the list lays out its runs (its gutter, the newest at the bottom), after the skeletons' delay so
     a load from the cache never shows it. It fills the space it's given. -->
<script lang="ts">
    import Skeleton from "@openchat/ui/src/lib/components/Skeleton.svelte";
    import { SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";
    import { MESSAGE_SKELETON_ROWS } from "./messagesLoading";

    interface Props {
        /** How many runs (`messageSkeletonRows`). */
        count?: number;
    }

    let { count = MESSAGE_SKELETON_ROWS }: Props = $props();
</script>

<div class="messages-skeleton">
    <Skeleton variant="message" {count} delay={SKELETON_DELAY_MS} />
</div>

<style lang="scss">
    .messages-skeleton {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        overflow: hidden;
        padding: 0 var(--message-list-gutter, var(--space-24)) var(--space-16);
    }
</style>
