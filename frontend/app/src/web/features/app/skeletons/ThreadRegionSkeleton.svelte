<!-- An open thread while it loads (its screen's code, or its chat and root): its loading state
     (ThreadSkeleton), with Back / Close where the column can close it already. -->
<script lang="ts">
    import ThreadSkeleton from "../../thread/ThreadSkeleton.svelte";
    import type { SkeletonProps } from "../skeletons";

    let { onClose, chatName }: SkeletonProps = $props();
</script>

<ThreadSkeleton {onClose} {chatName} />
