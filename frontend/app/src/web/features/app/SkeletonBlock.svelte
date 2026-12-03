<!-- One shimmering shape standing in for data still loading (#10705): a line of text, a circle (a
     picture, a ring) or a block (a card, a board), with the library's skeleton shimmer (a still tint
     under reduced motion). It waits the skeletons' delay, then fades in, as Skeleton's rows do, so a
     load that's quicker never shows it (a host carrying on a wait shortens it:
     --skeleton-delay-from, --skeleton-fade). Plain markup and the library's mixin only. -->
<script lang="ts">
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
        @include skeleton-shimmer;
        // Skeleton's wait, then its fade in, alongside the shimmer
        animation:
            skeleton-block-in var(--skeleton-fade, 220ms) ease-out
                var(--skeleton-delay-from, 300ms) both,
            oc-shimmer 1.4s ease-in-out infinite;

        @include reduced-motion {
            animation: skeleton-block-in 1ms linear var(--skeleton-delay-from, 300ms) both;
        }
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

    @keyframes skeleton-block-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
</style>
