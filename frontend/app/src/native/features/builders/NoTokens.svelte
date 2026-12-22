<!-- A payment builder's empty state (Send crypto, Prize): someone who holds no tokens gets a way to
     Receive some instead, as the wallet's own empty state does. A sheet showing it closes first
     (`onReceive`). -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import { navigate } from "@src/utils/navigation";
    import { _ } from "svelte-i18n";

    let { onReceive }: { onReceive?: () => void } = $props();
</script>

<div class="empty">
    <span class="empty-icon"></span>
    <span class="empty-title">{$_("native.builders.noTokens")}</span>
    <span class="empty-sub">{$_("native.builders.noTokensSub")}</span>
</div>
<div class="foot">
    <Button
        label={$_("native.builders.receive")}
        size="lg"
        fullWidth
        onClick={() => {
            onReceive?.();
            navigate("/wallet/receive");
        }}
    />
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .empty {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-8);
        padding: 0 var(--space-32);
        text-align: center;
    }

    .empty-icon {
        width: 40px;
        height: 40px;
        margin-bottom: var(--space-8);
        background: var(--ink-3);
        mask: var(--icon-wallet) center / contain no-repeat;
    }

    .empty-title {
        font: var(--weight-bold) text-size(17px) / 1.3 var(--font-sans);
    }

    .empty-sub {
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .foot {
        flex: none;
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
