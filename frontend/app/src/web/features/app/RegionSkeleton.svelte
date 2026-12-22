<!-- A region while it waits (regionSkeleton, #10705): what the screen shows while its data loads,
     so the screen takes over without anything moving. Each kind is drawn by a module of its own
     (skeletons.ts, `skeletons/`: the chat list's, activity's and the wallet's library panels
     loading, the conversation's and the thread's loading states), kept out of the app's eager
     chunk and preloaded as the app starts; until it's in, RegionFrame's plain shapes show at once,
     so the region is never blank. What replaces the frame carries on its wait (skeletonWait). -->
<script lang="ts">
    import { untrack } from "svelte";
    import RegionFrame from "./RegionFrame.svelte";
    import type { RegionSkeleton } from "./regionSkeleton";
    import { skeletonLoader } from "./skeletons";
    import { skeletonWaitStyle } from "./skeletonWait";

    interface Props {
        skeleton: RegionSkeleton;
        onClose?: () => void;
        chatName?: string;
    }

    let { skeleton, onClose, chatName }: Props = $props();

    // when the region started waiting: the frame's skeleton counts its delay from here, and so
    // does the module's that replaces it
    const start = performance.now();

    const loader = $derived(skeletonLoader(skeleton.kind));
    $effect(() => {
        const wanted = loader;
        untrack(() => wanted.want());
    });
    // read as the module arrives
    const wait = $derived(loader.module ? skeletonWaitStyle(performance.now() - start) : "");
</script>

{#if loader.module}
    <div class="carry" style={wait}>
        <loader.module.default {skeleton} {onClose} {chatName} />
    </div>
{:else}
    <RegionFrame {skeleton} />
{/if}

<style lang="scss">
    .carry {
        display: contents;
    }
</style>
