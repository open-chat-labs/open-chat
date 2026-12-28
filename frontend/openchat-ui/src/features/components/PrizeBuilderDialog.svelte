<!-- Prize builder (composer + → Prize). Amount first; winners, expiry and claim restrictions as summary rows that open in place.
     Preview + cost column beside the form at ≥960px. "Attach prize" → onAttach(prize): the host puts it in the composer,
     where the user adds a caption and sends. Pass `initial` (a previous onAttach value) to edit. Ctrl/⌘+Enter attaches, Esc closes.
     Tokens are told apart by `id` (several can share a symbol); amounts are exact counts of a token's smallest unit. -->
<script lang="ts" module>
  /** A token the prize can be paid in, with what the builder needs to price and validate it. */
  export interface PrizeToken {
    /** Identifies the token (e.g. its ledger) when several share a symbol, as the draft's `tok` names it; defaults
     *  to the symbol. */
    id?: string;
    symbol: string;
    mark: string;
    gradient: string;
    /** Its decimals: the amounts below are counts of 10^-decimals. */
    decimals: number;
    /** Wallet balance, in the token's smallest unit. */
    bal: bigint;
    /** Ledger fee per transfer, in the token's smallest unit. */
    fee: bigint;
    /** Minimum amount per winner, in the token's smallest unit. */
    minPer: bigint;
    /** Display decimals. */
    dp: number;
  }
</script>

