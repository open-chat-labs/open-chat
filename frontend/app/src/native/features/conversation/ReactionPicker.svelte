<!-- The emoji sheet behind the long-press menu's reactions + (MessageActions): the composer's emoji
     panel's emoji (EmojiGrid: Recent, the custom emoji packs, every emoji by category, the category
     bar) under a search field in the panel's style (EmojiSearchField). It's a bottom sheet's, not the keyboard slot's,
     so the search is a plain one: the field takes the keyboard, the sheet sits on it (the host's
     BottomSheet `keyboard`), and the results show under the field, in the grid. No GIFs (a reaction is an emoji) and no backspace. A reaction the user has on the
     message is marked, and picking it takes it off; one added goes to the front of Recent, the
     composer's too. A custom emoji reacts as `@CE(code)`; one from a pack not bought yet doesn't
     react, its pack is offered (`onBuy`, the web's rule: pickedReaction). It counts towards the quick reactions as every reaction added does
     (`toggleReaction`), so isn't counted here as the composer's picks are. -->
<script lang="ts">
    import { customEmojis, type PremiumItem } from "@client";
    import type { PickerEmojiItem } from "@openchat/ui/src/lib/types";
    import type { CustomEmojiPack } from "@src/logic/composer/customEmoji";
    import {
        alreadyReacted,
        EmojiPickerEmoji,
        pickedReaction,
    } from "@src/logic/composer/emojiPicker.svelte";
    import { onDestroy, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import EmojiGrid from "./EmojiGrid.svelte";
    import EmojiSearchField from "./EmojiSearchField.svelte";

    type Props = {
        /** Whose Recent it is. */
        userId: string;
        /** The custom emoji packs, each locked until it's bought. */
        packs: readonly CustomEmojiPack[];
        /** The reactions the user has on the message. */
        selected: readonly string[];
        onPick: (reaction: string) => void;
        /** A custom emoji from a pack not bought yet: its pack, and the reaction once it's bought. */
        onBuy: (item: PremiumItem, reaction: string) => void;
    };

    let { userId, packs, selected, onPick, onBuy }: Props = $props();

    // made as the sheet opens, so it has the Recent the composer left
    const emoji = new EmojiPickerEmoji(untrack(() => userId));
    onMount(() => emoji.open());
    onDestroy(() => emoji.dispose());

    let query = $state("");

    function typed(next: string) {
        query = next;
        emoji.search(next);
    }

    function clear() {
        query = "";
        emoji.clearSearch();
    }

    function pick(item: PickerEmojiItem) {
        const picked = pickedReaction(item, customEmojis);
        if (picked.kind === "buy") {
            onBuy(picked.item, picked.reaction);
        } else if (picked.kind === "react") {
            // taking a reaction off isn't a use of it; Recent keeps the reaction itself (a custom
            // emoji's `@CE(code)`, as the composer's picks)
            if (!alreadyReacted(item, selected, customEmojis)) emoji.sections.picked(picked.reaction);
            onPick(picked.reaction);
        }
    }
</script>

<div class="top">
    <EmojiSearchField
        value={query}
        placeholder={$_("ui.emojiPicker.search")}
        aria-label={$_("ui.emojiPicker.search")}
        onInput={typed}
        onClear={clear}
    />
</div>
<EmojiGrid {emoji} {packs} bind:query {selected} overSafeArea={false} onPick={pick} />

<style lang="scss">
    // the sheet's handle above it (22px); 07's top row under that
    .top {
        flex: none;
        display: flex;
        padding: var(--space-6) var(--space-12) var(--space-8);
    }
</style>
