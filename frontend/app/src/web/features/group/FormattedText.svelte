<!-- A description or rules, formatted as messages are (core/Markdown), for the group panel and
     Manage, which place and size it. -->
<script lang="ts">
    import Markdown from "@src/core/Markdown.svelte";

    let { text }: { text: string } = $props();
</script>

<div class="formatted"><Markdown inline={false} {text} /></div>

<style lang="scss">
    .formatted :global(.markdown-wrapper) {
        margin: 0;
    }

    .formatted :global(.markdown-wrapper > :first-child) {
        margin-block-start: 0;
    }

    .formatted :global(.markdown-wrapper > :last-child) {
        margin-block-end: 0;
    }
</style>
