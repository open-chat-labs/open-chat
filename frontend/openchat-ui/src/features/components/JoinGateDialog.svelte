<!-- Join dialog for a gated community. Gates are a checklist; "all" shows progress, "any" turns rows into choices.
     Free checks (balance, neuron, Diamond) are resolved first; payments are charged together on "Pay and join".
     By hand: a gate's `id` (the host's, handed back with its payment or its confirmation), any Diamond membership (`lifetime: false`),
     and `other`, a requirement the host has checked itself (CHIT earned, a credential, locked …), shown met or not.
     Diamond is bought in the Diamond dialog (onGetDiamond) and never appears in this payment summary.
     Balances come from the host (tokens / chatBalance): pass fresh values to re-check, e.g. when the tab regains focus;
     "Check again" calls onRecheck. "Pay and join" calls onJoin with the ledger of every payment and waits: a rejection
     ends the spinner and shows an error, with everything left as it was.
     `title` names what's joined ("Join channel"; "Join community" without it). A gate the host tried to join with and
     was refused for (`refused`, the text saying so) shows not met whatever its other figures say, a payment or balance
     with "Check again" under it. `recurring`, the host's text saying the payments recur and how often, shows with the
     charges, so it is read before paying whatever the rule. `recheckNotice`, the host's text saying how often the gates are
     checked again, ends the lead: the host picks the unit and the plural form, so the library holds neither.
     `notice`, the host's text, shows above the requirements: how far a join that needs another try has got. -->
<script lang="ts" module>
  export interface Gate {
    kind: 'pay' | 'balance' | 'neuron' | 'diamond' | 'other';
    /** The host's key for the gate, handed back in onJoin's `paid` with its payment, or in `neurons` once confirmed. */
    id?: string;
    /** pay / balance: token, its ledger canister id and the amount. */
    symbol?: string;
    ledger?: string;
    amount?: number;
    /** pay: how much the wallet is short of this payment, counting the join's other payments on its ledger (the host's figure). Without it, the amount less the token's `held`. */
    short?: number;
    /** neuron, other: title, detail and (neuron) the confirmation wording — resource keys (or literal text). */
    label?: string;
    detail?: string;
    confirm?: string;
    /** diamond: false when any Diamond membership will do (lifetime only by default). */
    lifetime?: boolean;
    /** other: whether the host found the requirement met. */
    met?: boolean;
    /** other: the row's icon (an icons.js name); `gate` without it. */
    icon?: string;
    /** The host's join was refused for this requirement: the row's text saying so (a resource key or literal text). The row shows not met, whatever its other figures say. */
    refused?: string;
  }
</script>

