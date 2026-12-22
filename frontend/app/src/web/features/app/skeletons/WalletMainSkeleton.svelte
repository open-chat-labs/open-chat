<!-- The wallet's All activity or a token's page while its screen's code loads: the library's page
     itself, loading, as WalletMainScreen shows it while the tokens, their balances and the
     activity come (its header, All activity's filter tabs, the transactions skeleton). Its own
     Back (a token's page) goes back to All activity, so the region's toolbar isn't drawn over it
     (regionSkeleton's `skeletonDrawsOwnBack`); a tab picked meanwhile starts again as the screen
     takes over. -->
<script lang="ts">
    import WalletMain from "@openchat/ui/src/features/components/WalletMain.svelte";
    import { hideTokenBalances } from "@src/stores/settings";
    import { navigate } from "@src/utils/navigation";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();
    const nothing = () => {};

    const token = $derived(skeleton.kind === "walletMain" ? skeleton.token : undefined);
</script>

<div class="panel">
    <WalletMain
        tokens={[]}
        tokensLoading
        allActivityLoading
        balanceHidden={$hideTokenBalances}
        onBalanceHiddenChange={nothing}
        flows={["send", "receive", "swap"]}
        onViewChange={({ view }) => {
            if (view === "all" && token !== undefined) navigate("/wallet");
        }}
        request={token === undefined
            ? { view: "all", nonce: 1 }
            : { view: "token", token, nonce: 1 }} />
</div>

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
