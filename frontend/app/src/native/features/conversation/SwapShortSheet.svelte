<!-- Accepting a swap offer the wallet can't cover (logic/conversation/swapOffer), as the old accept
     modal's: what it needs, the balance, where to receive the token (the wallet's DepositCard) and
     Refresh, which reads the balance again. Once it's covered the question goes back to
     SwapOfferAlert's Accept.
     TODO(design): the design has no short accept; the wallet's own pieces in a sheet. -->
<script lang="ts">
    import { cryptoLookup, formatExactTokens } from "@client";
    import { copyText } from "@openchat/ui/src/lib/clipboard";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import type { SwapOfferFlow } from "@src/logic/conversation/swapOffer.svelte";
    import { _ } from "svelte-i18n";
    import type { Overlays } from "../../shell/overlays.svelte";
    import DepositCard from "../wallet/DepositCard.svelte";
    import SummaryRows from "../wallet/SummaryRows.svelte";

    type Props = {
        flow: SwapOfferFlow;
        overlays: Overlays;
        toast: (message: string) => void;
    };

    let { flow, overlays, toast }: Props = $props();

    const current = $derived.by(() => {
        const { asked, question } = flow;
        const short = asked?.action === "accept" && question?.short === true;
        return short ? { asked, message: question.message } : undefined;
    });
    // the last one stays while the sheet slides away
    let last: typeof current;
    const shown = $derived.by(() => (current === undefined ? last : (last = current)));

    const token = $derived(shown && $cryptoLookup.get(shown.asked.token1.ledger));
    let deposit = $state<DepositCard>();
    const address = $derived(deposit?.current()?.address);

    async function copy() {
        if (address !== undefined && (await copyText(address))) {
            toast($_("native.walletFlows.addressCopied"));
        }
    }

    async function refresh() {
        const asked = shown?.asked;
        if (asked === undefined || (await asked.check.refresh())) return;
        toast($_("unableToRefreshAccountBalance", { values: { token: asked.token1.symbol } }));
    }
</script>

<BottomSheet
    open={current !== undefined}
    onClose={() => flow.close()}
    title={$_("p2pSwap.insufficientBalance")}>
    {#if shown !== undefined}
        <div class="body">
            <p class="message">{interpolateNewUi($_, shown.message)}</p>
            <SummaryRows
                rows={[
                    {
                        label: $_("cryptoAccount.shortBalanceLabel"),
                        value: formatExactTokens(shown.asked.check.balance ?? 0n, shown.asked.token1),
                        warn: true,
                    },
                ]} />
            {#if token !== undefined}
                <DepositCard bind:this={deposit} {token} logo={token.logo} {overlays} />
            {/if}
        </div>
        <div class="foot">
            <Button
                label={$_("native.walletFlows.copyAddress")}
                icon="copy"
                variant="secondary"
                size="lg"
                fullWidth
                disabled={address === undefined}
                onClick={copy} />
            <Button
                label={$_("refresh")}
                icon="refresh"
                size="lg"
                fullWidth
                busy={shown.asked.check.refreshing}
                onClick={refresh} />
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-12);
    }

    .message {
        margin: 0;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .foot {
        flex: none;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--space-8);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
