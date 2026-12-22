<!-- Receive (native design notes §3.9 Flows; the plan's 13): the token (its sheet, the whole
     catalogue but for disabled tokens, opened from its field, which says "Choose a token" until one is chosen), then the QR card with the
     address (its middle dimmed) and the network chip, the warning naming exactly what to send, the
     @username card, and Copy / Share pinned at the bottom. The networks, the address on each and
     what depositing costs are ReceiveAccount's and walletFlows' receiveNetworks (the web's
     Receive's); a token on several networks (BTC or ckBTC, SOL or ckSOL, oneSec's chains) has a
     chip that opens them in an anchored menu. Its balance is refreshed every 10 s while it's open,
     as on the web. Share is the system share sheet (copied where there's none). -->
<script lang="ts">
    import {
        allUsersStore,
        cryptoLookup,
        currentUserIdStore,
        currentUserStore,
        type OpenChat,
    } from "@client";
    import { copyText } from "@openchat/ui/src/lib/clipboard";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { enabledLedgers } from "@src/logic/wallet/disabledTokens";
    import { shareText } from "@src/utils/share";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import DepositCard from "./DepositCard.svelte";
    import { tokenFace } from "./flows.adapter";
    import SupportedTokensSheet from "./SupportedTokensSheet.svelte";
    import type { WalletFigures } from "./wallet.adapter";
    import FlowPicker from "./FlowPicker.svelte";

    type Props = { ledger: string | undefined; context: ScreenContext; figures: WalletFigures };

    let { ledger, context, figures }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    // ---- the token: the one it opened on, else chosen from its field

    let chosen = $state(
        untrack(() =>
            ledger !== undefined && $cryptoLookup.get(ledger)?.enabled === false ? undefined : ledger,
        ),
    );
    let picking = $state(false);
    useOverlay(
        overlays,
        () => picking,
        () => (picking = false),
    );

    // every token but a disabled one
    const receivable = $derived(enabledLedgers($cryptoLookup.values()));
    const face = $derived(tokenFace(figures, chosen));
    const details = $derived(chosen === undefined ? undefined : $cryptoLookup.get(chosen));

    // where it's received (the card's): the network chosen, and the address on it
    let deposit = $state<DepositCard>();
    const network = $derived(deposit?.current());
    const address = $derived(network?.address);

    // deposits arrive while it's open
    $effect(() => {
        const id = chosen;
        if (id === undefined) return;
        const timer = setInterval(() => client.refreshAccountBalance(id, false), 10_000);
        return () => clearInterval(timer);
    });

    // ---- Copy and Share

    let copied = $state(false);
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;
    onDestroy(() => clearTimeout(copiedTimer));

    async function copy() {
        if (address === undefined || !(await copyText(address))) return;
        copied = true;
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => (copied = false), 1600);
        context.toast($_("native.walletFlows.addressCopied"));
    }

    async function copyUsername() {
        const username = $currentUserStore.username;
        if (await copyText(`@${username}`)) {
            context.toast($_("native.wallet.usernameCopied", { values: { username } }));
        }
    }

    function pick(id: string) {
        picking = false;
        if (id === chosen) return;
        chosen = id;
    }
</script>

<div class="flow">
    <NativePageHeader title={$_("native.walletFlows.receive")} onBack={context.back} />

    <div class="scroll">
        <FlowPicker
            placeholder={$_("native.walletFlows.chooseToken")}
            icon="wallet"
            chosen={face !== undefined}
            onClick={() => (picking = true)}>
            {#if face !== undefined}
                <TokenAvatar size={40} symbol={face.symbol} mark={face.mark} gradient={face.grad} logo={face.logo} />
                <span class="names">
                    <span class="symbol">{face.symbol}</span>
                    <span class="meta">{network?.label ?? ""}</span>
                </span>
            {/if}
        </FlowPicker>

        {#if face !== undefined && details !== undefined}
            {#key chosen}
                <DepositCard bind:this={deposit} token={details} logo={face.logo} {overlays} />
            {/key}

            {#if $currentUserStore.username}
                <div class="handle">
                    <Avatar size={40} color={swatchFor($currentUserIdStore)} url={$allUsersStore.get($currentUserIdStore)?.blobUrl} />
                    <span class="handle-text">
                        <span class="handle-name">@{$currentUserStore.username}</span>
                        <span class="handle-sub">{$_("native.walletFlows.payByName")}</span>
                    </span>
                    <button
                        type="button"
                        class="copy-handle"
                        aria-label={$_("native.walletFlows.copyUsername")}
                        onclick={copyUsername}><span class="copy-icon"></span></button>
                </div>
            {/if}
        {/if}
    </div>

    {#if face !== undefined}
        <div class="foot">
            <Button
                label={$_(copied ? "native.walletFlows.copied" : "native.walletFlows.copyAddress")}
                icon="copy"
                size="lg"
                fullWidth
                disabled={address === undefined}
                onClick={copy} />
            <Button
                label={$_("native.walletFlows.share")}
                icon="share"
                variant="secondary"
                size="lg"
                fullWidth
                disabled={address === undefined}
                onClick={() => address !== undefined && shareText(address)} />
        </div>
    {/if}
</div>

<SupportedTokensSheet
    open={picking}
    {figures}
    title={$_("native.walletFlows.chooseToken")}
    offered={(id) => receivable.has(id)}
    selected={chosen}
    onClose={() => (picking = false)}
    onPick={pick} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .flow {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .symbol {
        font: var(--weight-bold) text-size(15.5px) / 1.1 var(--font-sans);
    }

    .meta {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;
    }

    .handle {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-12) var(--space-8) var(--space-12) 14px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .handle-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    .handle-name {
        font: var(--weight-semibold) text-size(14.5px) / 1.2 var(--font-sans);
        color: var(--ink);
    }

    .handle-sub {
        font: var(--weight-regular) text-size(12.5px) / 1.35 var(--font-sans);
        color: var(--ink-3);
    }

    .copy-handle {
        flex: none;
        width: var(--touch-target);
        height: var(--touch-target);
        border: 0;
        background: none;
        @include flex-center;
        cursor: pointer;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .copy-icon {
        width: 18px;
        height: 18px;
        background: var(--ink-3);
        mask: var(--icon-copy) center / contain no-repeat;
    }

    .foot {
        flex: none;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--space-8);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
