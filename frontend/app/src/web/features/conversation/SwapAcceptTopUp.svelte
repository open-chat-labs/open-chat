<!-- Accepting a swap offer the wallet can't cover: what it holds of the token asked for, with
     Refresh, and where to deposit more, as the old accept modal had them. Once the balance covers the
     offer the confirmation takes this one's place.
     TODO(design): the design has no accept dialog. -->
<script lang="ts">
    import { type CryptocurrencyDetails, formatTokens } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import { _ } from "svelte-i18n";
    import DepositScreen from "../wallet/DepositScreen.svelte";

    interface Props {
        token: CryptocurrencyDetails;
        balance: bigint;
        refreshing: boolean;
        onRefresh: () => void;
    }

    let { token, balance, refreshing, onRefresh }: Props = $props();
</script>

<div class="top-up">
    <div class="balance">
        <span>
            {$_("p2pSwap.tokenBalance", { values: { token: token.symbol } })}
            {formatTokens(balance, token.decimals)}
        </span>
        <Button
            label={$_("refresh")}
            variant="secondary"
            icon="refresh"
            busy={refreshing}
            disabled={refreshing}
            onClick={onRefresh} />
    </div>
    <DepositScreen {token} qr />
</div>

<style lang="scss">
    .top-up {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        min-width: 0;
    }

    .balance {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-8);
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }
</style>