<script lang="ts">
  import { getI18n, useT } from '../../lib/i18n';
  import { capAmount, formatUnits, shareUnits, textUnits, unitsInput } from '../../lib/amount';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { openFocus } from '../../lib/behaviours/openFocus';
  import type { Prize, PrizeDraft, PrizeGateKind } from '../../lib/types';
  import Button from '../../lib/components/Button.svelte';
  import IconButton from '../../lib/components/IconButton.svelte';
  import PrizeMessage from '../../lib/components/PrizeMessage.svelte';
  import QuickAmountChips from '../../lib/components/QuickAmountChips.svelte';
  import Toggle from '../../lib/components/Toggle.svelte';
  import TokenAvatar from '../../lib/components/TokenAvatar.svelte';
  import { PRIZE_GATE_OPTIONS, type PrizeGatePick } from '../../lib/prizeGates';

  // [long label key, short label key, ms]; labels are resolved at render time
  const D = 'ui.prizeBuilderDialog.durations.';
  const DURS: [string, string, number][] = [
    [D + 'oneHour', D + 'oneHourShort', 3600e3],
    [D + 'sixHours', D + 'sixHoursShort', 6 * 3600e3],
    [D + 'oneDay', D + 'oneDayShort', 86400e3],
    [D + 'sevenDays', D + 'sevenDaysShort', 7 * 86400e3],
    [D + 'thirtyDays', D + 'thirtyDaysShort', 30 * 86400e3],
    [D + 'ninetyDays', D + 'ninetyDaysShort', 90 * 86400e3],
  ];
  type GateKey = 'auth' | 'diamond' | 'lifetime' | 'chit' | 'streak' | 'age';
  type Pick = PrizeGatePick;
  const GATES: { k: GateKey; label: string; icon: string; pick?: Pick }[] = [
    { k: 'auth', label: 'ui.prizeBuilderDialog.gates.auth', icon: 'passkey' },
    { k: 'diamond', label: 'ui.prizeBuilderDialog.gates.diamond', icon: 'diamond-outline' },
    { k: 'lifetime', label: 'ui.prizeBuilderDialog.gates.lifetime', icon: 'diamond' },
    { k: 'chit', label: 'ui.prizeBuilderDialog.gates.chit', icon: 'chit', pick: 'chit' },
    { k: 'streak', label: 'ui.prizeBuilderDialog.gates.streak', icon: 'flame', pick: 'streak' },
    { k: 'age', label: 'ui.prizeBuilderDialog.gates.age', icon: 'calendar', pick: 'age' },
  ];
  // title and amount keys; amounts are formatted with t() at render time. CHIT's are the app's bands (10k to 1m);
  // an account age can also be typed, any whole number of days
  const PICKS = {
    streak: { title: 'ui.prizeBuilderDialog.minStreak', opts: PRIZE_GATE_OPTIONS.streak, amount: 'ui.prizeBuilderDialog.streakDays', short: (n: number) => n },
    chit: {
      title: 'ui.prizeBuilderDialog.minChit',
      opts: PRIZE_GATE_OPTIONS.chit,
      amount: 'ui.prizeBuilderDialog.chitAmount',
      short: (n: number) => (n >= 1e6 ? n / 1e6 + 'm' : n >= 1000 ? n / 1000 + 'k' : n),
    },
    age: { title: 'ui.prizeBuilderDialog.minAge', opts: PRIZE_GATE_OPTIONS.age, amount: 'ui.prizeBuilderDialog.ageDays', short: (n: number) => n },
  };
  const fmt = (units: bigint, tk: PrizeToken) => formatUnits(units, tk.decimals, tk.dp, i18n.locale ?? 'en');
  const idOf = (x: PrizeToken) => x.id ?? x.symbol;

  interface Props {
    /** Tokens the prize can be paid in; the first is the default. */
    tokens: PrizeToken[];
    z?: number;
    /** A previous onAttach value, to edit it. */
    initial?: Prize | null;
    /** What a new prize starts from (e.g. the settings last used); `initial` wins when editing. */
    defaults?: Partial<PrizeDraft>;
    /** The claim restrictions offered, in the dialog's order (all by default). */
    restrictions?: PrizeGateKind[];
    /** Lets the sender exclude users from claiming (none without it): finds users by name, names one by id, and
     *  the most that can be excluded. */
    exclusions?: { search: (query: string) => Promise<{ id: string; name: string }[]>; nameOf: (id: string) => string; max: number };
    /** The host's prices for `amount` (in the token's smallest unit) among `winners`: every fee on top of the
     *  amount, the least the amount can be, and the most the balance pays for with the fees that amount has, in
     *  the same units. Without it a fee per winner plus one for the fund, and `minPer` a winner. */
    pricing?: (token: PrizeToken, amount: bigint, winners: number) => { fees: bigint; min: bigint; max: bigint };
    /** Reads the balances again (the host updates `tokens`), given the picked token's id. Without it there is no
     *  refresh button. */
    onRefresh?: (id: string) => void;
    /** The balances are being read: the refresh button's icon turns. */
    refreshing?: boolean;
    onAttach?: (prize: Prize) => void;
    onClose?: () => void;
  }

  let { tokens, z = 80, initial = null, defaults, restrictions, exclusions, pricing, onRefresh, refreshing = false, onAttach, onClose }: Props = $props();
  // closing plays the shared exit before the host unmounts it
  const flow = new DialogFlow();
  onDestroy(() => flow.destroy());
  const close = () => flow.dismiss(onClose);
  const t = useT();
  const i18n = getI18n();
  const K = 'ui.prizeBuilderDialog.';

  const start: PrizeDraft = untrack(() => ({ tok: idOf(tokens[0]), amt: '', win: '20', dur: 2, even: false, gates: {}, streak: 7, chit: 10000, age: 30, excluded: [], ...defaults, ...initial?.draft }));
  const offered = $derived(restrictions ? GATES.filter((g) => restrictions.includes(g.k)) : GATES);
  let tok = $state(start.tok);
  let amt = $state(start.amt);
  let win = $state(start.win);
  let dur = $state(start.dur);
  let even = $state(start.even);
  let gates = $state<Record<string, boolean | number>>(start.gates);
  let streak = $state(start.streak);
  let chit = $state(start.chit);
  let age = $state(start.age ?? 30);
  // the account age as typed, in days
  let ageText = $state(String(start.age ?? 30));
  let excluded = $state<string[]>(start.excluded ?? []);
  let query = $state('');
  let found = $state<{ id: string; name: string }[]>([]);
  let pick = $state<Pick | null>(null);
  // the picker last opened, so its chips stay in place while it shrinks closed
  let shownPick = $state<Pick | null>(null);
  let tokOpen = $state(false);
  let row = $state<'win' | 'dur' | 'who' | 'out' | null>(null);
  let vw = $state(typeof window === 'undefined' ? 1200 : window.innerWidth);
  let amountInput: HTMLInputElement;

  const T = $derived(tokens.find((t) => idOf(t) === tok) ?? tokens[0]);
  const a = $derived(textUnits(amt, T.decimals));
  const w = $derived(parseInt(win, 10) || 0);
  const priced = $derived(pricing?.(T, a, Math.max(w, 1)));
  const fee = $derived(priced ? priced.fees : T.fee * BigInt(Math.max(w, 1) + 1));
  const min = $derived(priced ? priced.min : T.minPer * BigInt(Math.max(w, 1)));
  const max = $derived(priced ? priced.max : T.bal > fee ? T.bal - fee : 0n);
  const F = (units: bigint) => fmt(units, T);
  const pickAmount = (p: Pick, n: number) => t(PICKS[p].amount, { count: n, n: PICKS[p].short(n) });
  // why Attach is disabled: a resource key under ui.prizeBuilderDialog ('' = ready)
  const reason = $derived(
    w < 1 || w > 1000
      ? 'winnersRange'
      : !a
        ? 'enterAmount'
        : a < min
          ? 'minimum'
          : a > max
            ? 'notEnough'
            : '',
  );
  const reasonText = $derived(reason ? t(K + reason, { count: w, min: F(min), max: F(max), symbol: T.symbol }) : '');
  const ok = $derived(!reason);
  const gateOn = $derived(offered.filter((g) => gates[g.k]));
  const gateLabel = (g: (typeof GATES)[number]) =>
    g.k === 'streak'
      ? t(K + 'gateStreak', { count: streak })
      : g.k === 'age'
        ? t(K + 'gateAge', { count: age })
      : g.k === 'chit'
        ? t(K + 'gateChit', { amount: pickAmount('chit', chit) })
        : g.k === 'diamond'
          ? t(K + 'gateDiamond')
          : g.k === 'auth'
            ? t(K + 'gateAuth')
            : t(g.label);
  const total = $derived(a + fee);
  const wide = $derived(vw >= 960);
  const perWinner = $derived(
    !a || !w ? t(K + 'perWinnerShare') : t(even ? K + 'perWinnerEach' : K + 'perWinnerRandom', { amount: F(a / BigInt(w)), symbol: T.symbol }),
  );
  const rows = $derived([
    { k: 'win' as const, icon: 'trophy', label: t(K + 'winners'), value: `${w} · ${t(even ? K + 'evenSplit' : K + 'randomAmounts')}` },
    { k: 'dur' as const, icon: 'timer', label: t(K + 'endsAfter'), value: t(DURS[dur][0]) },
    { k: 'who' as const, icon: 'shield', label: t(K + 'whoCanClaim'), value: gateOn.length ? gateOn.map(gateLabel).join(' · ') : t(K + 'anyone') },
    ...(exclusions
      ? [{ k: 'out' as const, icon: 'user-minus', label: t(K + 'excluded'), value: excluded.length ? t(K + 'excludedCount', { count: excluded.length }) : t(K + 'nobody') }]
      : []),
  ]);
  const pickValue = (p: Pick) => (p === 'chit' ? chit : p === 'age' ? age : streak);

  // the latest search wins: a slower earlier one doesn't replace its results
  let searchId = 0;
  async function search(q: string) {
    query = q;
    const id = ++searchId;
    const results = exclusions && q.trim().length >= 2 ? await exclusions.search(q.trim()) : [];
    if (id === searchId) found = results.filter((u) => !excluded.includes(u.id));
  }

  function exclude(id: string) {
    if (exclusions && excluded.length < exclusions.max && !excluded.includes(id)) excluded = [...excluded, id];
    found = found.filter((u) => u.id !== id);
  }
  const costRows = $derived([
    { label: t(K + 'costPrize'), value: `${F(a)} ${T.symbol}` },
    { label: t(K + 'costFees'), value: `${F(fee)} ${T.symbol}` },
    { label: t(K + 'costTotal'), value: `${F(total)} ${T.symbol}`, strong: true },
    { label: t(K + 'balanceAfter'), value: `${F(T.bal - total)} ${T.symbol}`, short: T.bal < total },
  ]);
  const quiet = $derived(ok || reason === 'enterAmount');

  function toggleGate(g: (typeof GATES)[number]) {
    if (gates[g.k]) {
      const n = { ...gates };
      delete n[g.k];
      gates = n;
      pick = null;
      return;
    }
    if (g.pick) {
      pick = pick === g.pick ? null : g.pick;
      if (pick) shownPick = pick;
      return;
    }
    const n: Record<string, boolean | number> = { ...gates, [g.k]: true };
    // Lifetime already counts as Diamond, so the two replace each other
    if (g.k === 'diamond') delete n.lifetime;
    if (g.k === 'lifetime') delete n.diamond;
    gates = n;
    pick = null;
  }

  function choose(n: number) {
    if (!pick) return;
    if (pick === 'chit') chit = n;
    else if (pick === 'age') {
      age = n;
      ageText = String(n);
    } else streak = n;
    gates = { ...gates, [pick]: true };
    pick = null;
  }

  // a typed account age applies as it's typed (at least a day), leaving the picker open
  function typeAge(text: string) {
    ageText = text.replace(/\D/g, '').slice(0, 5);
    const n = parseInt(ageText, 10);
    if (n > 0) {
      age = n;
      gates = { ...gates, age: true };
    }
  }

  function attach() {
    if (!ok || !onAttach) return;
    onAttach({
      token: { symbol: T.symbol, mark: T.mark, gradient: T.gradient },
      amount: a,
      amountText: `${F(a)} ${T.symbol}`,
      winners: w,
      even,
      endsIn: t(DURS[dur][1]),
      endsInLabel: t(DURS[dur][0]),
      // provisional: the prize posts later from the composer, so the host sets the real end from durationMs at send time
      endsAt: Date.now() + DURS[dur][2],
      durationMs: DURS[dur][2],
      gates: gateOn.map((g) => ({ label: gateLabel(g), met: true })),
      rules: gateOn.map((g) => (g.pick ? { kind: g.k, min: pickValue(g.pick) } : { kind: g.k })),
      fee,
      feeText: `${F(fee)} ${T.symbol}`,
      totalText: `${F(total)} ${T.symbol}`,
      summary: [t(K + 'summaryWinners', { count: w }), t(DURS[dur][1]), ...(gateOn.length ? [t(K + 'summaryRules', { count: gateOn.length })] : [])].join(' · '),
      draft: { tok: idOf(T), amt, win, dur, even, gates, streak, chit, age, excluded },
    });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (tokOpen) tokOpen = false;
      else close();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      attach();
    }
  }

  onMount(() => openFocus(() => amountInput));
