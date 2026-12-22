<!-- The composer's "+" → Swap (native plan 08, design notes §3.4), pushed over the chat, for Diamond
     members (anyone else gets Diamond, ConversationScreen), in the design's layout with the web's
     choices (#10376): You offer (an amount, its token from the sheet of tokens held, its balance)
     over You want (any token; the arrow between swaps them when the one asked for is held), the
     price (Market, +2%, +5%, +10%: what's asked follows what's offered until it's typed by hand),
     how long the offer stays open (the web's six lengths as 3 × 2 chips), the rate and how far it is
     from the market, what it takes in fees, the escrow note, and, pinned, the button, which says
     what's missing, then Attach offer. Attaching asks first, as the web's does (it locks the
     tokens offered for as long as the offer is open), then the offer goes into the draft and the
     screen goes back to the chat, where the composer's chip shows it and Send funds it (asking for
     the PIN). From the chip's Edit it opens with what the offer holds. The rules are the web's
     (SwapOfferForm, logic/wallet; logic/builders/swap; the library's lib/swapOffer). Someone who
     holds no tokens gets a way to Receive instead. -->
<script lang="ts">
    import {
        conversionLedgers,
        cryptoBalanceStore,
        cryptoLookup,
        cryptoTokensSorted,
        exchangeRatesLookupStore,
        formatExactTokens,
        formatTokens,
        isDiamondStore,
        lastCryptoSent,
        LEDGER_CANISTER_ICP,
        validateTokenInput,
        walletConfigStore,
        walletTokensSorted,
        type AttachmentContent,
        type CryptocurrencyDetails,
        type MessageContext,
        type TokenInfo,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import { capAmount } from "@openchat/ui/src/lib/amount";
    import { SWAP_PRICES, swapAsk, swapVsMarket } from "@openchat/ui/src/lib/swapOffer";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { stagedSwapOffer, swapDepositFees, SWAP_EXPIRIES } from "@src/logic/builders/swap";
    import { walletCatalogue } from "@src/logic/wallet/walletCatalogue.svelte";
    import { SwapOfferForm, type TypedSwapOffer } from "@src/logic/wallet/swapOfferForm.svelte";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import { walletCurrency } from "@src/stores/settings";
    import { untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import { DIAMOND_SCREEN } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import { cleanAmount, decimalPoint, displayValue, tokenFace } from "../wallet/flows.adapter";
    import SummaryRows, { type SummaryRow } from "../wallet/SummaryRows.svelte";
    import SupportedTokensSheet from "../wallet/SupportedTokensSheet.svelte";
    import { walletFigures } from "../wallet/wallet.adapter";
    import { builderHost } from "./builderHost";
    import Chip from "./Chip.svelte";
    import NoTokens from "./NoTokens.svelte";

    type Props = {
        messageContext: MessageContext;
        context: ScreenContext;
        /** The staged offer the chip's Edit opened it with. */
        editing?: AttachmentContent;
    };

    let { messageContext, context, editing }: Props = $props();

    const overlays = untrack(() => context.overlays);
    // the composer that opened it, told once the offer is attached (its attach panel goes too)
    const host = builderHost();
    const form = new SwapOfferForm<undefined>();

    // a staged offer being edited keeps what it holds (the web's reading of it)
    const staged = untrack(() =>
        stagedSwapOffer(editing, $cryptoLookup, $exchangeRatesLookupStore, (key, values) =>
            $_(key, { values }),
        ),
    );

    // amounts here are never veiled: they're being typed and checked
    const figures = $derived(
        walletFigures(
            walletCatalogue.tokens,
            panelSettings($walletConfigStore),
            conversionLedgers,
            $exchangeRatesLookupStore,
            { currency: $walletCurrency, veiled: false, locale: $locale ?? "en" },
        ),
    );

    // the tokens held, which can be offered (an edited offer's too, to keep it); any can be asked for
    const held = $derived(
        new Set(
            $walletTokensSorted
                .filter((t) => t.balance > 0n || t.ledger === staged?.draft.give)
                .map((t) => t.ledger),
        ),
    );

    // a new offer starts from the token last sent, else the first held, asking for the next one
    let give = $state(
        untrack(() => {
            if (staged !== undefined) return staged.draft.give;
            const first = lastCryptoSent.value ?? LEDGER_CANISTER_ICP;
            return held.has(first) ? first : ([...held][0] ?? first);
        }),
    );
    let get = $state(
        untrack(
            () =>
                staged?.draft.get ??
                $cryptoTokensSorted.find((t) => t.ledger !== give)?.ledger ??
                LEDGER_CANISTER_ICP,
        ),
    );
    let amountText = $state(untrack(() => staged?.draft.amt ?? ""));
    let wantText = $state(untrack(() => staged?.draft.want ?? ""));
    let dur = $state(untrack(() => staged?.draft.dur ?? 2));
    // the price chosen over the market, or none once what's asked is typed by hand
    let prem = $state<number | null>(untrack(() => (staged === undefined ? 0 : null)));

    const giveToken = $derived($cryptoLookup.get(give));
    const getToken = $derived($cryptoLookup.get(get));
    const giveFace = $derived(tokenFace(figures, give));
    const getFace = $derived(tokenFace(figures, get));
    const balance = $derived($cryptoBalanceStore.get(give) ?? 0n);
    const prices = $derived({
        give: $exchangeRatesLookupStore.get(give)?.toUSD ?? 0,
        get: $exchangeRatesLookupStore.get(get)?.toUSD ?? 0,
    });

    const info = (t: CryptocurrencyDetails): TokenInfo => ({
        ledger: t.ledger,
        symbol: t.symbol,
        decimals: t.decimals,
        fee: t.transferFee,
    });

    const typed = $derived.by((): TypedSwapOffer | undefined =>
        giveToken === undefined || getToken === undefined
            ? undefined
            : {
                  give: info(giveToken),
                  get: info(getToken),
                  balance,
                  amountText,
                  wantText,
                  expiresInMs: SWAP_EXPIRIES[dur][0],
              },
    );
    const block = $derived(typed === undefined ? "offer" : form.block(typed));

    const units = (text: string, t: CryptocurrencyDetails | undefined) =>
        t === undefined ? 0n : validateTokenInput(text, t.decimals).amount;
    const whole = (n: bigint, t: CryptocurrencyDetails | undefined) =>
        t === undefined ? 0 : Number(n) / 10 ** t.decimals;
    const amountOf = (n: bigint, t: CryptocurrencyDetails | undefined) =>
        t === undefined ? "" : formatExactTokens(n, t);

    const offered = $derived(units(amountText, giveToken));
    const asked = $derived(units(wantText, getToken));
    const fees = $derived(giveToken === undefined ? 0n : swapDepositFees(giveToken));

    // what's asked follows what's offered at the price chosen
    function ask() {
        if (prem === null || getToken === undefined) return;
        wantText = swapAsk(whole(offered, giveToken), prices, prem, getToken.decimals) ?? wantText;
    }

    function amountTyped(e: Event & { currentTarget: HTMLInputElement }) {
        const clean = cleanAmount(
            e.currentTarget.value,
            giveToken?.decimals ?? 8,
            decimalPoint(figures.locale),
        );
        if (e.currentTarget.value !== clean) e.currentTarget.value = clean;
        amountText = clean;
        ask();
    }

    function wantTyped(e: Event & { currentTarget: HTMLInputElement }) {
        const clean = cleanAmount(
            e.currentTarget.value,
            getToken?.decimals ?? 8,
            decimalPoint(figures.locale),
        );
        if (e.currentTarget.value !== clean) e.currentTarget.value = clean;
        wantText = clean;
        prem = null;
    }

    function price(premium: number) {
        prem = premium;
        ask();
    }

    // the offer turned round, where the token asked for is held
    const canFlip = $derived(held.has(get));
    // an amount kept across a change of token keeps no more decimals than its new token has, so
    // what's sent is what's shown
    const decimalsOf = (ledger: string) => $cryptoLookup.get(ledger)?.decimals ?? 8;

    function flip() {
        if (!canFlip) return;
        [give, get] = [get, give];
        [amountText, wantText] = [
            capAmount(wantText, decimalsOf(give)),
            capAmount(amountText, decimalsOf(get)),
        ];
        prem = null;
    }

    const vs = $derived(swapVsMarket(whole(offered, giveToken), whole(asked, getToken), prices));
    const vsText = $derived(
        vs === undefined
            ? "—"
            : Math.abs(vs) < 1
              ? $_("native.builders.swap.atMarket")
              : $_(
                    vs > 0
                        ? "native.builders.swap.aboveMarket"
                        : "native.builders.swap.belowMarket",
                    {
                        values: { pct: Math.abs(vs) },
                    },
                ),
    );

    const rows = $derived.by((): SummaryRow[] => [
        {
            label: $_("native.builders.swap.yourRate"),
            value:
                offered > 0n && asked > 0n && giveToken !== undefined && getToken !== undefined
                    ? `1 ${giveToken.symbol} = ${Number(
                          (whole(asked, getToken) / whole(offered, giveToken)).toPrecision(4),
                      )} ${getToken.symbol}`
                    : "—",
        },
        {
            label: $_("native.builders.swap.vsMarket"),
            value: vsText,
            warn: vs !== undefined && vs <= -5,
        },
        { label: $_("native.builders.swap.fees"), value: amountOf(fees, giveToken) },
    ]);

    const note = (side: "give" | "get"): { text: string; warn: boolean } => {
        if (side === "give" && block === "balance") {
            return { text: $_("native.walletFlows.overBalance"), warn: true };
        }
        const n = side === "give" ? offered : asked;
        if (n <= 0n) {
            return {
                text: $_(
                    side === "give"
                        ? "native.builders.swap.whatYouPutIn"
                        : "native.builders.swap.whatYouWant",
                ),
                warn: false,
            };
        }
        const usd =
            side === "give" ? whole(n, giveToken) * prices.give : whole(n, getToken) * prices.get;
        return { text: `≈ ${displayValue(figures, usd)}`, warn: false };
    };

    const cta = $derived.by((): string => {
        switch (block) {
            case "offer":
                return $_("native.builders.swap.enterOffer");
            case "minimum":
                return $_("native.builders.swap.atLeast", {
                    values: { amount: amountOf((giveToken?.transferFee ?? 0n) * 10n, giveToken) },
                });
            case "balance":
                return $_("native.builders.swap.notEnough", {
                    values: { symbol: giveToken?.symbol ?? "" },
                });
            case "want":
                return $_("native.builders.swap.enterWant");
            case "same":
                return $_("native.builders.swap.sameToken");
            default:
                return $_("native.builders.swap.attach");
        }
    });

    // ---- the token sheets

    let sheet = $state<"give" | "get" | undefined>();
    function picked(id: string) {
        if (sheet === "give") {
            give = id;
            amountText = capAmount(amountText, decimalsOf(id));
        } else {
            get = id;
            wantText = capAmount(wantText, decimalsOf(id));
        }
        sheet = undefined;
        if (prem !== null) wantText = "";
        ask();
    }

    // ---- attaching: asked first, as it locks the tokens offered

    let confirming = $state(false);
    useOverlay(
        overlays,
        () => sheet !== undefined || confirming,
        () => {
            sheet = undefined;
            confirming = false;
            form.back();
        },
    );

    function attach() {
        if (typed === undefined || block !== undefined) return;
        switch (form.review(typed, $isDiamondStore, undefined)) {
            case "upgrade":
                // no longer a Diamond member: only they can make an offer
                context.push(DIAMOND_SCREEN);
                return;
            case "invalid":
                context.toast($_("builders.paymentRefused"));
                return;
            case "confirm":
                confirming = true;
        }
    }

    function confirm() {
        confirming = false;
        if (!form.confirm(messageContext)) return;
        host?.done();
        context.back?.();
    }

    function cancel() {
        confirming = false;
        form.back();
    }
</script>

{#snippet side(which: "give" | "get")}
    {@const face = which === "give" ? giveFace : getFace}
    {@const n = note(which)}
    <div class="side">
        <span class="side-head">
            <span
                >{$_(
                    which === "give"
                        ? "native.builders.swap.youOffer"
                        : "native.builders.swap.youWant",
                )}</span
            >
            {#if which === "give"}
                <span class="side-balance">
                    {$_("native.walletFlows.balance", {
                        values: { amount: formatTokens(balance, giveToken?.decimals ?? 8) },
                    })}
                </span>
            {/if}
        </span>
        <div class="side-row">
            <input
                class="side-amount"
                value={which === "give" ? amountText : wantText}
                oninput={which === "give" ? amountTyped : wantTyped}
                inputmode="decimal"
                autocomplete="off"
                placeholder="0"
                aria-label={$_(
                    which === "give"
                        ? "native.builders.swap.youOffer"
                        : "native.builders.swap.youWant",
                )}
            />
            <button
                type="button"
                class="pill"
                aria-label={$_(
                    which === "give"
                        ? "native.builders.swap.offerToken"
                        : "native.builders.swap.wantToken",
                )}
                onclick={() => (sheet = which)}
            >
                {#if face !== undefined}
                    <TokenAvatar
                        size={32}
                        symbol={face.symbol}
                        mark={face.mark}
                        gradient={face.grad}
                        logo={face.logo}
                    />
                    <span class="pill-symbol">{face.symbol}</span>
                {/if}
                <span class="pill-chevron"></span>
            </button>
        </div>
        <span class="side-note" class:warn={n.warn}>{n.text}</span>
    </div>
{/snippet}

<div class="builder" role="region" aria-label={$_("native.builders.swap.title")}>
    <NativePageHeader title={$_("native.builders.swap.title")} onBack={context.back} />

    {#if held.size === 0}
        <NoTokens />
    {:else}
        <div class="scroll" {@attach aboveKeyboard()}>
            <div class="sides">
                {@render side("give")}
                <div class="arrow-row">
                    <button
                        type="button"
                        class="arrow"
                        aria-label={$_("native.builders.swap.flip")}
                        disabled={!canFlip}
                        onclick={flip}><span class="arrow-icon"></span></button
                    >
                </div>
                {@render side("get")}
            </div>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.swap.price")} />
                </div>
                <div
                    class="chips four"
                    role="radiogroup"
                    aria-label={$_("native.builders.swap.price")}
                >
                    {#each SWAP_PRICES as [, premium]}
                        <Chip
                            on={prem === premium}
                            disabled={!(prices.give > 0 && prices.get > 0)}
                            onClick={() => price(premium)}
                        >
                            {premium === 0
                                ? $_("native.builders.swap.market")
                                : `+${Math.round(premium * 100)}%`}
                        </Chip>
                    {/each}
                </div>
            </section>

            <section>
                <div class="label">
                    <ListSectionLabel label={$_("native.builders.swap.expires")} />
                </div>
                <div
                    class="chips"
                    role="radiogroup"
                    aria-label={$_("native.builders.swap.expires")}
                >
                    {#each SWAP_EXPIRIES as [, count, unit], i}
                        <Chip on={i === dur} onClick={() => (dur = i)}>
                            {$_(
                                unit === "h"
                                    ? "native.builders.swap.hours"
                                    : "native.builders.swap.days",
                                {
                                    values: { count },
                                },
                            )}
                        </Chip>
                    {/each}
                </div>
            </section>

            <SummaryRows {rows} />
            <span class="escrow">{$_("native.builders.swap.escrow")}</span>
        </div>

        <div class="foot">
            <Button
                label={cta}
                icon="plus"
                size="lg"
                fullWidth
                disabled={block !== undefined}
                onClick={attach}
            />
        </div>
    {/if}
</div>

<SupportedTokensSheet
    open={sheet !== undefined}
    {figures}
    title={$_(sheet === "get" ? "native.builders.swap.youWant" : "native.builders.swap.youOffer")}
    offered={sheet === "give" ? (id) => held.has(id) : undefined}
    selected={sheet === "get" ? get : give}
    onPick={picked}
    onClose={() => (sheet = undefined)}
/>

<NativeAlert
    open={confirming}
    title={$_("native.builders.swap.confirmTitle")}
    message={form.stage.kind === "confirming" ? interpolateNewUi($_, form.stage.confirmation) : ""}
    confirmLabel={$_("tokenTransfer.confirm")}
    onConfirm={confirm}
    onClose={cancel}
/>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-22);
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    section {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding-inline-start: var(--space-4);
    }

    .sides {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .side {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: 14px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .side-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font: var(--weight-semibold) text-size(11px) / 1 var(--font-mono);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ink-4);
    }

    .side-balance {
        letter-spacing: 0;
        text-transform: none;
        font-weight: var(--weight-medium);
        font-size: text-size(12px);
    }

    .side-row {
        display: flex;
        align-items: center;
        gap: var(--space-10);
    }

    // 16px or more, or iOS zooms in on focus
    .side-amount {
        flex: 1;
        min-width: 0;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ink);
        font: 800 text-size(30px) / 1.1 var(--font-sans);
        letter-spacing: -0.02em;

        &::placeholder {
            color: var(--ink-4);
        }
    }

    .pill {
        all: unset;
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-8);
        height: 44px;
        padding: 0 10px 0 6px;
        border-radius: 22px;
        background: var(--tint-pill);
        cursor: pointer;

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .pill-symbol {
        font: var(--weight-bold) text-size(15px) / 1 var(--font-sans);
    }

    .pill-chevron {
        @include icon(chevron-down, 12px, var(--ink-3));
    }

    .side-note {
        font: var(--weight-medium) text-size(12.5px) / 1.2 var(--font-mono);
        color: var(--ink-3);

        &.warn {
            color: var(--status-warning);
        }
    }

    // the arrow between the sides, over their gap
    .arrow-row {
        position: relative;
        height: 0;
        display: flex;
        justify-content: center;
        z-index: 1;
    }

    .arrow {
        all: unset;
        position: absolute;
        top: -20px;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: var(--surface-0);
        @include flex-center;
        cursor: pointer;

        &:disabled {
            cursor: default;
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .arrow-icon {
        @include icon(arrow-down, 16px, var(--ink-2));
    }

    .chips {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--space-6);

        &.four {
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
    }

    .escrow {
        padding: 0 var(--space-4);
        font: var(--weight-regular) text-size(12.5px) / 1.45 var(--font-sans);
        color: var(--ink-4);
        text-wrap: pretty;
    }

    .foot {
        flex: none;
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
