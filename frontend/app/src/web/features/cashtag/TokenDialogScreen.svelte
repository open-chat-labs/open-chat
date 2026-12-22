<!-- A token's or coin's price card, opened by a cashtag clicked in a message (`<cash-tag>`): its
     logo, name, price now, and a chart of its price over the last 7 days, and where the prices are
     from, as the old UI's card shows them (logic/cashtag). -->
<script lang="ts">
    import {
        cashtagCoinsStore,
        cryptoLookup,
        exchangeRatesLookupStore,
        formatPercentChange,
        formatUsdPrice,
        OpenChat,
        priceSourcesFor,
        priceSourceUrl,
        priceSourcesStore,
    } from "@client";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import {
        cashtagCardDetails,
        lastCardDetails,
        showsSymbol,
        TokenPriceHistory,
    } from "@src/logic/cashtag/tokenPriceCard.svelte";
    import PriceChart from "@src/core/priceChart/PriceChart.svelte";
    import { getContext } from "svelte";
    import { _, locale } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "cashtag" }>> = $props();

    const client = getContext<OpenChat>("client");
    // the card's token or coin is fixed for its life: another cashtag opens another card
    const subject = dialog.subject;
    const history = new TokenPriceHistory(client, subject);

    const known = lastCardDetails();
    const token = $derived(
        known(
            cashtagCardDetails(
                subject,
                $cryptoLookup,
                $exchangeRatesLookupStore,
                $cashtagCoinsStore,
            ),
        ),
    );
    const price = $derived(token?.usd);
    const chart = $derived(token === undefined ? undefined : history.chartData(token.symbol));
    const change = $derived(history.change);
    // where its price and chart are from, always named, and linked
    const credits = $derived(priceSourcesFor($priceSourcesStore, [token?.source, history.source]));
</script>

{#if token !== undefined}
    <!-- TODO(design): no token price card in the design (#11006) -->
    <DialogShell title={token.name} width={400} height="auto" {onClose}>
        <div class="token">
            {#if token.logo !== undefined}
                <img class="logo" src={token.logo} alt="" />
            {/if}
            {#if showsSymbol(token)}
                <span class="symbol">{token.symbol}</span>
            {/if}
        </div>
        {#if price !== undefined}
            <p class="price">{formatUsdPrice(price)}</p>
        {:else}
            <p class="none">{$_("cashtag.noPrice")}</p>
        {/if}
        {#if change !== undefined}
            <p class="change" class:falling={change < 0}>
                {$_("cashtag.change7d", { values: { change: formatPercentChange(change) } })}
            </p>
        {/if}
        <!-- no chart at all when the history couldn't be loaded -->
        {#if history.history.kind !== "error"}
            <div class="chart">
                {#if history.history.kind === "loading"}
                    <Spinner />
                {:else if chart !== undefined}
                    <PriceChart
                        data={chart}
                        label={$_("cashtag.chartLabel", { values: { symbol: token.symbol } })}
                        locale={$locale ?? "en"} />
                {:else}
                    <p class="none">{$_("cashtag.noHistory")}</p>
                {/if}
            </div>
        {/if}
        {#each credits as credit}
            <a
                class="credit"
                href={priceSourceUrl(credit, subject)}
                target="_blank"
                rel="noopener noreferrer"
                >{$_("cashtag.priceDataBy", { values: { source: credit.name } })}</a>
        {/each}
    </DialogShell>
{/if}

<style lang="scss">
    .token {
        display: flex;
        align-items: center;
        gap: var(--space-10);
    }

    .logo {
        width: 40px;
        height: 40px;
        border-radius: var(--radius-circle);
    }

    .symbol {
        font: var(--weight-semibold) var(--text-base) / 1.2 var(--font-sans);
        color: var(--ink-2);
    }

    p {
        margin: 0;
    }

    .price {
        margin-block-start: var(--space-16);
        font: var(--weight-bold) var(--text-2xl) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .change {
        margin-block-start: var(--space-4);
        font: var(--weight-semibold) var(--text-sm) / 1.4 var(--font-sans);
        color: var(--status-online);
    }

    .change.falling {
        color: var(--status-danger);
    }

    .none {
        font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }

    .credit {
        display: block;
        margin-block-start: var(--space-8);
        font: var(--weight-regular) var(--text-xs) / 1.4 var(--font-sans);
        color: var(--ink-3);
        text-decoration: underline;
    }

    .chart {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 120px;
        margin-block-start: var(--space-16);
    }
</style>
