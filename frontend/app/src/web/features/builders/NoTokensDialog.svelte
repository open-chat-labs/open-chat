<!-- What Send crypto, Prize and Swap offer show someone who holds no tokens: nothing they could
     attach, and a way to the wallet's Receive, as the wallet's own empty state has.
     TODO(design): the design has no empty state for the payment builders; DialogShell and
     EmptyState with the wallet's Receive. -->
<script lang="ts">
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        /** The builder's title (a resource key). */
        title: string;
        onReceive: () => void;
        onClose: () => void;
    }

    let { title, onReceive, onClose }: Props = $props();
</script>

<DialogShell {title} width={440} height="auto" {onClose}>
    <div class="empty">
        <EmptyState
            icon="receive"
            title={$_("builders.noTokens.title")}
            body={$_("builders.noTokens.body")}
            actionLabel="ui.walletMain.receiveTokensTitle"
            actionHandler={onReceive} />
    </div>
</DialogShell>

<style lang="scss">
    .empty {
        padding: var(--space-16) 0;
    }
</style>
