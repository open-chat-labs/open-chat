<script lang="ts">
    import "highlight.js/styles/base16/helios.css";
    import type { OpenChat } from "@client";
    import {
        allUsersStore,
        cashtagCoinsStore,
        exchangeRatesLookupStore,
        priceSourcesFor,
        priceSourcesStore,
        tokensBySymbolStore,
        userGroupSummariesStore,
    } from "@client";
    import { _ } from "svelte-i18n";
    import { getContext } from "svelte";
    import { isSingleEmoji } from "@src/utils/emojis";
    import { searchHighlight } from "@src/actions/searchHighlight";
    import {
        extractCashtagSymbols,
        extractMentionedUserGroupIds,
        extractMentionedUserIds,
        mentionedTokens,
        renderMarkdown,
        sameMentionedTokens,
        sameMentionedUserGroups,
        sameMentionedUsers,
        type MentionedToken,
        type MentionedUser,
        type MentionedUserGroup,
    } from "./markdownRender";

    const client = getContext<OpenChat>("client");

    interface Props {
        text: string;
        inline?: boolean;
        oneLine?: boolean;
        twoLine?: boolean;
        threeLine?: boolean;
        suppressLinks?: boolean;
        /** A chat search's words to highlight in the text (searchHighlight); none if undefined. */
        highlight?: string;
    }

    let {
        text,
        inline = true,
        oneLine = false,
        twoLine = false,
        threeLine = false,
        suppressLinks = false,
        highlight,
    }: Props = $props();

    const noUsers: MentionedUser[] = [];
    const noUserGroups: MentionedUserGroup[] = [];
    const noTokens: MentionedToken[] = [];

    let singleEmoji = $derived(isSingleEmoji(text));

    // Only messages that actually contain a mention subscribe to the user /
    // user-group stores, and they only re-render when a mentioned name
    // changes: returning the previous array reference when nothing changed
    // stops Svelte propagating to the parse+sanitise derived below.
    let mentionedUserIds = $derived(extractMentionedUserIds(text));
    let mentionedUserGroupIds = $derived(extractMentionedUserGroupIds(text));
    // and likewise the tokens and prices of cashtags, whose prices change every few minutes
    let cashtagSymbols = $derived(extractCashtagSymbols(text));

    let lastUsers = noUsers;
    let users = $derived.by(() => {
        if (mentionedUserIds.length === 0) return noUsers;
        const next: MentionedUser[] = [];
        for (const id of mentionedUserIds) {
            const u = $allUsersStore.get(id);
            if (u !== undefined) next.push({ id, userId: u.userId, username: u.username });
        }
        return sameMentionedUsers(next, lastUsers) ? lastUsers : (lastUsers = next);
    });

    let lastUserGroups = noUserGroups;
    let userGroups = $derived.by(() => {
        if (mentionedUserGroupIds.length === 0) return noUserGroups;
        const next: MentionedUserGroup[] = [];
        for (const id of mentionedUserGroupIds) {
            const g = $userGroupSummariesStore.get(id);
            if (g !== undefined) next.push({ id, groupId: g.id, name: g.name });
        }
        return sameMentionedUserGroups(next, lastUserGroups)
            ? lastUserGroups
            : (lastUserGroups = next);
    });

    let lastTokens = noTokens;
    let tokens = $derived.by(() => {
        if (cashtagSymbols.length === 0) return noTokens;
        const next = mentionedTokens(
            cashtagSymbols,
            $tokensBySymbolStore,
            $exchangeRatesLookupStore,
            $cashtagCoinsStore,
            credit,
        );
        return sameMentionedTokens(next, lastTokens) ? lastTokens : (lastTokens = next);
    });

    // the chip's tooltip, crediting where its price is from (as the card it opens does)
    function credit(source: string | undefined): string | undefined {
        const [s] = priceSourcesFor($priceSourcesStore, [source]);
        return s !== undefined
            ? $_("cashtag.priceDataBy", { values: { source: s.name } })
            : undefined;
    }

    let sanitized = $derived(
        renderMarkdown(
            {
                text: replaceDatetimes(client.stripLinkDisabledMarker(text)),
                inline,
                oneLine,
                suppressLinks,
                users,
                userGroups,
                tokens,
            },
            (msg, err) => client.logError(msg, err),
        ),
    );

    function replaceDatetimes(text: string): string {
        return text.replace(/@DateTime\((\d+)\)/g, (_, p1) => {
            return client.toDatetimeString(new Date(Number(p1)));
        });
    }
</script>

<p
    class="markdown-wrapper"
    class:inline
    class:oneLine
    class:twoLine
    class:threeLine
    class:suppressLinks
    class:singleEmoji
    use:searchHighlight={highlight}>
    {@html sanitized}
</p>

<style lang="scss">
    .markdown-wrapper:not(:empty) {
        display: inline;

        &:not(.inline) {
            display: block;
        }

        &.oneLine {
            display: block;
            @include ellipsis();
            word-wrap: break-word;
        }

        &.twoLine,
        &.threeLine {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            white-space: unset;
            overflow: hidden;
        }

        &.twoLine {
            -webkit-line-clamp: 2;
            line-clamp: 2;
        }

        &.threeLine {
            -webkit-line-clamp: 3;
            line-clamp: 3;
        }
    }

    // suppressLinks: its links take no clicks and read as the text around them, where a click is
    // the row's or the bubble's own. Here, not in a tree's stylesheet, so every tree gets it (a
    // mention and a cashtag go by the attribute)
    .suppressLinks :global(a) {
        pointer-events: none;
        color: inherit;
    }

    .singleEmoji:not(.oneLine) {
        display: block;
        text-align: center;
        font-size: 3.5rem;
        line-height: 3.5rem;
        color: "inherit";
        @include pop(300ms);

        :global(custom-emoji) {
            height: 3.5rem;
        }
    }
</style>
