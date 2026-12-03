<!-- What a screen reader hears while a part drawn with SkeletonBlocks loads (#10705): "Loading…",
     once, where a spinner used to say it (the blocks themselves are aria-hidden). Visually hidden. -->
<script lang="ts">
    import { useT } from "@openchat/ui/src/lib/i18n";

    const t = useT();
</script>

<span class="status" role="status">{t("ui.common.loading")}</span>

<style lang="scss">
    .status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
</style>
