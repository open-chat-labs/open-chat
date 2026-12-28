<!-- A price chart a bot sent (`price_chart_content`), drawn in the conversation through
     MessageGroup's `customContent` (#11201): the web card's on the shared logic (logic/priceChart),
     as wide as a phone's column. Its title, each token's latest price and change, the chart, which
     the reader explores with a finger along it, and where its prices are from. A token raises
     `cashtag-clicked`, as a cashtag does, for its price card (#11208).
     TODO(design): no price chart card in the design; the web card's layout. -->
<script lang="ts">
    import { formatPercentChange, formatUsdPrice, type PriceChartContent } from "@client";
    import {
        PRICE_CHART_COLOURS,
        priceChartCredit,
        priceChartTokens,
        type PriceChartData,
    } from "@src/logic/priceChart/priceChart.svelte";
    import PriceChart from "@src/core/priceChart/PriceChart.svelte";
    import { cashtagClickedEvent } from "@src/web-components/cashTag";
    import { _, locale } from "svelte-i18n";

    interface Props {
        content: PriceChartContent;
    }

    let { content }: Props = $props();

    let data: PriceChartData = $derived({
        series: content.series,
        start: content.start,
        end: content.end,
    });
    let tokens = $derived(priceChartTokens(content));
    // eg. "Price data by ICPSwap and CoinGecko", each source's name its link
    const SOURCES = "\u0000";
    let credit = $derived(
        priceChartCredit(
            $_("cashtag.priceDataBy", { values: { source: SOURCES } }),
            SOURCES,
            content.sources,
            $locale ?? "en",
        ),
    );
</script>

<section class="price-chart-card">
    <p class="title">{content.title}</p>
    <div class="tokens">
        {#each tokens as token, i}
            <button
                class="token"
                onclick={(ev) =>
                    ev.currentTarget.dispatchEvent(cashtagClickedEvent(token.series.token))}>
                <!-- one token is named by the title, so it's just its price and change -->
                {#if tokens.length > 1}
                    <span class="swatch" style:background-color={PRICE_CHART_COLOURS[i]}></span>
                    <span class="symbol">{token.series.symbol}</span>
                {/if}
                <span class="price">{formatUsdPrice(token.usd)}</span>
                {#if token.change !== undefined}
                    <span class="change" class:falling={token.change < 0}
                        >{formatPercentChange(token.change)}</span>
                {/if}
            </button>
        {/each}
    </div>
    <!-- a drag along the chart reads it, so it isn't the message's swipe or long press -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="chart" onpointerdown={(ev) => ev.stopPropagation()}>
        <PriceChart {data} label={content.title} locale={$locale ?? "en"} />
    </div>
    {#if credit.length > 0}
        <p class="credit">
            {#each credit as part}
                {#if part.kind === "text"}{part.text}{:else}<a
                        href={part.source.url}
                        target="_blank"
                        rel="noopener noreferrer">{part.source.name}</a
                    >{/if}
            {/each}
        </p>
    {/if}
</section>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .price-chart-card {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
        padding: var(--space-12) var(--space-14);
        border-radius: 16px;
        background: var(--surface-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink);
        overflow-wrap: anywhere;
    }

    .title {
        margin: 0;
        font-weight: var(--weight-semibold);
    }

    .tokens {
        display: flex;
        flex-wrap: wrap;
        gap: 0 var(--space-16);
    }

    .token {
        display: inline-flex;
        align-items: center;
        gap: var(--space-6);
        min-height: 32px;
        padding: 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        font-size: text-size(13px);
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .swatch {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }

    .symbol {
        font-weight: var(--weight-semibold);
    }

    .change {
        color: var(--status-online);

        &.falling {
            color: var(--status-danger);
        }
    }

    .chart {
        width: 100%;
        height: 160px;
        margin: var(--space-8) 0 var(--space-4);
    }

    .credit {
        margin: 0;
        font-size: text-size(12px);
        color: var(--ink-3);

        a {
            color: inherit;
            text-decoration: underline;
        }
    }
</style>
