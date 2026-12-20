<!-- The people to invite to a group or community being created (Create group's Members step,
     Create community's Invite people): a search by name or @username (the library's Field), the
     people picked as wrapping chips in place of `none`, a divider, then the people the user has
     DMs with (Suggested) or, searching, everyone found, as checkbox rows (details' InviteRow).
     Its parts are the screen's own flex rows: the list takes what's left. -->
<script lang="ts">
    import {
        allUsersStore,
        currentUserIdStore,
        directChatUsers,
        ownUserAvatarUrl,
        serverDirectChatsStore,
        type OpenChat,
        type UserSummary,
    } from "@client";
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import UserChip from "@openchat/ui/src/lib/components/UserChip.svelte";
    import { searchTerm } from "@src/logic/chats/chatSearch";
    import { TermSearch } from "@src/logic/chats/termSearch.svelte";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { SUGGESTED_LIMIT } from "@src/logic/members/invitePeople";
    import { getContext, onDestroy } from "svelte";
    import { _ } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import { chipName } from "../details/invite.adapter";
    import InviteRow from "../details/InviteRow.svelte";
    import { invitable } from "./settings.adapter";

    type Props = {
        /** The people picked so far. */
        picks: UserSummary[];
        onToggle: (user: UserSummary) => void;
        /** What shows in the chips' place while no one is picked. */
        none: string;
    };

    let { picks, onToggle, none }: Props = $props();

    const client = getContext<OpenChat>("client");

    const me = $derived($currentUserIdStore);
    let query = $state("");
    const term = $derived(searchTerm(query));
    const people = new TermSearch((term) => client.searchUsers(term, 20));
    onDestroy(() => people.dispose());

    function onInput(next: string) {
        query = next;
        people.set(searchTerm(next));
    }

    // the latest of the people DM'd, as many as the invite screen suggests; the search is of everyone
    const suggested = $derived(
        directChatUsers($serverDirectChatsStore, $allUsersStore)
            .filter((u) => invitable(u, me))
            .slice(0, SUGGESTED_LIMIT),
    );
    const found = $derived.by((): UserSummary[] => {
        const results = people.results;
        return results.kind === "found" && results.term === term
            ? results.found.filter((u) => invitable(u, me))
            : [];
    });
    const searching = $derived(term !== "" && people.results.kind === "searching");
    const shown = $derived(term === "" ? suggested : found);

    const picked = (userId: string) => picks.some((u) => u.userId === userId);

    const displayName = (user: UserSummary) => user.displayName ?? user.username;
</script>

<div class="field">
    <Field
        placeholder={$_("native.invite.search")}
        value={query}
        onInput={(e) => onInput(e.currentTarget.value)}
        onClear={() => onInput("")}
        showShortcut={false}
    />
</div>

<div class="chips">
    {#each picks as user (user.userId)}
        <UserChip
            label={chipName(displayName(user), user.username)}
            photoUrl={ownUserAvatarUrl(user)}
            color={senderColor(user.userId)}
            onRemove={() => onToggle(user)}
        />
    {:else}
        <span class="placeholder">
            <span class="placeholder-icon" aria-hidden="true"></span>
            {none}
        </span>
    {/each}
</div>

<div class="list" {@attach aboveKeyboard()}>
    <span class="label">
        {$_(term === "" ? "native.invite.suggested" : "native.invite.results")}
        {#if searching}<Spinner size={12} />{/if}
    </span>
    {#each shown as user (user.userId)}
        <InviteRow
            name={displayName(user)}
            sub={`@${user.username}`}
            photoUrl={ownUserAvatarUrl(user)}
            color={senderColor(user.userId)}
            end={{ kind: "check", on: picked(user.userId), onToggle: () => onToggle(user) }}
        />
    {:else}
        {#if !searching}
            <span class="hint">
                <span class="hint-icon" aria-hidden="true"></span>
                {$_(
                    term === ""
                        ? "native.invite.searchHint"
                        : "native.groupSettings.create.noMatches",
                )}
            </span>
        {/if}
    {/each}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .field {
        flex: none;
        padding: var(--space-4) var(--space-16) var(--space-10);
    }

    // the picks, wrapping, or the placeholder in their place; the divider under them
    .chips {
        flex: none;
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-6);
        min-height: 36px;
        max-height: 30%;
        overflow-y: auto;
        padding: 0 var(--space-16) var(--space-12);
        box-shadow: inset 0 -1px 0 var(--line-1);
    }

    .placeholder {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        min-height: 36px;
        font: var(--weight-medium) text-size(14px) / 1.3 var(--font-sans);
        color: var(--ink-4);
    }

    .placeholder-icon {
        flex: none;
        @include icon(users, 16px, var(--ink-4));
    }

    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        padding: 14px var(--space-16) var(--space-24);
    }

    .label {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        padding: var(--space-8) var(--space-4) var(--space-2);
        font: var(--weight-semibold) text-size(12px) / 1.2 var(--font-sans);
        color: var(--ink-4);
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }

    .hint {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        padding: var(--space-16) var(--space-4);
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }

    .hint-icon {
        @include icon(search, 16px, var(--ink-4));
    }
</style>
