<!-- One shape standing in for data still loading in a screen's real chrome (#10705): a line of
     text (SkeletonText's bar, without its label: the host announces once, SkeletonStatus), a
     circle (a picture) or a block (a field, a board), with the library's skeleton-shape (the
     shimmer, a still tint under reduced motion). It waits SKELETON_DELAY_MS, then fades in, as
     Skeleton's rows do, so a load that's quicker never shows it; a host carrying on a wait
     shortens it (--skeleton-delay-from, --skeleton-fade), and it keeps the wait it mounted with
     (pinSkeletonWait). Plain markup and the library's mixin only. -->
<script lang="ts">
    import { pinSkeletonWait, SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";
    import { skeletonBlockSize, type SkeletonShape } from "./skeletonBlock";

    interface Props {
        shape?: SkeletonShape;
        /** Any CSS length; a line's and a block's default to the full width. */
        width?: string;
        /** Any CSS length; a line's is a text line's bar, a circle's its width. */
        height?: string;
        /** Any CSS length, for a block (a card's corners). */
        radius?: string;
    }

    let { shape = "line", width, height, radius }: Props = $props();

    const size = $derived(skeletonBlockSize(shape, width, height));
</script>

<span
    class="skeleton-block {shape}"
    {@attach pinSkeletonWait}
    style:--skeleton-delay="{SKELETON_DELAY_MS}ms"
    style:width={size.width}
    style:height={size.height}
    style:border-radius={radius}
    aria-hidden="true"></span>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .skeleton-block {
        display: block;
        flex: none;
        max-width: 100%;
        box-sizing: border-box;
        @include skeleton-shape;
    }

    .line {
        border-radius: 6px;
    }

    .circle {
        border-radius: 50%;
    }

    .block {
        border-radius: var(--radius-lg);
    }
</style>
