<!-- A reaction's emoji, wherever a reaction shows (ReactionChips' chips and popover, ActivityRow): the emoji itself, or
     an image emoji (a custom one, `url`) loaded only once it's near the viewport. By hand (2026-12-03). -->
<script lang="ts">
  import type { Reaction } from './ReactionChips.svelte';

  interface Props {
    reaction: Pick<Reaction, 'emoji' | 'url' | 'name'>;
    /** An image emoji's size in px (a character's is its font's). */
    size?: number;
  }

  let { reaction, size = 16 }: Props = $props();
</script>

{#if reaction.url}<img
    class="image-emoji"
    src={reaction.url}
    alt={reaction.name ?? reaction.emoji}
    style:width="{size}px"
    style:height="{size}px"
    loading="lazy"
    decoding="async"
  />{:else}{reaction.emoji}{/if}

<style lang="scss">
  .image-emoji {
    flex: none;
    display: block;
    object-fit: contain;
  }
</style>
