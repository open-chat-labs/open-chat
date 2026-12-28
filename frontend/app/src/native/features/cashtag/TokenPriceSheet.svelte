<!-- A token's or coin's price card in a sheet, opened by a cashtag (`<cash-tag>`) or a price chart's
     token tapped on any screen: its logo and symbol, its price now, a chart of its price over the
     last 7 days, and where the prices are from, as the web's TokenDialogScreen shows them
     (logic/cashtag).
     TODO(design): no token price card in the design (#11006); the web card's layout in a BottomSheet. -->
<script lang="ts">
    import {
        cashtagCoinsStore,
        cryptoLookup,
        exchangeRatesLookupStore,
        formatPercentChange,
        formatUsdPrice,
        priceSourcesFor,
        priceSourcesStore,
        priceSourceUrl,
        type OpenChat,
        type PriceSubject,
    } from "@client";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import PriceChart from "@src/core/priceChart/PriceChart.svelte";
    import {
        cashtagCardDetails,
        lastCardDetails,
        showsSymbol,
        TokenPriceHistory,
    } from "@src/logic/cashtag/tokenPriceCard.svelte";
    import type { CashtagClickedEvent } from "@src/web-components/cashTag";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const client = getContext<OpenChat>("client");

    type Card = {
        subject: PriceSubject;
        history: TokenPriceHistory;
        known: ReturnType<typeof lastCardDetails>;
    };
    // the last one stays while the sheet slides away
    let card = $state.raw<Card>();
    let asked = $state(false);

    const token = $derived(
        card?.known(
            cashtagCardDetails(
                card.subject,
                $cryptoLookup,
                $exchangeRatesLookupStore,
                $cashtagCoinsStore,
            ),
        ),
    );
    const open = $derived(asked && token !== undefined);

    useOverlay(
        untrack(() => overlays),
        () => open,
        close,
    );

    function close() {
        asked = false;
    }

    $effect(() => {
        const opened = (e: Event) => {
            const subject = (e as CustomEvent<CashtagClickedEvent>).detail;
            card = {
                subject,
                history: new TokenPriceHistory(client, subject),
                known: lastCardDetails(),
            };
            asked = true;
        };
        document.body.addEventListener("cashtag-clicked", opened);
        return () => document.body.removeEventListener("cashtag-clicked", opened);
    });
</script>

<BottomSheet {open} onClose={close} title={token?.name ?? ""}>
    {#if card !== undefined && token !== undefined}
        {@const { subject, history } = card}
        {@const change = history.change}
        {@const chart = history.chartData(token.symbol)}
        <div class="body">
            <div class="token">
                {#if token.logo !== undefined}
                    <img class="logo" src={token.logo} alt="" />
                {/if}
                {#if showsSymbol(token)}
                    <span class="symbol">{token.symbol}</span>
                {/if}
            </div>
            {#if token.usd !== undefined}
                <p class="price">{formatUsdPrice(token.usd)}</p>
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
            <!-- where its price and chart are from, always named, and linked -->
            {#each priceSourcesFor( $priceSourcesStore, [token.source, history.source], ) as credit}
                <a
                    class="credit"
                    href={priceSourceUrl(credit, subject)}
                    target="_blank"
                    rel="noopener noreferrer"
                    >{$_("cashtag.priceDataBy", { values: { source: credit.name } })}</a>
            {/each}
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: var(--space-4) var(--space-16) calc(var(--safe-bottom) + 16px);
    }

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
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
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
        font: var(--weight-semibold) text-size(14px) / 1.4 var(--font-sans);
        color: var(--status-online);

        &.falling {
            color: var(--status-danger);
        }
    }

    .none {
        font: var(--weight-regular) text-size(14px) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }

    .credit {
        display: block;
        margin-block-start: var(--space-8);
        font: var(--weight-regular) text-size(12px) / 1.4 var(--font-sans);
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
