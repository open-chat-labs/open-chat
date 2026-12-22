<!-- A group's, channel's or community's members (native plan 10, Design Notes §3.6), pushed from
     its details (MembersScreen for a group or channel, CommunityMembersScreen for a community).
     Owners, admins and moderators get tabs (@client's memberTabs): Members | Lapsed | Blocked where
     the group or its community has access gates, Members | Blocked where it hasn't; a regular member
     sees the members only. It always opens on Members, and switching tabs clears the search (the
     library's Field, with its clear ×, as Invite people's), whose placeholder follows the tab.
     Members: the search (a large group holds only its first page of members, so it finds the others
     as the web's panel does), in a channel a card that opens its community's members (as the web's
     panel has), Invite people for someone who may invite, then the members in role
     sections (Owners, Admins, Moderators, Members). The ⋯ on your own row offers the roles below
     yours, confirmed in an alert, unless you're the last owner. The ⋯ on a member at or below your rank offers
     the roles up to your own where your role meets "Change member roles", and Remove and Block where
     it meets "Remove / block members" (@client's memberMenu); Block only in a public group, as the backend
     blocks in no other (a channel's blocking is its community's); with neither, it says so in a
     toast. Lapsed: their ⋯ removes them from the group; Blocked: theirs
     unblocks them; both under "Remove / block members" (listedUserMenu). Removing, blocking and
     unblocking wait out their Undo before they're sent (a block takes them out of the group, which
     unblocking can't undo); unblocking says they can join again. Tapping someone opens their
     profile sheet, where a platform moderator can suspend them (SuspendSheet) or lift it. The operations are the web panel's (logic/members/MemberManagement). -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        chatIdentifierToString,
        chatListScopeStore,
        chatSummariesListStore,
        currentUserIdStore,
        hasAccessGates,
        knownMembers,
        listedUserMenu,
        memberHasMenu,
        memberMatchesSearch,
        memberMenu,
        memberSections,
        memberTabs,
        ROLE_NONE,
        ROLE_OWNER,
        selectedCommunityMembersStore,
        selectedCommunitySummaryStore,
        usersFromIds,
        ownUserAvatarUrl,
        type BlockContext,
        type MemberRole,
        type MemberTab,
        type CommunitySummary,
        type MultiUserChat,
        type OpenChat,
        type ToastOutcome,
        type UserSummary,
    } from "@client";
    import Field from "@openchat/ui/src/lib/components/Field.svelte";
    import SegmentedTabs from "@openchat/ui/src/lib/components/SegmentedTabs.svelte";
    import type { BadgeData } from "@openchat/ui/src/lib/userBadges";
    import { disableChit } from "@src/stores/settings";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { keepSame } from "@openchat/ui/src/lib/keepSame";
    import { PAGE, pageEnd } from "@openchat/ui/src/lib/pageEnd";
    import { pageSections } from "@openchat/ui/src/lib/pageSections";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import type { NativeMenuItem } from "@openchat/ui/src/native/types";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import { chatWithRoute } from "@src/logic/appEvents/appEvents";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { chatInviteAccess, communityInviteAccess } from "@src/logic/members/invitePeople";
    import { MemberManagement } from "@src/logic/members/memberManagement.svelte";
    import { unsuspend } from "@src/logic/moderation/chatModeration";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import { sendAfterUndo } from "../chats/removeWithUndo";
    import { memberMenuItems, menuItemRole, roleWord } from "./details.adapter";
    import MemberListRow from "./MemberListRow.svelte";
    import { keptTab, MEMBER_TAB_LABELS, MEMBER_TAB_SEARCH, memberTabCounts } from "./members.adapter";
    import { openInvite } from "./openInvite";
    import ProfileSheet, { type ProfilePerson } from "./ProfileSheet.svelte";
    import { blockFromProfile, memberRemovalKey } from "./profileBlock";
    import SuspendSheet from "./SuspendSheet.svelte";
    import { runInPendingToast } from "../moderation/moderationToast";

    type Props = {
        /** The group, channel or community, held by the host while the screen slides out. */
        target: MultiUserChat | CommunitySummary | undefined;
        context: ScreenContext;
    };

    let { target, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    const targetKey = $derived(
        target === undefined
            ? ""
            : target.kind === "community"
              ? `community/${target.id.communityId}`
              : chatIdentifierToString(target.id),
    );
    // the members' operations, one for the target (not one per change to its summary)
    const management = $derived.by(() => {
        void targetKey;
        return untrack(() =>
            target === undefined ? undefined : new MemberManagement(client, target),
        );
    });

    const me = $derived($currentUserIdStore);
    const myRole = $derived<MemberRole>(target?.membership?.role ?? ROLE_NONE);
    // a channel's community (a community's own gates are its own)
    const community = $derived(
        target?.kind === "channel" ? $selectedCommunitySummaryStore : undefined,
    );

    // one being removed, blocked or unblocked is gone from its list while its Undo shows
    const removalKey = (userId: string) => memberRemovalKey(targetKey, userId);
    const shown = (users: UserSummary[]) =>
        users.filter((u) => !context.removals.has(removalKey(u.userId)));

    // ---- the tabs: Members, then Lapsed (with gates) and Blocked, for owners, admins and
    // moderators; it opens on Members, and a tab that goes (the gates taken away, a role lost)
    // goes back to it, for good: it doesn't come back by itself if the tab does (keptTab)

    const lapsedAll = $derived(
        management === undefined ? [] : shown(usersFromIds($allUsersStore, management.lapsed)),
    );
    const blockedAll = $derived(
        management === undefined ? [] : shown(usersFromIds($allUsersStore, management.blocked)),
    );
    const tabs = $derived<MemberTab[]>(
        target === undefined
            ? []
            : memberTabs(myRole, hasAccessGates(target.gateConfig, community?.gateConfig)),
    );
    let chosen = $state<MemberTab>("members");
    const tab = $derived<MemberTab>(keptTab(chosen, tabs));
    // the chosen tab gone: back on Members, with the search cleared, as choosing it would
    $effect.pre(() => {
        if (tab !== chosen) untrack(() => showTab(tab));
    });

    function selectTab(index: number) {
        const next = tabs[index];
        if (next === undefined || next === tab) return;
        showTab(next);
    }

    function showTab(next: MemberTab) {
        chosen = next;
        onInput("");
    }

    // Invite people, on the Members tab, for someone it opens for
    const canOpenInvite = $derived(
        target !== undefined &&
            (target.kind === "community"
                ? communityInviteAccess(client, target, $anonUserStore)
                : chatInviteAccess(client, target, community, $anonUserStore)
            ).kind === "allowed",
    );

    // ---- the search: what's held is filtered at once, and (members) the others are looked for

    let query = $state("");
    const term = $derived(query.trim().toLowerCase());
    let cancelFind: (() => void) | undefined;
    onDestroy(() => cancelFind?.());

    function onInput(value: string) {
        query = value;
        cancelFind?.();
        cancelFind = tab === "members" ? management?.findMembers(value.trim()) : undefined;
    }

    // ---- the members, by role

    type Row = {
        userId: string;
        role: MemberRole;
        name: string;
        username: string;
        photoUrl: string | undefined;
        isMe: boolean;
        badges: BadgeData | null;
    };

    // Named as their messages are: in a community, or a channel of one, by the name they go by there
    const communityMembers = $derived(
        target?.kind === "group_chat" ? undefined : $selectedCommunityMembersStore,
    );
    function named<T extends { userId: string; displayName?: string }>(user: T): T {
        const displayName = communityMembers?.get(user.userId)?.displayName;
        return displayName === undefined ? user : { ...user, displayName };
    }

    // a row that comes out the same isn't rendered again
    const keep = keepSame<Row>();
    const keepBadges = badgeKeeper();
    const rows = $derived.by((): Row[] => {
        if (management === undefined) return [];
        return knownMembers($allUsersStore, management.members.values())
            .filter((m) => !context.removals.has(removalKey(m.userId)))
            .map(named)
            .filter((m) => memberMatchesSearch(term, m))
            .map((m) =>
                keep(m.userId, {
                    userId: m.userId,
                    role: m.role,
                    name: m.displayName ?? m.username,
                    username: m.username,
                    photoUrl: ownUserAvatarUrl(m),
                    isMe: m.userId === me,
                    badges: keepBadges(m.userId, badgeData(m, $disableChit)),
                }),
            );
    });
    const sections = $derived(memberSections(rows, me));

    // the lapsed or the blocked, on their tab
    const listed = $derived(
        tab === "lapsed"
            ? lapsedAll.map(named).filter((u) => memberMatchesSearch(term, u))
            : tab === "blocked"
              ? blockedAll.map(named).filter((u) => memberMatchesSearch(term, u))
              : [],
    );

    // A group can hold a thousand members, so a tab's rows are rendered a page at a time, the next
    // as the end of those comes near (pageEnd); another tab or search starts again from one page.
    // Only the rendering is paged: the search and each section's count are of everyone held.
    let limit = $derived.by(() => {
        void tab;
        void term;
        return PAGE;
    });
    const paged = $derived(
        pageSections(
            sections.map((section) => ({ label: section.id, rows: section.members })),
            limit,
        ),
    );

    const SECTION_LABELS = {
        owners: "native.details.members.owners",
        admins: "native.details.members.admins",
        moderators: "native.details.members.moderators",
        members: "native.details.members.members",
    } as const;

    // ---- a member's ⋯: a row shows one from the roles alone (memberHasMenu), and what it offers,
    // from the permissions, is worked out as it opens, not for every row on every render

    type Target = { userId: string; name: string; role: MemberRole; isMe?: boolean };

    let menuAnchor = $state<HTMLElement | null>(null);
    let menuItems = $state<NativeMenuItem[]>([]);
    // who the open menu is for: kept past its close, which comes just before the pick
    let menuTarget: Target | undefined;
    useOverlay(
        overlays,
        () => menuAnchor !== null,
        () => (menuAnchor = null),
    );

    // you're the only owner among the members held: the backend won't change the last owner's
    // role, so your own row has no ⋯ to step down with
    const lastOwner = $derived(
        myRole === ROLE_OWNER &&
            management !== undefined &&
            ![...management.members.values()].some((m) => m.role === ROLE_OWNER && m.userId !== me),
    );

    function openMenu(row: Row, anchor: HTMLElement) {
        if (management === undefined) return;
        const menu = memberMenu(
            myRole,
            { role: row.role, isMe: row.isMe, lastOwner },
            management.actionsFor(row.role, row.isMe),
        );
        if (menu.kind === "not_allowed") {
            context.toast(t("native.details.members.notAllowed"));
            return;
        }
        if (menu.kind !== "actions") return;
        menuTarget = { userId: row.userId, name: row.name, role: row.role, isMe: row.isMe };
        menuItems = memberMenuItems(menu, t, row.isMe);
        menuAnchor = anchor;
    }

    // a lapsed member's ⋯ (Remove from the group) or a blocked user's (Unblock)
    function openListedMenu(
        on: Exclude<MemberTab, "members">,
        userId: string,
        name: string,
        anchor: HTMLElement,
    ) {
        if (management === undefined || target === undefined) return;
        const menu = listedUserMenu(on, {
            canRemove: management.canRemoveMembers(),
            canUnblock: management.canUnblockUsers(),
        });
        if (menu.kind === "not_allowed") {
            context.toast(
                t(
                    on === "lapsed"
                        ? "native.details.members.lapsedNotAllowed"
                        : "native.details.members.blockedNotAllowed",
                ),
            );
            return;
        }
        menuTarget = { userId, name, role: ROLE_NONE };
        menuItems =
            menu.action === "remove"
                ? [
                      {
                          id: "remove",
                          label: interpolateNewUi(
                              $_,
                              i18nKey("native.details.members.removeFrom", undefined, target.level, true),
                          ),
                          icon: "user-minus",
                          danger: true,
                      },
                  ]
                : [{ id: "unblock", label: t("native.details.members.unblock"), icon: "ban" }];
        menuAnchor = anchor;
    }

    function onPick(id: string) {
        const who = menuTarget;
        const members = management;
        if (who === undefined || members === undefined) return;
        const role = menuItemRole(id);
        if (role !== undefined && who.isMe === true) {
            // stepping down is confirmed first: only someone above can give the role back
            steppingDown = { who, role };
        } else if (role !== undefined) {
            void changeRole(members, who, role);
        } else if (id === "remove") {
            sendAfterUndo(
                context,
                removalKey(who.userId),
                t("native.details.members.removed", { name: who.name }),
                async () => toastStore.showOutcome(await members.removeMember(who.userId)),
            );
        } else if (id === "block") {
            // a refusal says so; it's done, the Undo toast has said so already
            blockLater(who.userId, who.name, async () => {
                const outcome = await members.blockUser(who.userId);
                if (outcome.kind === "failed") toastStore.showOutcome(outcome);
            });
        } else if (id === "unblock") {
            unblockLater(who.userId, who.name, () => members.unblockUser(who.userId));
        }
    }

    // A block takes them out of the group, and unblocking only lifts the ban (the backend can't
    // add them back: they join again themselves), so it isn't sent until its Undo has gone (the
    // shell's PendingRemovals, as a removal), and Undo leaves them as they were. Meanwhile they're
    // gone from the list; once it's in, they're under Blocked.
    function blockLater(userId: string, name: string, commit: () => Promise<void>) {
        sendAfterUndo(
            context,
            removalKey(userId),
            t("native.conversation.toast.blocked", { name }),
            commit,
        );
    }

    // An unblock (the Blocked tab's ⋯ or the profile sheet's), with Undo, as a removal: they're
    // gone from Blocked meanwhile, it's sent once the toast has gone, and Undo sends nothing
    function unblockLater(userId: string, name: string, unblock: () => Promise<ToastOutcome>) {
        sendAfterUndo(
            context,
            removalKey(userId),
            t("native.details.members.unblockedRejoin", { name }),
            async () => {
                const outcome = await unblock();
                if (outcome.kind === "failed") toastStore.showOutcome(outcome);
            },
        );
    }

    async function changeRole(members: MemberManagement, who: Target, role: MemberRole) {
        const outcome = await members.changeRole(
            { userId: who.userId, newRole: role, oldRole: who.role },
            $_,
        );
        if (outcome.kind === "success") {
            context.toast(t(`native.details.members.now.${roleWord(role)}`, { name: who.name }));
        } else {
            toastStore.showOutcome(outcome);
        }
    }

    // ---- a platform moderator's suspend (SuspendSheet, from the profile sheet) and unsuspend (a
    // pending toast: "Un-suspending …", then how it went)

    let suspending = $state<string>();
    useOverlay(
        overlays,
        () => suspending !== undefined,
        () => (suspending = undefined),
    );

    function liftSuspension(person: ProfilePerson) {
        profile = undefined;
        void runInPendingToast(context, unsuspend(client, person.userId, allUsersStore.value), $_);
    }

    // ---- stepping down on your own row, confirmed in a small alert

    let steppingDown = $state<{ who: Target; role: MemberRole }>();
    useOverlay(
        overlays,
        () => steppingDown !== undefined,
        () => (steppingDown = undefined),
    );

    function stepDown() {
        const step = steppingDown;
        steppingDown = undefined;
        if (step !== undefined && management !== undefined) {
            void changeRole(management, step.who, step.role);
        }
    }

    // ---- someone's profile sheet

    let profile = $state<ProfilePerson>();
    useOverlay(
        overlays,
        () => profile !== undefined,
        () => (profile = undefined),
    );

    function message(userId: string) {
        profile = undefined;
        navigate(
            chatWithRoute({ kind: "direct_chat", userId }, $chatSummariesListStore, $chatListScopeStore),
        );
    }

    // the sheet's Block and Unblock, where it was opened (the group, or a channel's community), as
    // the ⋯'s
    function blockFromSheet(person: ProfilePerson, blocking: boolean, where: BlockContext) {
        profile = undefined;
        blockFromProfile(
            client,
            context,
            removalKey(person.userId),
            person.userId,
            blocking,
            where,
            t(
                blocking
                    ? "native.conversation.toast.blocked"
                    : "native.details.members.unblockedRejoin",
                { name: person.name },
            ),
        );
    }
</script>

<div class="members">
    <NativePageHeader title={$_("members")} onBack={context.back} />

    {#if tabs.length > 0}
        <div class="tabs">
            <SegmentedTabs
                size="sm"
                labels={tabs.map((id) => $_(MEMBER_TAB_LABELS[id]))}
                counts={memberTabCounts(tabs, lapsedAll.length)}
                selectedIndex={tabs.indexOf(tab)}
                dotIndexes={[]}
                onSelect={selectTab} />
        </div>
    {/if}

    <div class="field">
        <Field
            placeholder={$_(MEMBER_TAB_SEARCH[tab])}
            value={query}
            onInput={(e) => onInput(e.currentTarget.value)}
            onClear={() => onInput("")}
            showShortcut={false} />
    </div>

    <div class="list">
        {#if tab === "lapsed" || tab === "blocked"}
            {@const on = tab}
            <p class="note">
                {interpolateNewUi(
                    $_,
                    i18nKey(`native.details.members.${on}Note`, undefined, target?.level, true),
                )}
            </p>
            {#each listed.slice(0, limit) as user (user.userId)}
                {@const name = user.displayName ?? user.username}
                {@const isMe = user.userId === me}
                <MemberListRow
                    {name}
                    username={user.username}
                    photoUrl={ownUserAvatarUrl(user)}
                    color={senderColor(user.userId)}
                    {isMe}
                    badges={keepBadges(user.userId, badgeData(user, $disableChit))}
                    onOpen={() => (profile = { userId: user.userId, name, isMe })}
                    onMore={isMe
                        ? undefined
                        : (anchor) => openListedMenu(on, user.userId, name, anchor)}
                    moreLabel={t("native.chats.rowOptions", { name })} />
            {:else}
                <span class="none">
                    {$_(
                        term !== ""
                            ? "native.details.members.noOneMatches"
                            : `native.details.members.${on}Empty`,
                    )}
                </span>
            {/each}
        {:else}
            {#if community !== undefined}
                {@const { id, name } = community}
                <button
                    type="button"
                    class="community"
                    onclick={() => context.push({ kind: "community_members", communityId: id })}>
                    <span class="community-text">
                        <span class="community-title">
                            {t("ui.groupPanel.lookingFor", { community: name })}
                        </span>
                        <span class="community-body">{$_("ui.groupPanel.channelOnlyList")}</span>
                    </span>
                    <span class="chevron" aria-hidden="true"></span>
                </button>
            {/if}

            {#if canOpenInvite && target !== undefined}
                {@const invitingTo = target}
                <button
                    type="button"
                    class="invite"
                    onclick={() =>
                        invitingTo.kind === "community"
                            ? context.push({
                                  kind: "community_settings",
                                  communityId: invitingTo.id,
                                  page: "invite",
                              })
                            : openInvite(client, invitingTo, community, $anonUserStore, context, $_)}>
                    <span class="invite-icon" aria-hidden="true"></span>
                    <span class="invite-label">{$_("native.invite.title")}</span>
                </button>
            {/if}

            {#each paged as section (section.label)}
                <span class="label">
                    {t(SECTION_LABELS[section.label], { count: section.total })}
                </span>
                {#each section.rows as row (row.userId)}
                    <MemberListRow
                        name={row.name}
                        username={row.username}
                        photoUrl={row.photoUrl}
                        color={senderColor(row.userId)}
                        isMe={row.isMe}
                        badges={row.badges}
                        onOpen={() =>
                            (profile = { userId: row.userId, name: row.name, isMe: row.isMe })}
                        onMore={management === undefined ||
                        !memberHasMenu(myRole, { role: row.role, isMe: row.isMe, lastOwner })
                            ? undefined
                            : (anchor) => openMenu(row, anchor)}
                        moreLabel={t("native.chats.rowOptions", { name: row.name })} />
                {/each}
            {/each}

            {#if term !== "" && sections.length === 0}
                <span class="none">{$_("native.details.members.noMatch")}</span>
            {/if}
        {/if}
        {#if (tab === "members" ? rows.length : listed.length) > limit}
            <div {@attach pageEnd(limit, (next) => (limit = next))}></div>
        {/if}
    </div>
</div>

<AnchoredMenu
    anchor={menuAnchor}
    items={menuItems}
    label={$_("native.details.members.options")}
    onSelect={onPick}
    onClose={() => (menuAnchor = null)} />

<ProfileSheet
    person={profile}
    onMessage={message}
    onBlock={blockFromSheet}
    onSuspend={(person) => {
        profile = undefined;
        suspending = person.userId;
    }}
    onUnsuspend={liftSuspension}
    onClose={() => (profile = undefined)} />

<SuspendSheet userId={suspending} {context} onClose={() => (suspending = undefined)} />

<NativeAlert
    open={steppingDown !== undefined}
    title={$_("native.details.members.stepDown.title")}
    message={$_("native.details.members.stepDown.message")}
    confirmLabel={$_("native.details.members.stepDown.confirm")}
    cancelLabel={$_("cancel")}
    danger
    onConfirm={stepDown}
    onClose={() => (steppingDown = undefined)} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .members {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    // the compact tab bar (40px) under the header, the search under it
    .tabs {
        flex: none;
        padding: var(--space-6) var(--space-16) var(--space-4);
    }

    .field {
        flex: none;
        padding: var(--space-6) var(--space-16) var(--space-10);
    }

    // what the lapsed or the blocked are, over their rows
    .note {
        margin: 0;
        padding: var(--space-8) var(--space-12) var(--space-4);
        font: var(--weight-regular) text-size(13.5px) / 1.45 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    // a channel's way to its community's members: the accent's tinted card, as the web's panel
    .community {
        flex: none;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        margin: 0 var(--space-8);
        padding: var(--space-12) var(--space-14);
        border: 0;
        border-radius: 14px;
        background: color-mix(in oklch, var(--accent) 8%, transparent);
        box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 24%, transparent);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active {
            background: color-mix(in oklch, var(--accent) 13%, transparent);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .community-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        overflow-wrap: anywhere;
    }

    .community-title {
        font: var(--weight-semibold) text-size(15px) / 1.3 var(--font-sans);
        color: var(--ink);
        text-wrap: pretty;
    }

    .community-body {
        font: var(--weight-regular) text-size(13.5px) / 1.35 var(--font-sans);
        color: var(--ink-3);
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--accent-bright));
        flex: none;

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    // Invite people: a picker row with the accent's invite glyph in place of a face
    .invite {
        flex: none;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 60px;
        padding: var(--space-8) var(--space-10);
        border: 0;
        border-radius: 14px;
        background: none;
        color: var(--accent-bright);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active {
            background: var(--overlay-1);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .invite-icon {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: var(--radius-circle);
        background: var(--accent-soft);
        position: relative;

        &::after {
            content: "";
            position: absolute;
            inset: 0;
            margin: auto;
            width: 20px;
            height: 20px;
            mask: var(--icon-invite) center/contain no-repeat;
            background: var(--accent-bright);
        }
    }

    .invite-label {
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
    }

    // picker rows, 6px apart (notes §1 Spacing), clear of the home indicator at the end
    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        padding: 0 var(--space-8) var(--scroll-end);
    }

    // a section label: 16px above, 8px when it's the first under the search (notes §1 Spacing)
    .label {
        padding: var(--space-16) var(--space-12) 0;
        font: var(--weight-semibold) text-size(11.5px) / 1 var(--font-mono);
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: var(--ink-4);

        &:first-child {
            padding-top: var(--space-8);
        }
    }

    .none {
        padding: var(--space-24) var(--space-12);
        text-align: center;
        font: var(--weight-medium) text-size(14px) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }
</style>
