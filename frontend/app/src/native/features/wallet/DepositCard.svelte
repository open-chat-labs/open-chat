<!-- Where a token is received (the prototype's Receive): the QR card with the address (its middle
     dimmed) and the network chip, and the warning naming exactly what to send. Receive's, and the
     swap offer's when the wallet can't cover accepting it (SwapShortSheet). The networks, the
     address on each and what depositing costs are ReceiveAccount's and walletFlows'
     receiveNetworks; a token on several networks has a chip that opens them in an anchored menu. -->
<script lang="ts">
    import { currentUserIdStore, currentUserStore, type OpenChat } from "@client";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import QRCode from "@src/core/QRCode.svelte";
    import { ReceiveAccount, type ReceiveToken } from "@src/logic/wallet/receiveAccount.svelte";
    import { receiveNetworks, type ReceiveNetwork } from "@src/logic/wallet/walletFlows";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";
    import { addressParts } from "./flows.adapter";

    type Props = { token: ReceiveToken; logo: string | undefined; overlays: Overlays };

    let { token, logo, overlays }: Props = $props();

    const client = getContext<OpenChat>("client");

    // ---- where it's received

    const account = new ReceiveAccount(
        client,
        () => token,
        () => ({
            cryptoAccount: $currentUserStore.cryptoAccount,
            userId: $currentUserIdStore,
            principal: () => client.OcIdentityPrincipal,
        }),
    );
    const networks = $derived(
        receiveNetworks(account, token.symbol, (key, values) => $_(key, { values })),
    );
    const network = $derived(
        networks.find((n) => n.id === account.selectedNetwork) ?? networks[0],
    );
    const address = $derived(network?.address);
    const parts = $derived(address === undefined ? undefined : addressParts(address));

    /** The network chosen, with the address on it once it's known. */
    export function current(): ReceiveNetwork | undefined {
        return network;
    }

    // ---- the network chip's menu

    let networkAnchor = $state<HTMLElement | null>(null);
    useOverlay(
        untrack(() => overlays),
        () => networkAnchor !== null,
        () => (networkAnchor = null),
    );
</script>

{#if network !== undefined}
    <div class="card">
        <div class="qr">
            {#if address !== undefined}
                <QRCode text={address} logo={logo} />
            {:else if network.failed}
                <p class="qr-note">{$_("native.walletFlows.addressFailed")}</p>
            {:else}
                <Spinner size={28} label={$_("native.walletFlows.addressLoading")} />
            {/if}
        </div>
        {#if parts !== undefined}
            <span class="address">{parts.head}<span class="middle">{parts.middle}</span>{parts.tail}</span>
        {/if}
        {#if networks.length > 1}
            <button
                type="button"
                class="chip choosable"
                aria-haspopup="menu"
                aria-label={$_("native.walletFlows.chooseNetwork", { values: { network: network.label } })}
                onclick={(e) => (networkAnchor = e.currentTarget)}>
                <span class="dot"></span>{network.label}<span class="chip-chevron"></span>
            </button>
        {:else}
            <span class="chip"><span class="dot"></span>{network.label}</span>
        {/if}
    </div>

    <div class="warning">
        <span class="warning-icon" aria-hidden="true"></span>
        <span class="warning-text">
            <span>
                {$_("native.walletFlows.receiveWarning", {
                    values: { token: network.token ?? token.symbol, network: network.label },
                })}
            </span>
            {#if network.note !== undefined}<span class="note">{network.note}</span>{/if}
        </span>
    </div>
{/if}

<AnchoredMenu
    anchor={networkAnchor}
    items={networks.map((n) => ({ id: n.id, label: n.label }))}
    label={$_("native.walletFlows.network")}
    onSelect={(id) => (account.selectedNetwork = id)}
    onClose={() => (networkAnchor = null)} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .card {
        flex: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        padding: 20px 18px 18px;
        border-radius: 20px;
        background: var(--overlay-1);
    }

    // the QR stays black on white in both themes, so it scans
    .qr {
        width: 216px;
        height: 216px;
        padding: 16px;
        box-sizing: border-box;
        border-radius: 18px;
        background: #fff;
        @include flex-center;
        color: #0b0b10;
    }

    .qr-note {
        margin: 0;
        text-align: center;
        font: var(--weight-medium) text-size(13px) / 1.4 var(--font-sans);
    }

    .address {
        padding: 0 var(--space-6);
        text-align: center;
        word-break: break-all;
        font: var(--weight-medium) text-size(14px) / 1.55 var(--font-mono);
        color: var(--ink);
    }

    .middle {
        color: var(--ink-3);
    }

    .chip {
        display: flex;
        align-items: center;
        gap: var(--space-6);
        height: 28px;
        padding: 0 11px;
        border: 0;
        border-radius: 14px;
        background: var(--tint-pill);
        color: var(--ink-2);
        font: var(--weight-semibold) text-size(12.5px) / 1 var(--font-sans);

        &.choosable {
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;

            &:focus-visible {
                @include focus-ring;
            }
        }
    }

    .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--status-online);
    }

    .chip-chevron {
        width: 12px;
        height: 12px;
        background: var(--ink-3);
        mask: var(--icon-chevron-down) center / contain no-repeat;
    }

    .warning {
        flex: none;
        display: flex;
        gap: var(--space-12);
        padding: var(--space-12) 14px;
        border-radius: 14px;
        background: color-mix(in oklch, var(--status-warning) 10%, transparent);
    }

    .warning-icon {
        flex: none;
        width: 17px;
        height: 17px;
        margin-top: 1px;
        background: var(--status-warning);
        mask: var(--icon-warning) center / contain no-repeat;
    }

    .warning-text {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        font: var(--weight-medium) text-size(13px) / 1.45 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;
    }

    .note {
        color: var(--ink-3);
    }
</style>
