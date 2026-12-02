<!-- A region while its screen's code loads (regionSkeleton, #10705): what the screen shows while
     its data loads, so the screen takes over without anything moving. Each kind is drawn by a
     module of its own (skeletons.ts, `skeletons/`), loaded with the screen's code rather than
     with the app's: the chat list's, activity's and the wallet's library panels loading and inert,
     the conversation's and the thread's loading states. Nothing shows until that module is in
     (it's within the skeletons' own delay on a normal load). -->
<script lang="ts">
    import { untrack } from "svelte";
    import type { RegionSkeleton } from "./regionSkeleton";
    import { skeletonLoader } from "./skeletons";

    interface Props {
        skeleton: RegionSkeleton;
        onClose?: () => void;
        chatName?: string;
    }

    let { skeleton, onClose, chatName }: Props = $props();

    const loader = $derived(skeletonLoader(skeleton.kind));
    $effect(() => {
        const wanted = loader;
        untrack(() => wanted.want());
    });
</script>

{#if loader.module}
    <loader.module.default {skeleton} {onClose} {chatName} />
{/if}
