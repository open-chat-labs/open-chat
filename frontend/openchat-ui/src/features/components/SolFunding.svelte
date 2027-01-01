<script lang="ts">
  import { useT } from '../../lib/i18n';

  // Receive checks readiness locally. The control never sees the deposit address.
  interface Props {
    network?: string;
    token?: string;
    selected?: string;
    ready: boolean;
  }
  let { network, token, selected, ready }: Props = $props();
  const t = useT();
</script>

{#if network === 'SOL' && token === 'SOL' && (selected === undefined || selected === network) && ready}
  <details class="sol-funding">
    <summary>{t('ui.walletReceive.getSol')}</summary>
    <p>{t('ui.walletReceive.getSolNote')}</p>
    <div class="sol-routes" dir="ltr">
      <a href="https://www.bitpont.com/swap/usdc/sol/#swap-workspace" target="_blank" rel="noopener noreferrer">USDC (Solana) → SOL ↗</a>
      <a href="https://www.bitpont.com/bridge/ethereum/usdc/solana/sol/#bridgeTicket" target="_blank" rel="noopener noreferrer">USDC (Ethereum) → SOL ↗</a>
      <a href="https://www.bitpont.com/bridge/evm-56/usdc/solana/sol/#bridgeTicket" target="_blank" rel="noopener noreferrer">Binance-Peg USDC (BNB Smart Chain) → SOL ↗</a>
    </div>
  </details>
{/if}

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .sol-funding {
    font: var(--weight-regular) text-size(13px) / 1.5 var(--font-sans);
    color: var(--ink-2);
  }

  .sol-funding summary {
    cursor: pointer;
    padding-block: 10px;
    color: var(--ink);
  }

  .sol-funding p {
    margin: 8px 0;
  }

  .sol-routes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }

  .sol-routes a {
    padding-block: 10px;
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
