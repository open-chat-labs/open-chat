<!-- Swap offer builder (composer + → Swap crypto). You offer / You want cards (wallet Swap parts) with flip,
     price chips (Market / +2 / +5 / +10% fill "You want"), expiry pills, escrow line by the button. No review step.
     "Attach offer" → onAttach(offer); host shows the composer chip and posts a SwapOffer on send. `initial` edits a previous value.
     Tokens (balances, fees, minimums, USD prices for the market rate) come from the host via `tokens`, told apart by `id`
     (several can share a symbol). The offer carries exact amounts (in each token's smallest unit) and the expiry in ms
     alongside the display strings.
     Esc closes the token picker, then the dialog; Cmd/Ctrl+Enter attaches. -->
<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { openFocus } from '../../lib/behaviours/openFocus';
  import type { SwapOffer } from '../../lib/types';
  import type { CryptoToken } from './SendCryptoDialog.svelte';
  import AmountCard from '../../lib/components/AmountCard.svelte';
  import Button from '../../lib/components/Button.svelte';
  import IconButton from '../../lib/components/IconButton.svelte';
  import TokenPicker from '../../lib/components/TokenPicker.svelte';
  import { getI18n, useT, durationText } from '../../lib/i18n';
  import { SWAP_PRICES, swapAsk, swapVsMarket } from '../../lib/swapOffer';
  import { capAmount, formatUnits, fromUnits, plain, shareUnits, textUnits, unitsInput } from '../../lib/amount';
  const i18n = getI18n(); // number formatting follows the host locale

  // expiry options: the duration id (shown via durationText) and the short form reported as expiresIn
  const H = 3600e3, D = 24 * H;
  const DURS: { id: string; count: number; unit: 'h' | 'd'; short: string; ms: number }[] = [
    { id: '1 hour', count: 1, unit: 'h', short: '1h', ms: H },
    { id: '6 hours', count: 6, unit: 'h', short: '6h', ms: 6 * H },
    { id: '1 day', count: 1, unit: 'd', short: '1d', ms: D },
    { id: '7 days', count: 7, unit: 'd', short: '7d', ms: 7 * D },
    { id: '30 days', count: 30, unit: 'd', short: '30d', ms: 30 * D },
    { id: '90 days', count: 90, unit: 'd', short: '90d', ms: 90 * D },
  ];
  // price chip labels: resource keys or literal text
  const PRICES = SWAP_PRICES;
  const fmt = (units: bigint, tk: CryptoToken) => formatUnits(units, tk.decimals, tk.dp, i18n.locale ?? 'en');
  const idOf = (x: CryptoToken) => x.id ?? x.symbol;
  const usdFmt = (v: number) => (!v ? '$0.00' : v < 0.01 ? `$${v.toPrecision(2)}` : `$${v.toLocaleString(i18n.locale ?? 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  // a rate shown: 4 significant digits, never in exponent form
  const q4 = (n: number) => plain(Number(n.toPrecision(4)));

  interface Props {
    /** Tokens to offer or ask for: balances, fees, minimums and USD prices (for the market rate). */
    tokens: CryptoToken[];
    z?: number;
    initial?: SwapOffer | null;
    /** What an offer of a token costs on top of the amount offered (the escrow deposit's fees), in its smallest
     *  unit: two of its fees without it. */
    depositFees?: (token: CryptoToken) => bigint;
    /** Reads the balances again (the host updates `tokens`), given the id of the token offered. Without it there is no
     *  refresh button. */
    onRefresh?: (id: string) => void;
    /** The balances are being read: the refresh button's icon turns. */
    refreshing?: boolean;
    onAttach?: (offer: SwapOffer) => void;
    onClose?: () => void;
  }

  let { tokens, z = 80, initial = null, depositFees, onRefresh, refreshing = false, onAttach, onClose }: Props = $props();
  // closing plays the shared exit before the host unmounts it
  const flow = new DialogFlow();
  onDestroy(() => flow.destroy());
  const close = () => flow.dismiss(onClose);
  const t = useT();
  const durLabel = (i: number) => durationText(t, DURS[i].id);
  const durShort = (i: number) => t('ui.swapOfferDialog.durationShort', { count: DURS[i].count, unit: DURS[i].unit });

  const draft = initial?.draft;
  // a new offer starts from the first token you hold, asking for the next one
  const firstHeld = untrack(() => tokens.find((x) => x.bal > 0n) ?? tokens[0]);
  let give = $state(draft?.give ?? (firstHeld ? idOf(firstHeld) : ''));
  let get = $state(draft?.get ?? untrack(() => tokens.map(idOf).find((id) => id !== give)) ?? '');
  let amt = $state(draft?.amt ?? '');
  let want = $state(draft?.want ?? '');
  let dur = $state(draft?.dur ?? 2);
  // chosen premium over market, or null once the ask is typed by hand
  let prem = $state<number | null>(draft ? draft.prem : 0);
  let picker = $state<'give' | 'get' | null>(null);
  let box: HTMLDivElement;

  onMount(() => openFocus(() => box?.querySelector('input')));

  const EMPTY: CryptoToken = { symbol: '', mark: '', gradient: 'var(--overlay-2)', decimals: 0, bal: 0n, fee: 0n, min: 0n, usd: 0, dp: 2 };
  // a token the host no longer lists keeps its symbol (an edited offer's) but has no balance or price
  const lookup = (id: string, side: 'give' | 'get') => tokens.find((x) => idOf(x) === id) ?? { ...EMPTY, id, symbol: initial?.[side].symbol ?? id };
  const G = $derived(lookup(give, 'give'));
  const R = $derived(lookup(get, 'get'));
  const a = $derived(textUnits(amt, G.decimals));
  const w = $derived(textUnits(want, R.decimals));
  // as floats, for prices and rates only
  const aNum = $derived(fromUnits(a, G.decimals));
  const wNum = $derived(fromUnits(w, R.decimals));
  const fees = $derived(depositFees ? depositFees(G) : G.fee * 2n);
  const lock = $derived(a + fees);
  const max = $derived(G.bal > fees ? G.bal - fees : 0n);
  // why the offer can't be attached yet: a prompt (quiet) or a problem (warn)
  const problem = $derived<{ text: string; quiet: boolean } | null>(
    !a
      ? { text: t('ui.swapOfferDialog.enterOffer'), quiet: true }
      : a < G.min
        ? { text: t('ui.swapOfferDialog.minimum', { amount: fmt(G.min, G), symbol: G.symbol }), quiet: false }
        : a > max
          ? { text: t('ui.swapOfferDialog.notEnough', { amount: fmt(max, G), symbol: G.symbol }), quiet: false }
          : !w
            ? { text: t('ui.swapOfferDialog.enterWant'), quiet: true }
            : null,
  );
  const ok = $derived(!problem);
  const pct = $derived(swapVsMarket(aNum, wNum, { give: G.usd, get: R.usd }) ?? 0);
  const hasMarket = $derived(G.usd > 0 && R.usd > 0);
  const vs = $derived(
    !a || !w || !hasMarket ? '' : Math.abs(pct) < 1 ? t('ui.swapOfferDialog.atMarket') : t(pct > 0 ? 'ui.swapOfferDialog.aboveMarket' : 'ui.swapOfferDialog.belowMarket', { pct: Math.abs(pct) }),
  );
  const title = $derived(t(initial ? 'ui.swapOfferDialog.editTitle' : 'ui.swapOfferDialog.createTitle'));

  // amount edits keep the chosen price chip in sync
  function wantFor(v: number, premium: number | null) {
    if (premium == null) return;
    // no more decimals than the token asked for has: what's shown is what's asked
    want = swapAsk(v, { give: G.usd, get: R.usd }, premium, R.decimals) ?? want;
  }

  function attach() {
    if (!ok || !onAttach) return;
    const giveSide = { amount: fmt(a, G), symbol: G.symbol, mark: G.mark, gradient: G.gradient, usd: `≈ ${usdFmt(aNum * G.usd)}` };
    const getSide = { amount: fmt(w, R), symbol: R.symbol, mark: R.mark, gradient: R.gradient, usd: `≈ ${usdFmt(wNum * R.usd)}` };
    onAttach({
      type: 'swap',
      give: giveSide,
      get: getSide,
      pair: [
        { symbol: G.symbol, mark: G.mark, gradient: G.gradient },
        { symbol: R.symbol, mark: R.mark, gradient: R.gradient },
      ],
      giveAmount: a,
      getAmount: w,
      expiresIn: DURS[dur].short,
      expiresInMs: DURS[dur].ms,
      title: `${giveSide.amount} ${G.symbol} → ${getSide.amount} ${R.symbol}`,
      summary: t('ui.swapOfferDialog.summary', { expires: durShort(dur), amount: fmt(lock, G), symbol: G.symbol }),
      hint: t('ui.swapOfferDialog.hint', { duration: durLabel(dur), amount: fmt(lock, G), symbol: G.symbol }),
      draft: { give: idOf(G), get: idOf(R), amt, want, dur, prem },
    });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (picker) picker = null;
      else close();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      attach();
    }
  }

  function flip() {
    if (!R.bal) return;
    [give, get] = [get, give];
    // each amount keeps no more decimals than its new token has
    [amt, want] = [capAmount(want, G.decimals), capAmount(amt, R.decimals)];
    prem = null;
  }

  function picked(id: string) {
    if (picker === 'give') {
      give = id;
      amt = capAmount(amt, G.decimals);
    } else {
      get = id;
      want = capAmount(want, R.decimals);
    }
    picker = null;
    if (prem != null) want = '';
  }

  const pickerTokens = $derived(
    tokens.map((tok) => ({
      id: idOf(tok),
      symbol: tok.symbol,
      name: tok.name ?? tok.symbol,
      mark: tok.mark,
      gradient: tok.gradient,
      held: fmt(tok.bal, tok),
      owned: tok.bal > 0n,
      disabled: picker === 'give' ? !tok.bal || idOf(tok) === get : idOf(tok) === give,
      current: idOf(tok) === (picker === 'give' ? give : get),
      title: picker === 'give' && !tok.bal ? t('ui.swapOfferDialog.dontHold', { symbol: tok.symbol }) : '',
    })),
  );
</script>

<div class="layer" class:closing={flow.closing} style:z-index={z}>
  <div class="scrim" onclick={() => close()} aria-hidden="true"></div>
  <div class="dialog" bind:this={box} data-oc-managed="" tabindex="-1" role="dialog" aria-modal="true" aria-label={title} onkeydown={onKey}>
    <div class="header">
      <span class="title">{title}</span>
      {#if onRefresh}<IconButton variant="ghost" icon="refresh" label="ui.balanceCard.refresh" spinning={refreshing} onClick={() => onRefresh(idOf(G))} />{/if}
      <IconButton variant="ghost" icon="close" label="ui.common.close" onClick={() => close()} />
    </div>
    <div class="body">
      <div class="cards">
        <AmountCard
          label={t('ui.swapOfferDialog.youOffer')}
          meta={t('ui.swapOfferDialog.balance', { amount: fmt(G.bal, G), symbol: G.symbol })}
          value={amt}
          onChange={(e) => {
            amt = e.currentTarget.value = capAmount(e.currentTarget.value, G.decimals);
            wantFor(fromUnits(textUnits(amt, G.decimals), G.decimals), prem);
          }}
          tone={a > max ? 'danger' : 'default'}
          note="≈ {usdFmt(aNum * G.usd)}"
          symbol={G.symbol}
          mark={G.mark}
          gradient={G.gradient}
          onTokenClick={() => (picker = 'give')}
          onQuickSelect={(f) => {
            const v = shareUnits(max, f, G.decimals, G.dp);
            amt = unitsInput(v, G.decimals);
            wantFor(fromUnits(v, G.decimals), prem);
          }}
          position="top"
        />
        <div class="flip-row"><span class="flip" onclick={flip} tabindex="0" aria-label={t('ui.swapOfferDialog.flip')} role="button" title={t('ui.swapOfferDialog.flip')}><span class="flip-icon"></span></span></div>
        <AmountCard
          label={t('ui.swapOfferDialog.youWant')}
          meta={t('ui.swapOfferDialog.youHold', { amount: fmt(R.bal, R), symbol: R.symbol })}
          value={want}
          onChange={(e) => {
            want = e.currentTarget.value = capAmount(e.currentTarget.value, R.decimals);
            prem = null;
          }}
          note="≈ {usdFmt(wNum * R.usd)}"
          symbol={R.symbol}
          mark={R.mark}
          gradient={R.gradient}
          onTokenClick={() => (picker = 'get')}
          position="bottom"
        />
      </div>
      <div class="price">
        <div class="price-head"><label>{t('ui.swapOfferDialog.price')}</label><span class="vs" class:warn={pct <= -5}>{vs}</span></div>
        {#if hasMarket}
        <div class="price-chips">
          {#each PRICES as [label, k]}
            <button
              class="chip"
              class:on={prem === k}
              onclick={() => {
                prem = k;
                wantFor(aNum, k);
              }}
              aria-pressed={prem === k}>{t(label)}</button
            >
          {/each}
        </div>
        {/if}
        <!-- without both USD prices there is no market rate to show, only the rate the offer itself sets -->
        <span class="rate">{a && w ? `1 ${G.symbol} = ${q4(wNum / aNum)} ${R.symbol}` : hasMarket ? t('ui.swapOfferDialog.marketRate', { from: G.symbol, rate: q4(G.usd / R.usd), to: R.symbol }) : ''}</span>
      </div>
      <div class="expiry">
        <label>{t('ui.swapOfferDialog.expiresAfter')}</label>
        <div class="durations">
          {#each DURS as d, i (d.id)}
            <button class="chip pill" class:on={i === dur} onclick={() => (dur = i)} aria-pressed={i === dur}>{durLabel(i)}</button>
          {/each}
        </div>
      </div>
    </div>
    <div class="footer">
      <span class="lock-icon"></span>
      <span class="foot" class:quiet={problem?.quiet} class:warn={problem && !problem.quiet}
        >{problem ? problem.text : t('ui.swapOfferDialog.locks', { amount: fmt(lock, G), symbol: G.symbol })}</span
      >
      <Button label={initial ? 'ui.swapOfferDialog.update' : 'ui.swapOfferDialog.attach'} disabled={!ok} onClick={attach} />
    </div>

    {#if picker}
      <div class="picker-layer">
        <div class="picker" role="dialog" aria-label={t(picker === 'give' ? 'ui.swapOfferDialog.tokenToOffer' : 'ui.swapOfferDialog.tokenToAsk')}>
          <div class="picker-head"
            ><span class="picker-title">{t(picker === 'give' ? 'ui.swapOfferDialog.tokenToOffer' : 'ui.swapOfferDialog.tokenToAsk')}</span><IconButton
              variant="ghost"
              icon="close"
              label="ui.common.close"
              onClick={() => (picker = null)}
            /></div
          >
          <div class="picker-body"><div class="picker-fill"><div class="picker-abs"><TokenPicker tokens={pickerTokens} onSelect={picked} /></div></div></div>
        </div>
      </div>
    {/if}
  </div>
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .layer {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }

  .scrim {
    position: absolute;
    inset: 0;
    background: var(--scrim);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  .dialog {
    position: relative;
    width: 100%;
    max-width: 500px;
    max-height: 100%;
    outline: none;
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 24px 64px rgba(0, 0, 0, 0.45);
  }

  .header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    height: var(--header-h, 66px);
    box-sizing: border-box;
    padding: 0 12px 0 22px;
    border-bottom: 1px solid var(--line-1);
  }

  .title {
    flex: 1;
    font: 700 var(--text-xl) / 1 var(--font-sans);
    color: var(--ink);
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 28px;
    padding: 20px 22px 24px;
  }

  .cards {
    display: flex;
    flex-direction: column;
  }

  .flip-row {
    height: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1;
  }

  .flip {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
    cursor: pointer;
  }

  .flip:hover {
    box-shadow: inset 0 0 0 1px var(--line-3);
  }

  .flip-icon {
    width: 16px;
    height: 16px;
    background: var(--ink-2);
    mask: var(--icon-swap) center/contain no-repeat;
    -webkit-mask: var(--icon-swap) center/contain no-repeat;
  }

  .price {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .price-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  label {
    font: 600 text-size(13px) / 1 var(--font-sans);
    color: var(--ink-2);
  }

  .vs {
    font: 600 var(--text-md) / 1 var(--font-sans);
    color: var(--ink-3);
  }

  .vs.warn {
    color: var(--status-warning);
  }

  .price-chips {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .chip {
    height: 36px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--line-2);
    color: var(--ink-2);
    font: 600 text-size(13px) / 1 var(--font-sans);
    cursor: pointer;
  }

  .chip.pill {
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
  }

  .chip.on {
    background: color-mix(in oklch, var(--accent) 16%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 55%, transparent);
    color: var(--accent-bright);
  }

  .rate {
    font: 500 var(--text-md) / 1.3 var(--font-mono);
    color: var(--ink-4);
  }

  .expiry {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .durations {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .footer {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 22px;
    border-top: 1px solid var(--line-1);
  }

  .lock-icon {
    width: 15px;
    height: 15px;
    flex: none;
    background: var(--ink-3);
    -webkit-mask: var(--icon-lock) center/contain no-repeat;
    mask: var(--icon-lock) center/contain no-repeat;
  }

  .foot {
    flex: 1;
    min-width: 0;
    font: 500 var(--text-md) / 1.4 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .foot.quiet {
    color: var(--ink-4);
  }

  .foot.warn {
    color: var(--status-warning);
  }

  .picker-layer {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    border-radius: var(--radius-xl);
    background: var(--scrim);
    backdrop-filter: blur(4px);
  }

  .picker {
    width: 100%;
    max-width: 400px;
    height: min(520px, 100%);
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 16px 40px rgba(0, 0, 0, 0.4);
    overflow: hidden;
  }

  .picker-head {
    flex: none;
    display: flex;
    align-items: center;
    height: 54px;
    padding: 0 8px 0 18px;
    border-bottom: 1px solid var(--line-1);
  }

  .picker-title {
    flex: 1;
    font: 700 text-size(15px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .picker-body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: var(--space-14) var(--space-16) var(--space-16);
  }

  .picker-fill {
    flex: 1;
    min-height: 0;
    position: relative;
  }

  .picker-abs {
    position: absolute;
    inset: 0;
  }

  /* the library's shared dialog motion (global.css): the veil fades and the card rises in, and both play the
     exit while the flow is closing (by hand: the export's builders had none) */
  .scrim {
    animation: oc-veil-in var(--duration-base) var(--ease-out) both;
  }

  .dialog {
    animation: oc-dlg-in var(--duration-slow) var(--ease-out) both;
  }

  .layer.closing {
    pointer-events: none;

    .scrim {
      animation: oc-veil-out 170ms var(--ease-standard) both;
    }

    .dialog {
      animation: oc-dlg-out 170ms var(--ease-standard) both;
    }
  }
</style>