</script>

<svelte:window bind:innerWidth={vw} />

<div class="layer" class:closing={flow.closing} style:z-index={z}>
  <div class="scrim" onclick={() => close()} aria-hidden="true"></div>
  <div class="dialog" class:wide data-oc-managed="" tabindex="-1" role="dialog" aria-modal="true" aria-label={t(initial ? K + 'editTitle' : K + 'title')} onkeydown={onKey}>
    <div class="head">
      <span class="title">{t(initial ? K + 'editTitle' : K + 'title')}</span>
      {#if onRefresh}<IconButton variant="ghost" icon="refresh" label="ui.balanceCard.refresh" spinning={refreshing} onClick={() => onRefresh(idOf(T))} />{/if}
      <IconButton variant="ghost" icon="close" label="ui.common.close" onClick={() => close()} />
    </div>
    <div class="body">
      <div class="form">
        <div class="amount-card">
          <div class="token" onclick={() => (tokOpen = true)} role="button" tabindex="0" aria-label={t(K + 'changeToken')} aria-haspopup="dialog">
            <TokenAvatar symbol={T.symbol} mark={T.mark} gradient={T.gradient} size={28} />
            <span class="token-symbol">{T.symbol}</span>
            <span class="token-bal">{F(T.bal)} {T.symbol}</span>
            <span class="chevron"></span>
          </div>
          <input
            class="amount"
            bind:this={amountInput}
            value={amt}
            oninput={(e) => (amt = e.currentTarget.value = capAmount(e.currentTarget.value, T.decimals))}
            inputmode="decimal"
            placeholder="0"
            aria-label={t(K + 'totalAmount')}
          />
          <span class="amount-hint" class:warn={!quiet}
            >{ok ? (priced ? t(K + 'feesAdded', { fee: F(fee), symbol: T.symbol }) : t(K + 'feeAdded', { fee: F(fee), symbol: T.symbol, count: Math.max(w, 1) + 1 })) : reasonText}</span
          >
          <QuickAmountChips size="sm" onSelect={(f) => (amt = unitsInput(shareUnits(max, f, T.decimals, T.dp), T.decimals))} />
        </div>
        <div class="rows">
          {#each rows as r, i}
            <div class="row" class:ruled={i > 0}>
              <div
                class="row-head"
                onclick={() => {
                  row = row === r.k ? null : r.k;
                  pick = null;
                }}
                role="button"
                tabindex="0"
                aria-expanded={row === r.k}
              >
                <span class="row-icon" style:mask="var(--icon-{r.icon}) center/contain no-repeat" style:-webkit-mask="var(--icon-{r.icon}) center/contain no-repeat"></span>
                <span class="row-label">{r.label}</span>
                <span class="row-value">{r.value}</span>
                <span class="row-chevron" class:open={row === r.k}></span>
              </div>
              {#if r.k === 'win'}
                <div class="grow" class:open={row === r.k}>
                  <div class="clip">
                    <div class="panel column">
                      <div class="stepper">
                        <button class="step" onclick={() => (win = String(Math.max(1, w - 1)))} aria-label={t(K + 'fewerWinners')}>−</button>
                        <input value={win} oninput={(e) => (win = e.currentTarget.value.replace(/\D/g, '').slice(0, 4))} inputmode="numeric" aria-label={t(K + 'numberOfWinners')} />
                        <button class="step" onclick={() => (win = String(Math.min(1000, w + 1)))} aria-label={t(K + 'moreWinners')}>+</button>
                      </div>
                      <span class="range">{t(K + 'winnersRangeHint')}</span>
                      <Toggle label={t(K + 'splitEvenly')} help={t(K + 'splitEvenlyHelp')} on={even} onChange={(v) => (even = v)} />
                    </div>
                  </div>
                </div>
              {/if}
              {#if r.k === 'dur'}
                <div class="grow" class:open={row === r.k}>
                  <div class="clip">
                    <div class="panel wrap">
                      {#each DURS as d, j}
                        <button class="choice" class:on={j === dur} onclick={() => (dur = j)} aria-pressed={j === dur}>{t(d[0])}</button>
                      {/each}
                    </div>
                  </div>
                </div>
              {/if}
              {#if r.k === 'who'}
                <div class="grow" class:open={row === r.k}>
                  <div class="clip">
                    <div class="panel column gap10">
                      <div class="chips">
                        {#each offered as g}
                          {@const on = !!gates[g.k]}
                          <button class="choice gate" class:on onclick={() => toggleGate(g)} aria-pressed={on}>
                            <span class="gate-icon" style:mask="var(--icon-{g.icon}) center/contain no-repeat" style:-webkit-mask="var(--icon-{g.icon}) center/contain no-repeat"></span>{on
                              ? gateLabel(g)
                              : t(g.label)}<span
                              class="gate-trail"
                              style:mask="var(--icon-{on ? 'close' : g.pick ? 'chevron-down' : 'plus'}) center/contain no-repeat"
                              style:-webkit-mask="var(--icon-{on ? 'close' : g.pick ? 'chevron-down' : 'plus'}) center/contain no-repeat"
                            ></span>
                          </button>
                        {/each}
                      </div>
                      <div class="grow picker-grow" class:open={!!pick}>
                        <div class="clip">
                          {#if shownPick}
                            <div class="picker">
                              <span class="picker-title">{t(PICKS[shownPick].title)}</span>
                              <div class="chips">
                                {#each PICKS[shownPick].opts as n}
                                  <button class="choice small" class:on={n === pickValue(shownPick)} onclick={() => choose(n)}>{t(K + 'orMore', { amount: pickAmount(shownPick, n) })}</button>
                                {/each}
                              </div>
                              {#if shownPick === 'age'}
                                <div class="stepper">
                                  <input class="search" value={ageText} oninput={(e) => typeAge(e.currentTarget.value)} inputmode="numeric" placeholder={t(K + 'customAge')} aria-label={t(K + 'customAge')} />
                                </div>
                              {/if}
                            </div>
                          {/if}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              {/if}
              {#if r.k === 'out' && exclusions}
                <div class="grow" class:open={row === r.k}>
                  <div class="clip">
                    <div class="panel column gap10">
                      <span class="range">{t(K + 'excludedHelp', { max: exclusions.max })}</span>
                      {#if excluded.length}
                        <div class="chips">
                          {#each excluded as id (id)}
                            <button class="choice gate on" onclick={() => (excluded = excluded.filter((e) => e !== id))} aria-label={t(K + 'unexclude', { name: exclusions.nameOf(id) })}
                              >{exclusions.nameOf(id)}<span class="gate-trail" style:mask="var(--icon-close) center/contain no-repeat" style:-webkit-mask="var(--icon-close) center/contain no-repeat"></span></button
                            >
                          {/each}
                        </div>
                      {/if}
                      {#if excluded.length < exclusions.max}
                        <div class="stepper">
                          <input class="search" value={query} oninput={(e) => search(e.currentTarget.value)} placeholder={t(K + 'excludedSearch')} aria-label={t(K + 'excludedSearch')} />
                        </div>
                        {#if found.length}
                          <div class="chips">
                            {#each found.slice(0, 8) as u (u.id)}
                              <button class="choice small" onclick={() => exclude(u.id)}>{u.name}</button>
                            {/each}
                          </div>
                        {/if}
                      {/if}
                    </div>
                  </div>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
      {#if wide}
        <div class="aside">
          <span class="caption">{t(K + 'preview')}</span>
          <PrizeMessage
            token={{ symbol: T.symbol, mark: T.mark, gradient: T.gradient }}
            winners={Math.max(1, w)}
            claimed={0}
            endsIn={t(DURS[dur][1])}
            endingSoon={false}
            gates={gateOn.map((g) => ({ label: gateLabel(g), met: true }))}
            state="open"
            note=""
            time="now"
          />
          <div class="costs">
            {#each costRows as c, i}
              <div class="cost" class:total={i === 2}>
                <span class="cost-label" class:strong={c.strong}>{c.label}</span>
                <span class="cost-value" class:strong={c.strong} class:warn={c.short}>{c.value}</span>
              </div>
            {/each}
          </div>
          <span class="per-winner">{t(K + 'perWinnerNote', { perWinner })}</span>
        </div>
      {/if}
    </div>
    <div class="foot">
      <span class="foot-text" class:quiet={reason === 'enterAmount'} class:warn={!quiet}>{ok ? t(K + 'totalInclFees', { total: F(total), symbol: T.symbol }) : reasonText}</span>
      <Button label="ui.common.cancel" variant="ghost" onClick={() => close()} />
      <Button label={initial ? K + 'update' : K + 'attach'} disabled={!ok} onClick={attach} />
    </div>
    {#if tokOpen}
      <div class="token-layer">
        <div class="token-sheet" role="dialog" aria-label={t(K + 'prizeToken')}>
          <div class="sheet-head"><span class="sheet-title">{t(K + 'prizeToken')}</span><IconButton variant="ghost" icon="close" label="ui.common.close" onClick={() => (tokOpen = false)} /></div>
          <div class="sheet-list">
            {#each tokens as tk (idOf(tk))}
              <div
                class="sheet-row"
                class:current={idOf(tk) === idOf(T)}
                onclick={() => {
                  tok = idOf(tk);
                  amt = capAmount(amt, tk.decimals);
                  tokOpen = false;
                }}
                role="button"
                tabindex="0"
              >
                <TokenAvatar symbol={tk.symbol} mark={tk.mark} gradient={tk.gradient} size={40} />
                <span class="sheet-symbol">{tk.symbol}</span>
                <span class="sheet-bal">{fmt(tk.bal, tk)}</span>
              </div>
            {/each}
          </div>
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
    max-width: 540px;
    max-height: 100%;
    outline: none;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 24px 64px rgba(0, 0, 0, 0.45);
  }

  .dialog.wide {
    max-width: 900px;
  }

  .head {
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
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .wide .body {
    grid-template-columns: minmax(0, 1fr) 360px;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 18px;
    padding: 22px;
    min-width: 0;
  }

  .amount-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    padding: 22px 16px 18px;
    border-radius: 18px;
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .token {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 12px 6px 6px;
    border-radius: 999px;
    background: var(--overlay-1);
    cursor: pointer;
  }

  .token:hover {
    background: var(--overlay-2);
  }

  .token:focus-visible,
  .sheet-row:focus-visible {
    box-shadow: var(--focus-ring);
    outline: none;
  }

  .token-symbol {
    font: 700 text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .token-bal {
    font: 500 text-size(12px) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .chevron,
  .row-chevron {
    width: 14px;
    height: 14px;
    flex: none;
    -webkit-mask: var(--icon-chevron-down) center/contain no-repeat;
    mask: var(--icon-chevron-down) center/contain no-repeat;
  }

  .chevron {
    background: var(--ink-3);
  }

  .amount {
    width: 100%;
    border: 0;
    outline: none;
    background: transparent;
    text-align: center;
    font: 700 text-size(40px) / 1.1 var(--font-sans);
    letter-spacing: -0.02em;
    color: var(--ink);
  }

  .amount-hint {
    font: 400 text-size(12px) / 1.4 var(--font-sans);
    color: var(--ink-4);
    text-align: center;
  }

  .amount-hint.warn,
  .foot-text.warn,
  .cost-value.warn {
    color: var(--status-warning);
  }

  .rows {
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--line-1);
    overflow: hidden;
  }

  .row {
    display: flex;
    flex-direction: column;
    border-top: 0;
  }

  .row.ruled {
    border-top: 1px solid var(--line-1);
  }

  .row-head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    cursor: pointer;
  }

  .row-head:hover {
    background: var(--overlay-1);
  }

  .row-head:focus-visible {
    box-shadow: inset var(--focus-ring);
    outline: none;
  }

  .row-icon {
    width: 18px;
    height: 18px;
    flex: none;
    background: var(--ink-3);
  }

  .row-label {
    flex: none;
    font: 600 var(--text-base) / 1 var(--font-sans);
    color: var(--ink-2);
  }

  .row-value {
    flex: 1;
    min-width: 0;
    text-align: right;
    font: 500 text-size(13px) / 1.3 var(--font-sans);
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-chevron {
    background: var(--ink-4);
    transform: rotate(0deg);
    transition: transform 0.2s;
  }

  .row-chevron.open {
    transform: rotate(180deg);
  }

  /* a row's panel (and the gate picker) grows open and shrinks closed; hidden once closed, so it leaves the tab order */
  .grow {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows var(--duration-base) var(--ease-out),
      visibility 0s linear var(--duration-base);

    &.open {
      grid-template-rows: 1fr;
      visibility: visible;
      transition:
        grid-template-rows var(--duration-base) var(--ease-out),
        visibility 0s;
    }
  }

  .clip {
    min-height: 0;
    overflow: hidden;
  }

  /* the panel's gap above the picker goes inside it, so a closed picker takes no room */
  .picker-grow {
    margin-top: -10px;
  }

  .picker-grow .picker {
    margin-top: 10px;
  }

  .panel {
    display: flex;
    padding: 2px 16px 16px;
  }

  .panel.column {
    flex-direction: column;
    gap: 12px;
  }

  .panel.column.gap10 {
    gap: 10px;
  }

  .panel.wrap {
    flex-wrap: wrap;
    gap: 6px;
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 44px;
    padding: 0 4px;
    border-radius: 12px;
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .step {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 9px;
    background: var(--overlay-1);
    color: var(--ink);
    font: 500 20px/1 var(--font-sans);
    cursor: pointer;
  }

  .step:hover {
    background: var(--overlay-2);
  }

  .stepper input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    text-align: center;
    font: 700 text-size(16px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .stepper input.search {
    padding: 0 8px;
    text-align: start;
    font: 400 text-size(15px) / 1 var(--font-sans);
  }

  .range {
    margin-top: -4px;
    font: 400 text-size(12px) / 1.4 var(--font-sans);
    color: var(--ink-4);
  }

  .choice {
    height: 34px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--line-2);
    color: var(--ink-2);
    font: 600 text-size(13px) / 1 var(--font-sans);
    cursor: pointer;
  }

  .choice.on {
    background: color-mix(in oklch, var(--accent) 16%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 55%, transparent);
    color: var(--accent-bright);
  }

  .choice.gate {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 12px 0 10px;
  }

  .choice.small {
    height: 32px;
    padding: 0 12px;
    font-size: var(--text-md);
  }

  .gate-icon {
    width: 15px;
    height: 15px;
    background: currentColor;
  }

  .gate-trail {
    width: 12px;
    height: 12px;
    background: currentColor;
    opacity: 0.8;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .picker {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: 12px;
    background: var(--surface-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .picker-title {
    font: 600 var(--text-md) / 1.3 var(--font-sans);
    color: var(--ink-2);
  }

  .aside {
    display: flex;
    flex-direction: column;
    gap: 18px;
    padding: 22px;
    background: var(--surface-0);
    border-left: 1px solid var(--line-1);
  }

  .caption {
    font: 600 text-size(11px) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .costs {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--surface-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .cost {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding-top: 0;
    border-top: 0;
  }

  .cost.total {
    padding-top: 10px;
    border-top: 1px solid var(--line-1);
  }

  .cost-label,
  .cost-value {
    font: 500 text-size(13px) / 1.3 var(--font-sans);
    color: var(--ink-3);
  }

  .cost-value {
    font-family: var(--font-mono);
    color: var(--ink-2);
  }

  .cost-label.strong,
  .cost-value.strong {
    font-weight: 700;
    color: var(--ink);
  }

  .per-winner {
    font: 400 text-size(12px) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .foot {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 22px;
    border-top: 1px solid var(--line-1);
  }

  .foot-text {
    flex: 1;
    min-width: 0;
    font: 500 var(--text-md) / 1.35 var(--font-sans);
    color: var(--ink-3);
  }

  .foot-text.quiet {
    color: var(--ink-4);
  }

  .token-layer {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--scrim);
    backdrop-filter: blur(4px);
  }

  .token-sheet {
    width: 100%;
    max-width: 380px;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 16px 40px rgba(0, 0, 0, 0.4);
    overflow: hidden;
  }

  .sheet-head {
    display: flex;
    align-items: center;
    padding: 0 8px 0 18px;
    height: 54px;
    border-bottom: 1px solid var(--line-1);
  }

  .sheet-title {
    flex: 1;
    font: 700 text-size(15px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .sheet-list {
    display: flex;
    flex-direction: column;
    padding: 6px;
  }

  .sheet-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    background: transparent;
    cursor: pointer;
  }

  .sheet-row.current,
  .sheet-row:hover {
    background: var(--overlay-1);
  }

  .sheet-symbol {
    flex: 1;
    font: 600 text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .sheet-bal {
    font: 500 text-size(13px) / 1 var(--font-mono);
    color: var(--ink-3);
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
