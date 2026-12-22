<!-- Send crypto (composer + → Send crypto). Recipient at the top: fixed in a DM (`recipient`), picked from `members` in a group.
     Token pill + amount with live USD, quick chips, fee in the hint; irreversibility line by the button.
     "Attach" → onAttach(transfer): host puts it in the composer as a chip; caption + Send posts it. `initial` edits a previous value.
     Tokens (balances, fees, minimums, prices) and the people you can pay come from the host; recipients are identified by id,
     tokens by `id` (several can share a symbol). Amounts are exact counts of a token's smallest unit, never floats.
     Esc closes the open picker, then the dialog; Cmd/Ctrl+Enter attaches. -->
<script lang="ts" module>
  /** A token you can send or offer: wallet balance, ledger fee, minimum amount and USD price. */
  export interface CryptoToken {
    /** Identifies the token (e.g. its ledger) when several share a symbol, as the draft's `tok` names it; defaults
     *  to the symbol. */
    id?: string;
    symbol: string;
    name?: string;
    mark: string;
    gradient: string;
    /** Its decimals: the amounts below are counts of 10^-decimals. */
    decimals: number;
    /** Wallet balance, in the token's smallest unit. */
    bal: bigint;
    /** Ledger fee per transfer, in the token's smallest unit. */
    fee: bigint;
    /** Smallest amount accepted, in the token's smallest unit. */
    min: bigint;
    /** USD per unit. */
    usd: number;
    /** Display decimals. */
    dp: number;
  }

  export interface CryptoMember {
    /** User id (principal) the transfer goes to. */
    id: string;
    name: string;
    handle: string;
    /** Avatar background. */
    grad?: string;
    /** Their picture, in place of the initial over `grad`. */
    avatarUrl?: string;
  }
</script>

