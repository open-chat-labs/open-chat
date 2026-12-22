<!-- The Supported tokens sheet (native plan's 13 Root, Empty wallet; the prototype's token sheet with
     its "browse" target): a search, the tokens held ("Your tokens", amount and value), then the rest
     of the catalogue ("All tokens", their price). A token picked opens its page; a long-press, its
     menu (Hide or Show, the wallet's). One fixed height, as a sheet whose content changes (notes §1
     Sheets). A flow's token sheet is the same sheet (the prototype's token sheet with its "send",
     "receive", "swapFrom" and "swapTo" targets): its own title, only the tokens the flow takes, the
     one chosen marked, the search where the prototype has it, and no long-press menu. -->
<script lang="ts">
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { longPress } from "@openchat/ui/src/native/longPress";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import { _ } from "svelte-i18n";
    import { supportedSheet, type SheetRow, type WalletFigures } from "./wallet.adapter";

    type Props = {
        open: boolean;
        figures: WalletFigures;
        onClose: () => void;
        /** A token picked, by its id. */
        onPick: (id: string) => void;
        /** A token's row long-pressed (its menu: Hide or Show), by its id, with the row; a flow's has none. */
        onPress?: (id: string, symbol: string, row: HTMLElement) => void;
        /** The sheet's title (translated): Supported tokens without it. */
        title?: string;
        /** Whether it has the search. */
        searchable?: boolean;
        /** Only these tokens (by id), for a flow. */
        offered?: (id: string) => boolean;
        /** The token chosen now (by id), marked. */
        selected?: string;
    };

    let {
        open,
        figures,
        onClose,
        onPick,
        onPress,
        title,
        searchable = true,
        offered,
        selected,
    }: Props = $props();

    // a row's long-press, only where the sheet has the menu (the wallet's own, not a flow's)
    function pressable(node: HTMLElement, onLongPress: ((row: HTMLElement) => void) | undefined) {
        return onLongPress === undefined ? undefined : longPress(node, onLongPress);
    }

    let query = $state("");
    const sheet = $derived(supportedSheet(figures, query, offered));

    // the search starts empty the next time
    $effect(() => {
        if (!open) query = "";
    });
</script>

{#snippet rows(list: SheetRow[])}
    {#each list as t (t.id)}
        <button
            type="button"
            class="row"
            use:pressable={onPress && ((el) => onPress(t.id, t.symbol, el))}
            class:selected={t.id === selected}
            aria-current={t.id === selected || undefined}
            onclick={() => onPick(t.id)}>
            <TokenAvatar size={40} symbol={t.symbol} mark={t.mark} gradient={t.grad} logo={t.logo} />
            <span class="names">
                <span class="symbol">{t.symbol}</span>
                <span class="name">{t.name}</span>
            </span>
            <span class="right">
                <span class="main">{t.right}</span>
                {#if t.rightSub !== undefined}<span class="sub">{t.rightSub}</span>{/if}
            </span>
        </button>
    {/each}
{/snippet}

{#snippet search()}
    <div class="search">
        <Field
            placeholder={$_("native.wallet.searchTokens")}
            value={query}
            onInput={(e) => (query = e.currentTarget.value)}
            onClear={() => (query = "")}
            showShortcut={false} />
    </div>
{/snippet}

<BottomSheet
    {open}
    {onClose}
    title={title ?? $_("native.wallet.supportedTokens")}
    height={searchable ? "82%" : undefined}
    keyboard={softKeyboard.covering}
    header={searchable ? search : undefined}>
    <div class="list">
        {#if !searchable}
            <!-- a flow's own tokens only (Send's, Swap's to pay with): no sections, as the prototype's -->
            {@render rows([...sheet.yours, ...sheet.others])}
        {:else if sheet.yours.length > 0}
            <div class="label first"><ListSectionLabel label={$_("native.wallet.yourTokens")} /></div>
            {@render rows(sheet.yours)}
        {/if}
        {#if searchable && sheet.others.length > 0}
            <div class="label" class:first={sheet.yours.length === 0}>
                <ListSectionLabel label={$_("native.wallet.allTokens")} />
            </div>
            {@render rows(sheet.others)}
        {/if}
        {#if sheet.yours.length === 0 && sheet.others.length === 0}
            <p class="none">{$_("native.wallet.noMatch")}</p>
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .search {
        padding: 0 var(--space-16) var(--space-10);
    }

    // the tokens scroll under the search, which stays put
    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        padding: 0 var(--space-16) var(--scroll-end);
    }

    // a section label has 16px above it, 8px when it's first under the search (notes §1 Spacing)
    .label {
        padding: var(--space-16) 0 0 var(--space-4);

        &.first {
            padding-top: var(--space-8);
        }
    }

    .row {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 60px;
        padding: 0 var(--space-12);
        border: 0;
        border-radius: var(--radius-md);
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active,
        &.selected {
            background: var(--overlay-1);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .symbol {
        font: var(--weight-bold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .name {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-4);
        @include truncate;
    }

    .right {
        flex: none;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 5px;
    }

    .main {
        font: var(--weight-semibold) text-size(14px) / 1.2 var(--font-mono);
    }

    .sub {
        font: var(--weight-medium) text-size(12px) / 1 var(--font-mono);
        color: var(--ink-4);
    }

    .none {
        margin: 0;
        padding: var(--space-24) var(--space-8);
        text-align: center;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }
</style>
