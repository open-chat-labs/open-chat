<!-- A region while its screen's code loads (regionSkeleton, #10705): what the screen shows while
     its data loads, so the screen takes over without anything moving. The chat list is the
     library's panel itself, loading: its header (a community's shimmering), search and tabs real,
     its rows skeleton; a conversation is the header loading, the message skeleton and the
     composer (ConversationSkeleton); activity and the wallet are their library panels, loading,
     inert; a thread is ThreadSkeleton. Library parts and small helpers only: the screens' own code
     is what's loading. -->
<script lang="ts">
    import ActivityPanel from "@openchat/ui/src/features/components/ActivityPanel.svelte";
    import ChatListPanel from "@openchat/ui/src/features/components/ChatListPanel.svelte";
    import WalletMain from "@openchat/ui/src/features/components/WalletMain.svelte";
    import WalletPanel from "@openchat/ui/src/features/components/WalletPanel.svelte";
    import { routeStore, walletConfigStore } from "@client";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import {
        chatListFilterStore,
        favouritesListFilterStore,
        hideTokenBalances,
        walletCurrency,
    } from "@src/stores/settings";
    import { _ } from "svelte-i18n";
    import { chatListChrome } from "../chats/chatListChrome";
    import { listFilterIndex, listFilterMemory } from "../chats/listFilter";
    import ConversationSkeleton from "../conversation/ConversationSkeleton.svelte";
    import ThreadSkeleton from "../thread/ThreadSkeleton.svelte";
    import type { RegionSkeleton } from "./regionSkeleton";

    let { skeleton }: { skeleton: RegionSkeleton } = $props();
    const nothing = () => {};

    const chrome = $derived(
        skeleton.kind === "chats" ? chatListChrome(skeleton.scope, false) : undefined,
    );
    const memory = $derived(skeleton.kind === "chats" ? listFilterMemory(skeleton.scope.kind) : undefined);
    const selectedFilter = $derived(
        memory === "favourite"
            ? listFilterIndex($favouritesListFilterStore)
            : memory === "chats"
              ? listFilterIndex($chatListFilterStore)
              : 0,
    );
</script>

{#if skeleton.kind === "chats" && chrome !== undefined}
    <!-- inert: what's typed or picked here would be lost as the list's own screen takes over -->
    <div class="panel" inert>
        <ChatListPanel
            rows={[]}
            loading
            searchable
            headerKind={chrome.headerKind}
            headerLoading={chrome.headerLoading}
            headerTitle={chrome.titleKey === undefined ? undefined : $_(chrome.titleKey)}
            searchPlaceholder={chrome.searchPlaceholderKey === undefined
                ? undefined
                : $_(chrome.searchPlaceholderKey)}
            showTabs={chrome.showTabs}
            {selectedFilter} />
    </div>
{:else if skeleton.kind === "conversation"}
    <!-- the region's toolbar draws the panel toggle (and a narrow screen's Back) over it meanwhile -->
    <ConversationSkeleton kind={skeleton.header} backRoom={skeleton.backRoom} />
{:else if skeleton.kind === "thread"}
    <!-- its Back / Close do nothing until the thread's own screen is there, a moment later -->
    <ThreadSkeleton />
{:else if skeleton.kind === "activity"}
    <!-- the library's panel itself, loading, so its rows sit where the screen's will: inert, as
         its tabs and buttons would do nothing yet -->
    <div class="panel" inert>
        <ActivityPanel
            items={[]}
            loading
            onMarkRead={nothing}
            onMarkAllRead={nothing}
            onBack={skeleton.back ? nothing : undefined} />
    </div>
{:else if skeleton.kind === "wallet"}
    <!-- the library's panel itself, loading, as WalletPanelScreen shows it while the tokens and
         their balances come: its header, total and actions where the screen's will be, inert -->
    <div class="panel" inert>
        <WalletPanel
            tokens={[]}
            loading
            balancesLoading
            ratesLoading
            settings={{ ...panelSettings($walletConfigStore), currency: $walletCurrency }}
            balanceHidden={$hideTokenBalances}
            onAction={nothing}
            onHome={nothing}
            homeSelected={$routeStore.kind === "wallet_route" && $routeStore.view === "all"} />
    </div>
{:else if skeleton.kind === "walletMain"}
    <!-- the library's page itself, loading, as WalletMainScreen shows it while the tokens, their
         balances and the activity come: All activity's or the token's header and filters real,
         the transactions skeleton, inert -->
    <div class="panel" inert>
        <WalletMain
            tokens={[]}
            tokensLoading
            allActivityLoading
            balanceHidden={$hideTokenBalances}
            onBalanceHiddenChange={nothing}
            flows={["send", "receive", "swap"]}
            request={skeleton.token === undefined
                ? { view: "all", nonce: 1 }
                : { view: "token", token: skeleton.token, nonce: 1 }} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