<script lang="ts">
  import { getI18n, useT } from '../../lib/i18n';
  import { onDestroy } from 'svelte';
  import Button from '../../lib/components/Button.svelte';
  import DialogShell from '../../lib/components/DialogShell.svelte';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import Spinner from '../../lib/components/Spinner.svelte';
  import Toggle from '../../lib/components/Toggle.svelte';
  import TokenAvatar from '../../lib/components/TokenAvatar.svelte';
  import { toggleConfirmed } from '../../lib/joinGateConfirm';
  import CopyButton from '../../lib/components/CopyButton.svelte';
  const i18n = getI18n(); // number formatting follows the host locale

  const fmt = (n: number, dp?: number) => Number(n).toLocaleString(i18n.locale ?? 'en', { maximumFractionDigits: dp ?? 4 });

  type GateState = 'met' | 'pay' | 'todo' | 'short';

  interface Props {
    community: { name: string; members?: number; grad?: string };
    /** The dialog's title and its Join (without a payment): what's joined, e.g. "Join channel". */
    title?: string;
    /** all = every gate required; any = one of them is enough. */
    rule?: 'all' | 'any';
    gates: Gate[];
    tokens?: { symbol: string; held: number; mark: string; grad: string }[];
    /** Overrides the CHAT entry in tokens. */
    chatBalance?: number;
    /** The user's own deposit address, shown when a balance falls short. Without it the address row is hidden. */
    depositAddress?: string;
    isDiamond?: boolean;
    isLifetime?: boolean;
    /** The gates are checked again: the host's sentence saying so and how often (a resource key or literal text), which ends the lead. */
    recheckNotice?: string;
    /** The join's payments recur: the host's text saying so and how often (a resource key or literal text), shown with the charges. */
    recurring?: string;
    /** What to know before trying again: the host's text (a resource key or literal text), shown above the requirements, e.g. that the community was joined but not the channel. */
    notice?: string;
    /** Share of payments that goes to the community owner (the rest to the treasury), e.g. 0.98. */
    ownerShare: number;
    z?: number;
    /** Get Diamond, pressed on `gate`'s row. */
    onGetDiamond?: (gate: Gate) => void;
    /** Join, paying `paid` (ledger + amount each). `neurons`: the ids of the neuron gates confirmed, when there are any. Reject to keep the dialog open with an error. */
    onJoin?: (r: { paid: { id?: string; ledger: string; symbol: string; amount: number }[]; neuronConfirmed: boolean; neurons?: string[] }) => Promise<unknown> | void;
    /** Fetch fresh balances (the host then passes new `tokens` / `chatBalance`). "Check again" is hidden without it. */
    onRecheck?: () => Promise<unknown>;
    onClose?: () => void;
  }

  let {
    community,
    title = 'ui.joinGateDialog.title',
    rule = 'all',
    gates,
    tokens = [],
    chatBalance,
    depositAddress,
    isDiamond = false,
    isLifetime = false,
    recheckNotice,
    recurring,
    notice,
    ownerShare,
    z = 70,
    onGetDiamond,
    onJoin,
    onRecheck,
    onClose,
  }: Props = $props();
  const t = useT();

  // the neuron gates confirmed, by key: each is its own (#11348)
  let confirmed = $state.raw<string[]>([]);
  const key = (g: Gate) => g.id ?? String(gates.indexOf(g));
  let picked = $state<number | null>(null);
  let checking = $state(false);
  // join (and pay) in flight / leaving after it: the shared dialog contract (lib/behaviours/dialog.svelte.ts)
  // DialogShell has no exit animation, so leaving is immediate
  const flow = new DialogFlow({ exitMs: 0 });
  onDestroy(() => flow.destroy());
  const busy = $derived(flow.busy);

  const any = $derived(rule === 'any');

  function held(sym: string) {
    if (sym === 'CHAT' && chatBalance != null) return chatBalance;
    return tokens.find((x) => x.symbol === sym)?.held ?? 0;
  }

  const token = (sym: string) => tokens.find((x) => x.symbol === sym) ?? { symbol: sym, mark: sym[0], grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' };

  const figured = $derived(
    gates.map((g) => {
      if (g.kind === 'pay' || g.kind === 'balance') {
        const sym = g.symbol ?? '', amount = g.amount ?? 0, have = held(sym), tk = token(sym);
        const short = g.short ?? Math.max(0, amount - have), ok = short <= 0;
        const pay = g.kind === 'pay';
        return {
          gate: g,
          token: tk,
          icon: null,
          title: t(pay ? 'ui.joinGateDialog.payAmount' : 'ui.joinGateDialog.holdAmount', { amount: fmt(amount), symbol: sym }),
          detail: t('ui.joinGateDialog.youHave', { amount: fmt(have, 2), symbol: sym }),
          state: (ok ? (pay ? 'pay' : 'met') : 'short') as GateState,
          short: ok ? 0 : short,
          free: !pay,
        };
      }
      if (g.kind === 'neuron') {
        const mine = confirmed.includes(key(g));
        return {
          gate: g,
          token: null,
          icon: 'neuron',
          title: t(g.label || 'ui.joinGateDialog.neuronHolder'),
          detail: mine ? t('ui.joinGateDialog.confirmedByYou') : g.detail ? t(g.detail) : '',
          state: (mine ? 'met' : 'todo') as GateState,
          short: 0,
          free: true,
        };
      }
      if (g.kind === 'other')
        return {
          gate: g,
          token: null,
          icon: 'other',
          title: t(g.label ?? ''),
          detail: g.detail ? t(g.detail) : '',
          state: (g.met ? 'met' : 'todo') as GateState,
          short: 0,
          free: true,
        };
      if (g.lifetime === false)
        return {
          gate: g,
          token: null,
          icon: 'diamond',
          title: t('ui.joinGateDialog.diamondMember'),
          detail: t(isDiamond ? 'ui.joinGateDialog.isDiamond' : 'ui.joinGateDialog.notMember'),
          state: (isDiamond ? 'met' : 'todo') as GateState,
          short: 0,
          free: true,
        };
      return {
        gate: g,
        token: null,
        icon: 'diamond',
        title: t('ui.joinGateDialog.lifetimeDiamond'),
        detail: t(isLifetime ? 'ui.joinGateDialog.isLifetime' : isDiamond ? 'ui.joinGateDialog.diamondNotLifetime' : 'ui.joinGateDialog.notMember'),
        state: (isLifetime ? 'met' : 'todo') as GateState,
        short: 0,
        free: true,
      };
    }),
  );

  // a requirement the host's join was refused for (`refused`) shows not met, saying so
  const rows = $derived(
    figured.map((r) => (r.gate.refused === undefined ? r : { ...r, state: 'todo' as GateState, detail: t(r.gate.refused), short: 0 })),
  );

  const ready = (r: { state: GateState }) => r.state === 'met' || r.state === 'pay';
  const freeMet = $derived(rows.findIndex((r) => r.free && r.state === 'met'));
  // "any": default to a free way in you already meet, else the first ready one
  const selected = $derived.by(() => {
    if (!any) return -1;
    if (picked != null) return picked;
    const i = freeMet >= 0 ? freeMet : rows.findIndex(ready);
    return i < 0 ? 0 : i;
  });
  const chosen = $derived(any ? [rows[selected]].filter(Boolean) : rows);
  const pays = $derived(chosen.filter((r) => r.gate.kind === 'pay' && r.state === 'pay'));
  const nReady = $derived(rows.filter(ready).length);
  const canJoin = $derived(chosen.length > 0 && chosen.every(ready));
  const enabled = $derived(canJoin && !flow.locked && !!onJoin);
  const selGate = $derived(any ? rows[selected] : null);

  const reason = $derived.by(() => {
    if (canJoin) {
      if (!any) return t('ui.joinGateDialog.allReady', { count: rows.length });
      return selGate?.free ? t(selGate.gate.kind === 'diamond' ? 'ui.joinGateDialog.freeWithDiamond' : 'ui.joinGateDialog.freeWithRequirement') : t('ui.joinGateDialog.payingWayIn');
    }
    if (any) return selGate?.state === 'short' ? t('ui.joinGateDialog.notEnough', { symbol: selGate.gate.symbol ?? '' }) : t('ui.joinGateDialog.finishToJoin');
    const left = rows.length - nReady;
    return t('ui.joinGateDialog.left', { count: left });
  });

  const split = $derived(
    pays.length
      ? [
          { label: t('ui.joinGateDialog.ownerShare', { pct: Math.round(ownerShare * 100) }), value: pays.map((r) => `${fmt((r.gate.amount ?? 0) * ownerShare)} ${r.gate.symbol}`).join(' · ') },
          { label: t('ui.joinGateDialog.treasuryShare', { pct: Math.round((1 - ownerShare) * 100) }), value: pays.map((r) => `${fmt((r.gate.amount ?? 0) * (1 - ownerShare))} ${r.gate.symbol}`).join(' · ') },
        ]
      : [],
  );

  async function recheck(e: Event) {
    e.stopPropagation();
    if (checking || !onRecheck) return;
    checking = true;
    try {
      await onRecheck();
    } catch {
      // balances stay as they were; the user can try again
    } finally {
      checking = false;
    }
  }

  async function join() {
    if (!enabled || !onJoin) return;
    const paid = pays.map((r) => ({
      ...(r.gate.id === undefined ? {} : { id: r.gate.id }),
      ledger: r.gate.ledger ?? '',
      symbol: r.gate.symbol ?? '',
      amount: r.gate.amount ?? 0,
    }));
    const neurons = gates.flatMap((g) => (g.id !== undefined && confirmed.includes(g.id) ? [g.id] : []));
    // one join (and one payment) at a time; once joined the dialog leaves and hands back to the host
    const result = await flow.run(() => onJoin({ paid, neuronConfirmed: confirmed.length > 0, ...(neurons.length ? { neurons } : {}) }));
    if (result.ok) flow.leave(onClose);
  }

  // nothing closes while paying or leaving
  const close = () => flow.dismiss(onClose);
</script>

<DialogShell title={t(title)} width={520} height="auto" flush={true} {z} onClose={close}>
  <div class="content">
    <div class="intro">
      <div class="community">
        <span class="avatar" style:background={community.grad || 'var(--overlay-2)'}></span>
        <div class="names">
          <span class="name">{community.name}</span>
          <span class="meta">{community.members != null ? t('ui.joinGateDialog.metaMembers', { count: Number(community.members) }) : t('ui.joinGateDialog.meta')}</span>
        </div>
        <span class="rule" class:any>{t(any ? 'ui.joinGateDialog.ruleAny' : 'ui.joinGateDialog.ruleAll', { count: rows.length })}</span>
      </div>
      {#if notice}<span class="notice" role="status">{t(notice)}</span>{/if}
      <span class="lead">{any ? (recheckNotice ? t('ui.joinGateDialog.leadAnyRecheck', { recheck: t(recheckNotice) }) : t('ui.joinGateDialog.leadAny')) : recheckNotice ? t('ui.joinGateDialog.leadAllRecheck', { recheck: t(recheckNotice) }) : t('ui.joinGateDialog.leadAll')}</span>
      {#if !any}
        <div class="progress">
          <span class="segments">{#each rows as _, i}<span class="segment" class:done={i < nReady}></span>{/each}</span>
          <span class="progress-label">{t('ui.joinGateDialog.progress', { ready: nReady, total: rows.length })}</span>
        </div>
      {/if}
    </div>
    <div class="list" role={any ? 'radiogroup' : 'list'} aria-label={t('ui.joinGateDialog.requirements')}>
      {#each rows as r, i}
        {@const isSel = any && i === selected}
        {@const skipped = any && !isSel && freeMet >= 0 && r.gate.kind === 'pay'}
        {@const active = !any || isSel}
        {@const chip = skipped ? 'skip' : r.state}
        <div
          class="gate"
          class:any
          class:selected={isSel}
          class:skipped
          role={any ? 'radio' : 'listitem'}
          aria-checked={any ? isSel : undefined}
          tabindex={any ? 0 : undefined}
          onclick={any ? () => !busy && (picked = i) : undefined}
        >
          <div class="gate-row">
            {#if any}<span class="radio" aria-hidden="true"><span class="radio-dot"></span></span>{/if}
            {#if r.token}<TokenAvatar symbol={r.token.symbol} mark={r.token.mark} gradient={r.token.grad} size={40} />{/if}
            {#if r.icon}<span class="gate-icon"><span class="gate-glyph {r.icon}" style:--glyph={r.gate.kind === 'other' ? `var(--icon-${r.gate.icon ?? 'gate'})` : undefined}></span></span>{/if}
            <span class="gate-text">
              <span class="gate-title">{r.title}</span>
              <span class="gate-detail" class:short={r.state === 'short'}>{skipped ? t('ui.joinGateDialog.notNeededQualify') : r.detail}</span>
            </span>
            <span class="chip {chip}"
              >{#if chip === 'met' || chip === 'pay'}<span class="chip-icon"></span>{/if}{chip === 'met'
                ? t('ui.joinGateDialog.chipMet')
                : chip === 'pay'
                  ? t('ui.joinGateDialog.chipPay')
                  : chip === 'todo'
                    ? t('ui.joinGateDialog.chipTodo')
                    : chip === 'skip'
                      ? t('ui.joinGateDialog.chipSkip')
                      : t('ui.joinGateDialog.chipShort', { amount: fmt(r.short, 2) })}</span
            >
          </div>
          {#if active && r.state === 'short'}
            <div class="extra">
              <span class="extra-text"
                >{r.gate.kind === 'pay'
                  ? t('ui.joinGateDialog.addToCover', { amount: fmt(r.short, 2), symbol: r.gate.symbol ?? '' })
                  : t('ui.joinGateDialog.topUp', { amount: fmt(r.short, 2), symbol: r.gate.symbol ?? '' })}</span
              >
              {#if depositAddress}
              <div class="address">
                <span class="address-text">{depositAddress}</span>
                <CopyButton value={depositAddress} label="ui.joinGateDialog.copyWalletAddress" size="md" />
              </div>
              {/if}
              {#if onRecheck}
                <div class="recheck-row">
                  <span class="recheck" onclick={recheck} role="button" tabindex="0" aria-busy={checking}><span class="recheck-icon" class:spinning={checking}></span>{t(checking ? 'ui.joinGateDialog.checking' : 'ui.joinGateDialog.checkAgain')}</span>
                  <span class="recheck-hint">{t('ui.joinGateDialog.recheckHint')}</span>
                </div>
              {/if}
            </div>
          {/if}
          {#if active && r.gate.refused !== undefined && (r.gate.kind === 'pay' || r.gate.kind === 'balance') && onRecheck}
            <div class="extra">
              <div class="recheck-row">
                <span class="recheck" onclick={recheck} role="button" tabindex="0" aria-busy={checking}><span class="recheck-icon" class:spinning={checking}></span>{t(checking ? 'ui.joinGateDialog.checking' : 'ui.joinGateDialog.checkAgain')}</span>
              </div>
            </div>
          {/if}
          {#if active && r.gate.kind === 'neuron' && r.state === 'todo' && r.gate.refused === undefined}
            <div class="extra">
              <div class="confirm">
                <Toggle on={confirmed.includes(key(r.gate))} label={r.gate.confirm || 'ui.joinGateDialog.confirmNeuron'} onChange={() => (confirmed = toggleConfirmed(confirmed, key(r.gate), any))} />
              </div>
              <span class="small">{t('ui.joinGateDialog.checkedOnJoin')}</span>
            </div>
          {/if}
          {#if active && r.gate.kind === 'diamond' && r.state === 'todo'}
            <div class="extra diamond">
              <span class="diamond-text">{t(r.gate.lifetime === false ? 'ui.joinGateDialog.diamondMemberPitch' : 'ui.joinGateDialog.diamondPitch')}</span>
              <Button label={t(r.gate.lifetime === false ? 'ui.joinGateDialog.getDiamondMember' : 'ui.joinGateDialog.getDiamond')} variant="secondary" onClick={() => onGetDiamond?.(r.gate)} />
            </div>
          {/if}
        </div>
      {/each}
    </div>
    <div class="footer">
      {#if pays.length}
        <div class="charges">
          <div class="charge-total">
            <span class="charge-label">{t('ui.joinGateDialog.chargedOnJoin')}</span><span class="charge-amount">{pays.map((r) => `${fmt(r.gate.amount ?? 0)} ${r.gate.symbol}`).join(' + ')}</span>
          </div>
          {#each split as part}<div class="charge-split"><span class="split-label">{part.label}</span><span class="split-value">{part.value}</span></div>{/each}
          {#if recurring}<span class="charge-label">{t(recurring)}</span>{/if}
        </div>
      {/if}
      <div class="action-row">
        {#if flow.failed}
          <span class="reason failed" role="alert">{t('ui.joinGateDialog.joinFailed')}</span>
        {:else}
          <span class="reason" class:ready={canJoin} class:free={canJoin && any && !!selGate?.free} aria-live="polite">{reason}</span>
        {/if}
        <span class="cta" class:ready={canJoin} class:enabled class:busy onclick={join} role="button" tabindex={enabled ? 0 : -1} aria-disabled={!canJoin} aria-busy={busy}>
          {#if busy}
            <Spinner size={16} tone="ink" label={t('ui.joinGateDialog.joining')} />
          {:else}
            <span>{t(pays.length ? 'ui.joinGateDialog.payAndJoin' : title)}</span>
          {/if}
        </span>
      </div>
    </div>
  </div>
</DialogShell>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .content {
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    padding: var(--space-18) var(--space-22) var(--space-12);
  }

  .community {
    display: flex;
    align-items: center;
    gap: var(--space-12);
  }

  .avatar {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 12px;
  }

  .names {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .name {
    font: var(--weight-semibold) var(--text-md) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .meta {
    font: var(--weight-regular) var(--text-sm) / 1.2 var(--font-sans);
    color: var(--ink-4);
  }

  .rule {
    flex: none;
    display: flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    font: var(--weight-bold) var(--text-xs) / 1 var(--font-sans);
    color: var(--accent-bright);
  }

  .rule.any {
    background: color-mix(in oklch, var(--status-verified) 15%, transparent);
    color: var(--status-verified);
  }

  .lead {
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .notice {
    padding: var(--space-10) var(--space-12);
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    font: var(--weight-medium) var(--text-sm) / 1.45 var(--font-sans);
    color: var(--ink);
  }

  .progress {
    display: flex;
    align-items: center;
    gap: var(--space-10);
  }

  .segments {
    flex: 1;
    display: flex;
    gap: 4px;
  }

  .segment {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--overlay-2);
    transition: background var(--duration-base);
  }

  .segment.done {
    background: var(--status-online);
  }

  .progress-label {
    flex: none;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    padding: var(--space-4) var(--space-14) var(--space-16);
  }

  .gate {
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    background: var(--surface-2);
    box-shadow: none;
    opacity: 1;
    cursor: default;
    outline: none;
    transition:
      box-shadow var(--duration-fast),
      opacity var(--duration-base);
  }

  .gate.any {
    cursor: pointer;
  }

  .gate.selected {
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }

  .gate.skipped {
    opacity: 0.6;
  }

  .gate:focus-visible {
    box-shadow: var(--focus-ring);
  }

  .gate-row {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-height: 64px;
    box-sizing: border-box;
    padding: var(--space-10) var(--space-14) var(--space-10) var(--space-12);
  }

  .radio {
    flex: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    box-sizing: border-box;
    box-shadow: inset 0 0 0 1.5px var(--line-3);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .selected .radio {
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .radio-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: transparent;
  }

  .selected .radio-dot {
    background: var(--accent);
  }

  .gate-icon {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--overlay-2);
  }

  .gate-glyph {
    width: 19px;
    height: 19px;
  }

  .gate-glyph.neuron {
    background: var(--accent-bright);
    mask: var(--icon-neuron) center/contain no-repeat;
  }

  .gate-glyph.diamond {
    background: var(--status-chit);
    mask: var(--icon-diamond) center/contain no-repeat;
  }

  // a requirement the host checked: its own icon (--glyph)
  .gate-glyph.other {
    background: var(--ink-2);
    mask: var(--glyph) center/contain no-repeat;
  }

  .gate-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .gate-title {
    font: var(--weight-semibold) var(--text-md) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .gate-detail {
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .gate-detail.short {
    color: var(--status-warning);
  }

  .chip {
    flex: none;
    display: flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 9px;
    border-radius: var(--radius-pill);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-sans);
  }

  .chip.met {
    background: color-mix(in oklch, var(--status-online) 14%, transparent);
    color: var(--status-online);
  }

  .chip.pay {
    background: var(--overlay-2);
    color: var(--ink-2);
  }

  .chip.todo,
  .chip.short {
    background: color-mix(in oklch, var(--status-warning) 14%, transparent);
    color: var(--status-warning);
  }

  .chip.skip {
    background: transparent;
    color: var(--ink-4);
  }

  .chip-icon {
    display: block;
    width: 12px;
    height: 12px;
    background: currentColor;
  }

  .met .chip-icon {
    mask: var(--icon-check) center/contain no-repeat;
  }

  .pay .chip-icon {
    mask: var(--icon-wallet) center/contain no-repeat;
  }

  .extra {
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    padding: 0 var(--space-14) var(--space-14) 64px;
  }

  .extra-text,
  .diamond-text {
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .address {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    height: 40px;
    padding: 0 6px 0 12px;
    border-radius: 10px;
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .address-text {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    @include glyph-room;
  }

  .recheck-row {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    flex-wrap: wrap;
  }

  .recheck {
    display: flex;
    align-items: center;
    gap: 6px;
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--accent-bright);
    cursor: pointer;
    user-select: none;
  }

  .recheck-icon {
    width: 14px;
    height: 14px;
    background: currentColor;
    mask: var(--icon-refresh) center/contain no-repeat;
    transition: transform 0.6s;
  }

  .recheck-icon.spinning {
    transform: rotate(-360deg);
  }

  .recheck-hint {
    font: var(--weight-regular) var(--text-xs) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .confirm {
    display: flex;
    padding: var(--space-12);
    border-radius: 10px;
    background: var(--overlay-1);
  }

  .small {
    font: var(--weight-regular) var(--text-xs) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .extra.diamond {
    flex-direction: row;
    align-items: center;
    gap: var(--space-12);
    flex-wrap: wrap;
  }

  .diamond-text {
    flex: 1 1 180px;
    min-width: 0;
  }

  .footer {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    padding: var(--space-14) var(--space-22) var(--space-22);
    border-top: 1px solid var(--line-1);
  }

  .charges {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .charge-total {
    display: flex;
    align-items: baseline;
    gap: var(--space-10);
  }

  .charge-label {
    flex: 1;
    font: var(--weight-semibold) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-2);
  }

  .charge-amount {
    font: var(--weight-bold) var(--text-md) / 1 var(--font-sans);
    color: var(--ink);
  }

  .charge-split {
    display: flex;
    gap: var(--space-10);
  }

  .split-label {
    flex: 1;
    font: var(--weight-regular) var(--text-xs) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .split-value {
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .action-row {
    display: flex;
    align-items: center;
    gap: var(--space-12);
  }

  .reason {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--status-warning);
    text-wrap: pretty;
  }

  .reason.ready {
    color: var(--ink-3);
  }

  .reason.free {
    color: var(--status-online);
  }

  .cta {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-8);
    min-width: 148px;
    height: 40px;
    box-sizing: border-box;
    padding: 0 var(--space-18);
    border-radius: var(--radius-md);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-md) / 1 var(--font-sans);
    color: var(--ink-4);
    cursor: not-allowed;
    user-select: none;
    transition: background var(--duration-fast);
  }

  .cta.ready {
    background: var(--accent);
    color: var(--on-accent);
  }

  .cta.busy {
    cursor: progress;
  }

  .cta.enabled {
    cursor: pointer;
  }

  .cta.enabled:hover {
    filter: brightness(1.08);
  }

  .cta:focus-visible {
    box-shadow: var(--focus-ring);
  }

  .reason.failed {
    color: var(--status-danger);
  }
</style>
