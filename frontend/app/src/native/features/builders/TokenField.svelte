<!-- A payment builder's Token row (the prototype's): the token chosen with its balance, opening the
     token sheet. -->
<script lang="ts">
    import type { WalletToken } from "@openchat/ui/src/lib/types";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import { _ } from "svelte-i18n";
    import FlowPicker from "../wallet/FlowPicker.svelte";

    type Props = {
        face: WalletToken | undefined;
        /** The balance, formatted. */
        balance: string;
        onClick: () => void;
    };

    let { face, balance, onClick }: Props = $props();
</script>

<FlowPicker
    placeholder={$_("native.walletFlows.chooseToken")}
    icon="wallet"
    chosen={face !== undefined}
    {onClick}
>
    {#if face !== undefined}
        <TokenAvatar
            size={40}
            symbol={face.symbol}
            mark={face.mark}
            gradient={face.grad}
            logo={face.logo}
        />
        <span class="names">
            <span class="name">{face.symbol}</span>
            <span class="meta"
                >{$_("native.walletFlows.balance", { values: { amount: balance } })}</span
            >
        </span>
    {/if}
</FlowPicker>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .name {
        font: var(--weight-bold) text-size(15.5px) / 1.1 var(--font-sans);
        @include truncate;
    }

    .meta {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;
    }
</style>
