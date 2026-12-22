<script lang="ts">
    import type { OpenChat, P2PSwapContent } from "@client";
    import { cryptoLookup, swapLeg, swapTokens } from "@client";
    import { _ } from "svelte-i18n";
    import Overlay from "../Overlay.svelte";
    import ModalContent from "../ModalContent.svelte";
    import ProgressSteps from "../ProgressSteps.svelte";
    import { swapProgress } from "@src/logic/conversation/swapProgress";
    import { getContext } from "svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import { i18nKey } from "../../i18n/i18n";

    const client = getContext<OpenChat>("client");

    interface Props {
        senderId: string;
        content: P2PSwapContent;
        onClose: () => void;
    }

    let { senderId, content, onClose }: Props = $props();

    let progress = $derived(swapProgress(content));

    function toUser(userId: string): string {
        return `@UserId(${userId})`;
    }
    // an escrow transaction, on its own token's ledger
    function txnUrl(txn: bigint | undefined, ledger: string): string | undefined {
        return txn === undefined ? undefined : client.buildTransactionUrl(txn, ledger);
    }
    let tokens = $derived(swapTokens(content, $cryptoLookup));
    let leg0 = $derived(swapLeg(tokens.token0, content.token0Amount, $_("unknown")));
    let leg1 = $derived(swapLeg(tokens.token1, content.token1Amount, $_("unknown")));
    let labelValues = $derived({
        token0: leg0.symbol,
        token1: leg1.symbol,
        amount0: leg0.amount,
        amount1: leg1.amount,
        user0: toUser(senderId),
        user1: progress.takenBy === undefined ? undefined : toUser(progress.takenBy),
        token0TxnIn: client.buildTransactionUrl(content.token0TxnIn, content.token0.ledger),
        token0TxnOut: txnUrl(progress.token0TxnOut, content.token0.ledger),
        token1TxnIn: txnUrl(progress.token1TxnIn, content.token1.ledger),
        token1TxnOut: txnUrl(progress.token1TxnOut, content.token1.ledger),
    });
    let title = $derived(i18nKey("p2pSwap.swapTokenTo", labelValues));
</script>

<Overlay dismissible {onClose}>
    <ModalContent hideFooter>
        {#snippet header()}
            <Translatable resourceKey={title} />
        {/snippet}
        {#snippet body()}
            <div class="p2p-swap-progress">
                <ProgressSteps steps={progress.steps} {labelValues} result={progress.result} />
            </div>
        {/snippet}
    </ModalContent>
</Overlay>

<style lang="scss">
    :global(.p2p-swap-progress .markdown-wrapper a) {
        color: unset;
        text-decoration: none;
        &:hover {
            text-decoration: underline;
        }
    }
</style>
