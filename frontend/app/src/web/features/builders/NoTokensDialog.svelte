<!-- What Send crypto, Prize and Swap offer show someone who holds no tokens: nothing they could
     attach, and a way to the wallet's Receive, as the wallet's own empty state has.
     TODO(design): the design has no empty state for the payment builders; DialogShell and
     EmptyState with the wallet's Receive. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        /** The builder's title (a resource key). */
        title: string;
        onReceive: () => void;
        /** Reads the balances again: the builder takes this one's place once something is held. */
        onRefresh: () => void;
        refreshing: boolean;
        onClose: () => void;
    }

    let { title, onReceive, onRefresh, refreshing, onClose }: Props = $props();
</script>

<DialogShell {title} width={440} height="auto" {onClose}>
    <div class="empty">
        <EmptyState
            icon="receive"
            title={$_("builders.noTokens.title")}
            body={$_("builders.noTokens.body")}
            actionLabel="ui.walletMain.receiveTokensTitle"
            actionHandler={onReceive} />
        <Button
            label="ui.balanceCard.refresh"
            variant="secondary"
            busy={refreshing}
            onClick={onRefresh} />
    </div>
</DialogShell>

<style lang="scss">
    .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: var(--space-16) 0;
    }
</style>