<script lang="ts">
  import { getI18n, useT } from '../../lib/i18n';
  import { capAmount, formatUnits, fromUnits, shareUnits, textUnits, unitsInput } from '../../lib/amount';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { openFocus } from '../../lib/behaviours/openFocus';
  import type { Transfer } from '../../lib/types';
  import Button from '../../lib/components/Button.svelte';
  import IconButton from '../../lib/components/IconButton.svelte';
  import QuickAmountChips from '../../lib/components/QuickAmountChips.svelte';
  import TokenAvatar from '../../lib/components/TokenAvatar.svelte';
  import { cssUrl } from '../../lib/cssUrl';

  const DEFAULT_GRAD = 'linear-gradient(140deg,#2EE6A8,#1FB6FF)';
  const EMPTY: CryptoToken = { symbol: '', mark: '', gradient: DEFAULT_GRAD, decimals: 0, bal: 0n, fee: 0n, min: 0n, usd: 0, dp: 2 };
  const idOf = (x: CryptoToken) => x.id ?? x.symbol;

  const fmt = (units: bigint, tk: CryptoToken) => formatUnits(units, tk.decimals, tk.dp, i18n.locale ?? 'en');
  const usdFmt = (v: number) => (v === 0 ? '$0.00' : v < 0.01 ? '<$0.01' : `$${v.toLocaleString(i18n.locale ?? 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  type Member = CryptoMember;

  interface Props {
    /** Tokens that can be sent, with live balances and fees; the first is the default. */
    tokens: CryptoToken[];
    z?: number;
    /** Fixed recipient (a DM). */
    recipient?: Member | null;
    /** Pickable recipients (a group), when there is no fixed one. */
    members?: Member[];
    /** The member picked to start with (by id), for a new transfer: e.g. the one being replied to. */
    to?: string | null;
    initial?: Transfer | null;
    /** Reads the balances again (the host updates `tokens`), given the picked token's id. Without it there is no
     *  refresh button. */
    onRefresh?: (id: string) => void;
    /** The balances are being read: the refresh button's icon turns. */
    refreshing?: boolean;
    onAttach?: (transfer: Transfer) => void;
    onClose?: () => void;
  }

  let { tokens, z = 80, recipient = null, members = [], to: startTo = null, initial = null, onRefresh, refreshing = false, onAttach, onClose }: Props = $props();
  // closing plays the shared exit before the host unmounts it
  const flow = new DialogFlow();
  onDestroy(() => flow.destroy());
  const close = () => flow.dismiss(onClose);
  const t = useT();
  const i18n = getI18n();

  const draft = untrack(() => initial?.draft);
  // the first token, by its id: refreshed balances can put another first, which mustn't change the token being sent
  let tok = $state(draft?.tok ?? untrack(() => (tokens[0] ? idOf(tokens[0]) : '')));
  let amt = $state(draft?.amt ?? '');
  let to = $state<string | null>(draft?.to ?? untrack(() => startTo));
  let toOpen = $state(false);
  let tokOpen = $state(false);
  let query = $state('');
  let amountInput: HTMLInputElement;
  let searchInput = $state<HTMLInputElement>();

  onMount(() => openFocus(() => amountInput));

  // an edited transfer keeps its token; one the host no longer lists can't be sent until another is picked
  const T = $derived(
    tokens.find((x) => idOf(x) === tok) ?? (draft?.tok ? { ...EMPTY, id: draft.tok, symbol: untrack(() => initial?.token.symbol) ?? draft.tok } : (tokens[0] ?? EMPTY)),
  );
  const F = (units: bigint) => fmt(units, T);
  const canPick = $derived(!recipient && members.length > 0);
  const toMember = $derived(recipient ?? members.find((m) => m.id === to) ?? null);
  const a = $derived(textUnits(amt, T.decimals));
  const max = $derived(T.bal > T.fee ? T.bal - T.fee : 0n);
  // why Attach is disabled: a resource key ('' = ready) and its params
  const reason = $derived(
    !toMember
      ? 'chooseRecipient'
      : !a
        ? 'enterAmount'
        : a < T.min
          ? 'minimum'
          : a > max
            ? 'notEnough'
            : '',
  );
  const ok = $derived(!reason);
  const needle = $derived(query.trim().toLowerCase());
  const shownMembers = $derived(members.filter((m) => !needle || `${m.name} ${m.handle}`.toLowerCase().includes(needle)));
  const title = $derived(t(initial ? 'ui.sendCryptoDialog.editTitle' : 'ui.sendCryptoDialog.title'));

  function attach() {
    if (!ok || !toMember || !onAttach) return;
    const usd = fromUnits(a, T.decimals) * T.usd;
    onAttach({
      type: 'transfer',
      token: { symbol: T.symbol, mark: T.mark, gradient: T.gradient },
      amount: a,
      amountText: `${F(a)} ${T.symbol}`,
      usd,
      usdText: usdFmt(usd),
      recipient: { id: toMember.id, name: toMember.name, handle: toMember.handle },
      fee: T.fee,
      feeText: `${F(T.fee)} ${T.symbol}`,
      totalText: `${F(a + T.fee)} ${T.symbol}`,
      title: `${F(a)} ${T.symbol}`,
      summary: t('ui.sendCryptoDialog.summary', { handle: toMember.handle, usd: usdFmt(usd) }),
      draft: { tok: idOf(T), amt, to: toMember.id },
    });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (toOpen) toOpen = false;
      else if (tokOpen) tokOpen = false;
      else close();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      attach();
    }
  }

  function toggleTo() {
    if (!canPick) return;
    toOpen = !toOpen;
    query = '';
    setTimeout(() => searchInput?.focus(), 0);
  }

  const initialOf = (name: string) => (name || '?')[0];
  // their picture over their colour, else their initial on it
  const faceOf = (m: Member) => (m.avatarUrl ? `${cssUrl(m.avatarUrl)} center/cover no-repeat, ${m.grad || DEFAULT_GRAD}` : m.grad || DEFAULT_GRAD);
</script>

<div class="layer" class:closing={flow.closing} style:z-index={z}>
  <div class="scrim" onclick={() => close()} aria-hidden="true"></div>
  <div class="dialog" data-oc-managed="" tabindex="-1" role="dialog" aria-modal="true" aria-label={title} onkeydown={onKey}>
    <div class="header">
      <span class="title">{title}</span>
      {#if onRefresh}<IconButton variant="ghost" icon="refresh" label="ui.balanceCard.refresh" spinning={refreshing} onClick={() => onRefresh(idOf(T))} />{/if}
      <IconButton variant="ghost" icon="close" label="ui.common.close" onClick={() => close()} />
    </div>
    <div class="body">
      <div class="recipient">
        <div
          class="to"
          class:pickable={canPick}
          onclick={toggleTo}
          role={canPick ? 'button' : 'group'}
          tabindex={canPick ? 0 : -1}
          aria-haspopup={canPick ? 'listbox' : undefined}
          aria-expanded={canPick && toOpen}
          aria-label={canPick ? t(toMember ? 'ui.sendCryptoDialog.recipientNamed' : 'ui.sendCryptoDialog.recipientNone', { name: toMember?.name ?? '' }) : t('ui.sendCryptoDialog.recipient')}
        >
          <span class="to-label">{t('ui.sendCryptoDialog.to')}</span>
          {#if toMember}
            <span class="avatar" style:background={faceOf(toMember)}>{toMember.avatarUrl ? '' : initialOf(toMember.name)}</span>
            <div class="to-text"><span class="to-name">{toMember.name}</span><span class="to-handle">{toMember.handle}</span></div>
          {:else}
            <span class="avatar" style:background="var(--overlay-2)">?</span>
            <div class="to-text"><span class="to-name empty">{t('ui.sendCryptoDialog.chooseMember')}</span><span class="to-handle">{t('ui.sendCryptoDialog.anyoneInChat')}</span></div>
          {/if}
          {#if canPick}<span class="chevron"></span>{/if}
        </div>
        {#if canPick && toOpen}
          <div class="members" role="listbox" aria-label={t('ui.sendCryptoDialog.members')}>
            <input class="member-search" bind:this={searchInput} bind:value={query} placeholder={t('ui.sendCryptoDialog.searchMembers')} aria-label={t('ui.sendCryptoDialog.searchMembers')} />
            {#each shownMembers as m}
              {@const sel = !!toMember && m.id === toMember.id}
              <div
                class="member"
                class:sel
                onclick={() => {
                  to = m.id;
                  toOpen = false;
                }}
                role="option"
                tabindex="0"
                aria-selected={sel}
              >
                <span class="avatar small" style:background={faceOf(m)}>{m.avatarUrl ? '' : initialOf(m.name)}</span>
                <span class="member-name">{m.name}</span><span class="member-handle">{m.handle}</span>
              </div>
            {/each}
            {#if shownMembers.length === 0}<span class="no-members">{t('ui.sendCryptoDialog.noMembers')}</span>{/if}
          </div>
        {/if}
      </div>
      <div class="amount-card">
        <div class="token" onclick={() => (tokOpen = true)} role="button" tabindex="0" aria-label={t('ui.sendCryptoDialog.changeToken')} aria-haspopup="dialog">
          <TokenAvatar symbol={T.symbol} mark={T.mark} gradient={T.gradient} size={28} />
          <span class="token-symbol">{T.symbol}</span>
          <span class="token-balance">{F(T.bal)} {T.symbol}</span>
          <span class="chevron"></span>
        </div>
        <input
          class="amount"
          bind:this={amountInput}
          value={amt}
          oninput={(e) => (amt = e.currentTarget.value = capAmount(e.currentTarget.value, T.decimals))}
          inputmode="decimal"
          placeholder="0"
          aria-label={t('ui.sendCryptoDialog.amount')}
        />
        <span class="usd">≈ {usdFmt(fromUnits(a, T.decimals) * T.usd)}</span>
        <QuickAmountChips size="sm" onSelect={(f) => (amt = unitsInput(shareUnits(max, f, T.decimals, T.dp), T.decimals))} />
        <span class="hint" class:warn={!ok && reason !== 'enterAmount' && reason !== 'chooseRecipient'}
          >{t('ui.sendCryptoDialog.' + (ok ? 'feeAdded' : reason), { fee: F(T.fee), min: F(T.min), max: F(max), symbol: T.symbol })}</span
        >
      </div>
    </div>
    <div class="footer">
      <span class="warn-icon"></span>
      <span class="footer-text">{t('ui.sendCryptoDialog.irreversible')}</span>
      <Button label={initial ? 'ui.sendCryptoDialog.update' : 'ui.sendCryptoDialog.attach'} disabled={!ok} onClick={attach} />
    </div>
    {#if tokOpen}
      <div class="token-layer">
        <div class="token-dialog" role="dialog" aria-label={t('ui.sendCryptoDialog.token')}>
          <div class="token-head"><span class="token-title">{t('ui.sendCryptoDialog.token')}</span><IconButton variant="ghost" icon="close" label="ui.common.close" onClick={() => (tokOpen = false)} /></div>
          <div class="token-list">
            {#each tokens as tk (idOf(tk))}
              <div
                class="token-row"
                class:sel={idOf(tk) === idOf(T)}
                onclick={() => {
                  tok = idOf(tk);
                  amt = capAmount(amt, tk.decimals);
                  tokOpen = false;
                }}
                role="button"
                tabindex="0"
              >
                <TokenAvatar symbol={tk.symbol} mark={tk.mark} gradient={tk.gradient} size={40} />
                <span class="token-row-symbol">{tk.symbol}</span>
                <span class="token-row-balance">{fmt(tk.bal, tk)}</span>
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
    max-width: 480px;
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
    gap: 16px;
    padding: 20px 22px 22px;
  }

  .recipient {
    position: relative;
    display: flex;
    flex-direction: column;
  }

  .to {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 56px;
    padding: 0 14px 0 10px;
    border-radius: 14px;
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--line-1);
    cursor: default;
  }

  .to.pickable {
    cursor: pointer;
  }

  .to-label {
    font: 600 12.5px/1 var(--font-sans);
    color: var(--ink-4);
    width: 22px;
    text-align: center;
  }

  .avatar {
    width: 34px;
    height: 34px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font: 700 13px/1 var(--font-sans);
    color: #fff;
  }

  .avatar.small {
    width: 30px;
    height: 30px;
    font-size: 12px;
  }

  .to-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .to-name {
    font: 600 text-size(14px) / 1.1 var(--font-sans);
    color: var(--ink);
  }

  .to-name.empty {
    color: var(--ink-3);
  }

  .to-handle,
  .member-handle {
    font: 400 text-size(12px) / 1 var(--font-sans);
    color: var(--ink-4);
  }

  .chevron {
    width: 14px;
    height: 14px;
    background: var(--ink-3);
    -webkit-mask: var(--icon-chevron-down) center/contain no-repeat;
    mask: var(--icon-chevron-down) center/contain no-repeat;
  }

  .members {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    max-height: 300px;
    overflow-y: auto;
    padding: 6px;
    border-radius: 14px;
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-panel);
  }

  .member-search {
    flex: none;
    height: 38px;
    margin: 2px 2px 6px;
    padding: 0 12px;
    border: 0;
    border-radius: 10px;
    outline: none;
    background: var(--field);
    font: 500 var(--text-base) / 1 var(--font-sans);
    color: var(--ink);
  }

  .member {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 10px;
    background: transparent;
    cursor: pointer;
  }

  .member.sel,
  .member:hover,
  .token-row.sel,
  .token-row:hover {
    background: var(--overlay-1);
  }

  .member-name {
    flex: 1;
    font: 600 var(--text-base) / 1 var(--font-sans);
    color: var(--ink);
  }

  .no-members {
    padding: 14px 10px;
    font: 400 text-size(13px) / 1.4 var(--font-sans);
    color: var(--ink-4);
  }

  .amount-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 20px 16px 18px;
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

  .token-symbol {
    font: 700 text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .token-balance {
    font: 500 text-size(12px) / 1 var(--font-mono);
    color: var(--ink-4);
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

  .usd {
    font: 500 text-size(13px) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .hint {
    font: 400 text-size(12px) / 1.4 var(--font-sans);
    color: var(--ink-4);
    text-align: center;
  }

  .hint.warn {
    color: var(--status-warning);
  }

  .footer {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 22px;
    border-top: 1px solid var(--line-1);
  }

  .warn-icon {
    width: 15px;
    height: 15px;
    flex: none;
    background: var(--status-warning);
    -webkit-mask: var(--icon-warning) center/contain no-repeat;
    mask: var(--icon-warning) center/contain no-repeat;
  }

  .footer-text {
    flex: 1;
    min-width: 0;
    font: 500 var(--text-md) / 1.35 var(--font-sans);
    color: var(--ink-3);
  }

  .token-layer {
    position: absolute;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    border-radius: var(--radius-xl);
    background: var(--scrim);
    backdrop-filter: blur(4px);
  }

  .token-dialog {
    width: 100%;
    max-width: 360px;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 16px 40px rgba(0, 0, 0, 0.4);
    overflow: hidden;
  }

  .token-head {
    display: flex;
    align-items: center;
    padding: 0 8px 0 18px;
    height: 54px;
    border-bottom: 1px solid var(--line-1);
  }

  .token-title {
    flex: 1;
    font: 700 text-size(15px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .token-list {
    display: flex;
    flex-direction: column;
    padding: 6px;
  }

  .token-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    background: transparent;
    cursor: pointer;
  }

  .token-row-symbol {
    flex: 1;
    font: 600 text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .token-row-balance {
    font: 500 text-size(13px) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .to:focus-visible,
  .member:focus-visible,
  .token:focus-visible,
  .token-row:focus-visible {
    box-shadow: var(--focus-ring);
    outline: none;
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
