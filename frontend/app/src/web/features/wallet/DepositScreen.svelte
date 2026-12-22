<!-- Where the user deposits a token, inside a dialog that found their wallet short of it (Tip, a swap
     offer's Accept), as the old desktop dialogs' AccountInfo: the token's own account on the IC,
     named (ckBTC, ckSOL, a oneSec token's ICP network), so no minter, no network fee and nothing to
     fetch. With `qr`, its QR code too. Remount it for another token. -->
<script lang="ts">
    import {
        currentUserIdStore,
        currentUserStore,
        type CryptocurrencyDetails,
        type OpenChat,
    } from "@client";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import QRCode from "@src/core/QRCode.svelte";
    import { ReceiveAccount } from "@src/logic/wallet/receiveAccount.svelte";
    import { icNetwork } from "@src/logic/wallet/receiveAddress";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        token: CryptocurrencyDetails;
        qr?: boolean;
    }

    let { token, qr = false }: Props = $props();

    const client = getContext<OpenChat>("client");

    const receive = new ReceiveAccount(
        client,
        () => token,
        () => ({
            cryptoAccount: $currentUserStore.cryptoAccount,
            userId: $currentUserIdStore,
            principal: () => client.OcIdentityPrincipal,
        }),
    );

    // never a native BTC / SOL or EVM address, whose network and fees this doesn't show
    receive.selectedNetwork = icNetwork(receive.networks);

    // what arrives at the address: ckBTC / ckSOL by their names, else the token
    const arriving = $derived.by(() => {
        const network = receive.selectedNetwork;
        return (
            (network === undefined ? undefined : receive.arrivingToken(network)) ?? token.symbol
        );
    });
</script>

<p class="advice">
    {$_("tokenTransfer.yourAccount", { values: { token: arriving } })}
</p>
{#if receive.address !== undefined}
    {#if qr}
        <div class="qr"><QRCode text={receive.address} logo={token.logo || undefined} /></div>
    {/if}
    <div class="address">
        <span class="account">{receive.address}</span>
        <CopyButton value={receive.address} variant="soft" />
    </div>
{:else}
    <p class="advice" class:failed={receive.failed}>
        {receive.failed ? $_("cryptoAccount.failedToGenerateAddress") : $_("generating")}
    </p>
{/if}
<p class="advice">{$_("tokenTransfer.makeDeposit")}</p>

<style lang="scss">
    .qr {
        align-self: center;
        width: 160px;
        height: 160px;
        margin: 0 auto;
        border-radius: var(--radius-md);
        overflow: hidden;
        background: #fff;
    }

    .address {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        padding: var(--space-12);
        border-radius: var(--radius-md);
        background: var(--overlay-1);
    }

    .account {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
        font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-mono);
        color: var(--ink-2);
    }

    .advice {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);

        &.failed {
            color: var(--status-danger);
        }
    }
</style>
