<!-- The wallet's tokens while their screen's code loads: the library's panel itself, loading, as
     WalletPanelScreen shows it while the tokens and their balances come (its header, total and
     actions where the screen's will be, the refresh button too), inert. -->
<script lang="ts">
    import WalletPanel from "@openchat/ui/src/features/components/WalletPanel.svelte";
    import { routeStore, walletConfigStore } from "@client";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import { hideTokenBalances, walletCurrency } from "@src/stores/settings";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();

    const nothing = () => {};
    const refresh = async () => {};
</script>

{#if skeleton.kind === "wallet"}
    <div class="panel" inert>
        <WalletPanel
            tokens={[]}
            loading
            balancesLoading
            ratesLoading
            settings={{ ...panelSettings($walletConfigStore), currency: $walletCurrency }}
            balanceHidden={$hideTokenBalances}
            onAction={nothing}
            onRefresh={refresh}
            onHome={nothing}
            homeSelected={$routeStore.kind === "wallet_route" && $routeStore.view === "all"} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
