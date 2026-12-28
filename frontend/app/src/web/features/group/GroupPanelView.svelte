<!-- GroupPanel for a group, channel or community: its details, members (with what the viewer may
     do to each), pinned messages, rules, access gates and user groups. In the right column
     (GroupPanelScreen) members views (?everyone, ?usergroup=) and the pinned list open as
     GroupPanel's own views; `embedded`, it is one of Manage's pages (Members, User groups). Leave and delete
     open the confirm dialogs, settings and invite open Manage on that page, and user groups
     UserGroupDialog; bots … are off until 4b's later parts (TODO(4b)). -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        blockedUsersStore,
        bridgedUsersStore,
        favouritesStore,
        chatIdentifierToString,
        chatListScopeStore,
        compareMembers,
        cryptoLookup,
        currentUserIdStore,
        groupDescription,
        knownMembers,
        nervousSystemLookup,
        OpenChat,
        ROLE_ADMIN,
        ROLE_MEMBER,
        ROLE_OWNER,
        routeForMessage,
        selectedChatRulesStore,
        selectedChatSummaryStore,
        selectedCommunityMembersStore,
        selectedCommunityRulesStore,
        selectedCommunitySummaryStore,
        selectedCommunityUserGroupsStore,
        selectedChatWebhooksStore,
        selectedChatBotsStore,
        selectedCommunityBotsStore,
        selectedServerChatStore,
        selectedServerCommunityStore,
        offlineStore,
        botState,
        hydrateBots,
        type BotInstallationLocation,
        type MemberRole,
        type ExternalBotLike,
        usersFromIds,
        userGroupSummariesStore,
        type MultiUserChat,
        type ToastPanel,
    } from "@client";
    import { membersLoading, pinnedLoading } from "./membersLoading";
    import FormattedText from "./FormattedText.svelte";
    import GroupPanelLoading from "./GroupPanelLoading.svelte";
    import type { GroupPanelScope } from "../app/regionSkeleton";
    import Skeleton from "@openchat/ui/src/lib/components/Skeleton.svelte";
    import { SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";
    import GroupPanel, {
        type MemberRole as PanelRole,
    } from "@openchat/ui/src/features/components/GroupPanel.svelte";
    import {
        MemberManagement,
        type MemberActionOutcome,
    } from "@src/logic/members/memberManagement.svelte";
    import { PinnedMessages } from "@src/logic/pinned/pinnedMessages.svelte";
    import { UnexpiredPins } from "@src/logic/pinned/unexpiredPins.svelte";
    import { typedMentions } from "@src/logic/conversation/typedMentions";
    import { textAsMarkdown } from "@src/logic/conversation/messageHandlers";
    import Markdown from "@src/core/Markdown.svelte";
    import { messageAuthorId, messageAuthorName } from "@src/logic/chats/latestMessagePreview";
    import { muteChat, OFFERED_MUTE_SPANS } from "@src/logic/chats/muteChat";
    import { switchMuteAll } from "@src/logic/communities/muteAll";
    import { signInFirst, signInFirstOrCancel } from "@src/logic/auth/guestPass";
    import {
        canLeave as canLeaveCollection,
        chatDetailsPermissions,
        chatRulesText,
        communityDetailsPermissions,
        showsAddMembers,
    } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { isEmbeddedChannel } from "@src/utils/externalContent";
    import { profileClickedEvent } from "@src/web-components/profileLink";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { OnlineUsers } from "@src/logic/chats/onlineUsers.svelte";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { disableChit } from "@src/stores/settings";
    import { membersWithPresenceShown } from "@src/logic/groupOrCommunity/memberPresence";
    import { now } from "@src/stores/time";
    import { _ } from "svelte-i18n";
    import type { ManageSection } from "@src/logic/groupOrCommunity/manage.svelte";
    import {
        communityPermissionsValue,
        defaultPermissionsValue,
        permissionsValue,
    } from "./settings.adapter";
    import type { DialogStack } from "../../shell/dialogStack.svelte";
    import type { LocalDialog } from "../app/dialogs";
    import type { MenuItem } from "@openchat/ui/src/lib/types";
    import { gateAssets, gatesState } from "../access/gates.adapter";
    import { botRow } from "@src/logic/bots/botRow";
    import { swatchFor } from "@src/logic/swatch";
    import {
        appRole,
        collectionAvatarUrl,
        memberPerson,
        panelHeader,
        pinRow,
        userGroupRow,
        webhookRow,
        userPerson,
    } from "./group.adapter";
    import { leaveOrDeleteFor } from "./manage.adapter";
    import { groupAvatarLookups } from "@src/logic/chats/chatRow";
    import { activeVideoCall } from "@src/stores/video";
    import { chatCall, startChatCall } from "../call/chatCall";

    // what GroupPanel's user group actions send with onDialog("usergroup")
    type UserGroupDialogRequest = { dialogMode: "create" | "edit" | "delete"; key: string | null };

    interface Props {
        /** The community rather than the selected chat (a channel's community tab). */
        communityScope: boolean;
        /** A view to open ("members", "usergroups", "pinned"); re-send it (with "#n") to re-open. */
        viewRequest: string | null;
        dialogs: DialogStack<LocalDialog>;
        /** One of Manage's pages: GroupPanel's views without its main page. */
        embedded?: boolean;
        /** The right column's compact panel: its views open Manage, except pinned messages. */
        quick?: boolean;
        /** Embedded: GroupPanel's bots view shows only the bots or only the webhooks. */
        botsPart?: "" | "bots" | "webhooks";
        /** The quick panel's ⋯ menu, in place of GroupPanel's own. */
        menuOverride?: MenuItem[];
        /** Shows a back arrow, for a panel opened over another. */
        back?: boolean;
        /** Opens Manage on a page; inside Manage, moves to that page instead. */
        onManage?: (section: ManageSection, inviteTab?: "people" | "share") => void;
        /** A channel's link to its community's panel. */
        onOpenCommunity?: (view?: "members") => void;
        onViewChange?: (view: string) => void;
        onClose: () => void;
        /** The quick panel this is (a group's or a channel's), for its loading state while its chat isn't known. */
        loadingScope?: GroupPanelScope;
    }

    let {
        communityScope,
        viewRequest,
        dialogs,
        embedded = false,
        quick = false,
        botsPart = "",
        menuOverride,
        back = false,
        onManage,
        onOpenCommunity,
        onViewChange,
        onClose,
        loadingScope,
    }: Props = $props();

    const client = getContext<OpenChat>("client");

    // in the right column, not in Manage, its toasts dock at the column's foot (shell/Toasts)
    const toastPanel = $derived<ToastPanel | undefined>(embedded ? undefined : "right");

    const chat = $derived<MultiUserChat | undefined>(
        $selectedChatSummaryStore?.kind === "group_chat" ||
            $selectedChatSummaryStore?.kind === "channel"
            ? $selectedChatSummaryStore
            : undefined,
    );
    const community = $derived($selectedCommunitySummaryStore);
    const collection = $derived(communityScope ? community : chat);
    const me = $derived($currentUserIdStore);

    const members = $derived(
        collection === undefined ? undefined : new MemberManagement(client, collection),
    );

    // the members come with the chat's or community's details, which load after it's selected
    const loadingMembers = $derived(
        collection !== undefined &&
            membersLoading(
                collection.kind === "community"
                    ? { kind: "community", id: collection.id }
                    : { kind: "chat", id: collection.id },
                $selectedServerChatStore?.chatId,
                $selectedServerCommunityStore?.communityId,
                $offlineStore,
            ),
    );

    const held = $derived(
        members === undefined
            ? []
            : knownMembers($allUsersStore, members.members.values()).sort(compareMembers),
    );
    // GroupPanel's page, as it reports it (onViewChange): none yet is its main page
    let view = $state<string>();
    // who's online among the members held, looked up on the app's clock as the chat list's DMs
    // are (OnlineUsers): only the look-up follows the clock, and the rows take a new set only when
    // someone comes online or goes offline, so they aren't built again on every tick
    const onlineUsers = new OnlineUsers((userId, at) => client.getUserStatus(userId, at));
    onDestroy(() => onlineUsers.dispose());
    // only the members the page shows presence for (membersWithPresenceShown): none on the
    // overview or most pages; a string, so the look-up runs again only when they change, not on
    // every user update
    const memberIds = $derived(
        membersWithPresenceShown(
            { view, quick },
            held.map((m) => m.userId),
        ).join(" "),
    );
    $effect(() => {
        const userIds = memberIds === "" ? [] : memberIds.split(" ");
        const at = $now;
        // only the members and the clock: nothing the look-up reads along the way
        untrack(() => void onlineUsers.refresh(userIds, at));
    });
    // each member's badges after their name, the same object while they're the same
    const keepBadges = badgeKeeper();
    const people = $derived.by(() => {
        if (members === undefined) return [];
        // what the viewer may do to a member follows from the member's role alone (and whether
        // it's the viewer), so it's worked out once for each role, not for each of a thousand
        const actions = new Map<string, ReturnType<typeof members.actionsFor>>();
        const actionsFor = (role: MemberRole, isMe: boolean) => {
            const key = `${role}:${isMe}`;
            let found = actions.get(key);
            if (found === undefined) actions.set(key, (found = members.actionsFor(role, isMe)));
            return found;
        };
        return held.map((m) => ({
            ...memberPerson(m, me, actionsFor(m.role, m.userId === me)),
            online: onlineUsers.online.has(m.userId),
            userBadges: keepBadges(m.userId, badgeData(m, $disableChit)),
        }));
    });
    const lapsed = $derived(
        members === undefined
            ? []
            : usersFromIds($allUsersStore, members.lapsed).map((u) => userPerson(u, "LAPSED")),
    );
    const blocked = $derived(
        members === undefined
            ? []
            : usersFromIds($allUsersStore, members.blocked).map((u) => userPerson(u, "BLOCKED")),
    );
    const owner = $derived(held.find((m) => m.role === ROLE_OWNER));
    // a large chat holds only its first page of members, so its owners and admins can't be counted:
    // the summary gives its member total alone (#10822)
    const roleCounts = $derived.by(() => {
        const all = held;
        if (collection === undefined || client.membersIncomplete(collection.id)) return null;
        return {
            owners: all.filter((m) => m.role === ROLE_OWNER).length,
            admins: all.filter((m) => m.role === ROLE_ADMIN).length,
        };
    });

    const header = $derived(
        collection === undefined
            ? undefined
            : panelHeader(
                  collection,
                  collection.kind === "community"
                      ? collection.description
                      : groupDescription(collection, me),
                  // its own picture only: its swatch stands in otherwise, as in the chat list
                  collectionAvatarUrl(collection, groupAvatarLookups(client, community)),
              ),
    );

    // rules show to someone who can send, combined with the community's
    const rules = $derived.by(() => {
        if (collection === undefined) return undefined;
        if (collection.kind === "community") {
            return $selectedCommunityRulesStore === undefined
                ? undefined
                : {
                      enabled: $selectedCommunityRulesStore.enabled,
                      text: $selectedCommunityRulesStore.text,
                  };
        }
        const text = chatRulesText(
            client,
            collection,
            $selectedChatRulesStore,
            $selectedCommunityRulesStore,
        );
        return text === "" ? undefined : { enabled: true, text };
    });

    const gateLookups = $derived({ tokens: $cryptoLookup, nervousSystems: $nervousSystemLookup });
    const gates = $derived(
        collection === undefined ? null : gatesState(collection.gateConfig, gateLookups),
    );
    const assets = $derived(gateAssets(gateLookups));

    // the user groups load their members as they arrive or change
    $effect(() => {
        void $selectedCommunityUserGroupsStore;
        const id = community?.id;
        if (communityScope && id !== undefined) {
            untrack(() => client.loadUserGroupMembers(id));
        }
    });
    const userGroups = $derived(
        communityScope
            ? [...$selectedCommunityUserGroupsStore.values()].map((g) =>
                  userGroupRow(g, $allUsersStore),
              )
            : [],
    );

    // pinned messages load (and are marked read) when the pinned view opens, as the old panel did
    const pinned = new PinnedMessages(
        client,
        () => (chat as MultiUserChat).id,
        () => chat?.dateLastPinned,
    );
    $effect(() => {
        if (
            (view === "pinned" || viewRequest === "pinned") &&
            chat !== undefined &&
            !communityScope
        ) {
            void pinned.sync();
        }
    });
    const unexpiredPins = new UnexpiredPins(pinned);
    const pinnedEvents = $derived(unexpiredPins.days.flat());
    // a text pin's markdown, as the conversation renders it (mentions, links), by message id; none
    // for a lone emoji or another kind, which show the panel's plain text
    const pinMarkdown = $derived(
        new Map(
            pinnedEvents.flatMap((ev) => {
                const content = ev.event.content;
                return content.kind === "text_content" && textAsMarkdown(content.text)
                    ? [
                          [
                              String(ev.event.messageId),
                              { text: content.text, inline: !ev.event.blockLevelMarkdown },
                          ] as const,
                      ]
                    : [];
            }),
        ),
    );
    const pins = $derived.by(() => {
        // a pin's mentions as the @names typed, every community's groups as the conversation's
        // own rows (conversationContext)
        const typed = typedMentions({
            users: $allUsersStore,
            userGroups: $userGroupSummariesStore,
        });
        // a relayed message as the conversation shows it: whoever linked the account it came from,
        // else the account and its platform ("Nelly (Telegram)")
        const authors = {
            formatter: $_,
            me: $currentUserIdStore,
            displayName: (userId: string) =>
                client.getDisplayName(userId, $selectedCommunityMembersStore),
            bridgedUsers: $bridgedUsersStore,
            users: $allUsersStore,
        };
        return pinnedEvents.map((ev) => {
            const sent = new Date(Number(ev.timestamp));
            const senderId = messageAuthorId(ev.event, authors);
            return pinRow({
                messageId: ev.event.messageId,
                senderId,
                sender: $allUsersStore.get(senderId),
                author: messageAuthorName(ev.event, authors),
                text: typed(client.getContentAsText($_, ev.event.content)),
                rich: pinMarkdown.has(String(ev.event.messageId)),
                date: client.formatMessageDate(ev.timestamp, $_("today"), $_("yesterday")),
                time: client.toShortTimeString(sent),
            });
        });
    });

    async function act(outcome: Promise<MemberActionOutcome> | undefined): Promise<void> {
        if (outcome === undefined) throw new Error("no members");
        const result = await outcome;
        toastStore.showOutcome(result, toastPanel);
        // GroupPanel rolls the row back when the promise rejects
        if (result.kind === "failed") throw new Error("member action failed");
    }

    function changeRole(person: { userId?: string }, role: PanelRole) {
        const userId = person.userId;
        if (userId === undefined || members === undefined) return;
        const oldRole = members.members.get(userId)?.role ?? ROLE_MEMBER;
        return act(members.changeRole({ userId, newRole: appRole(role), oldRole }, $_));
    }

    const onPerson =
        (run: (m: MemberManagement, userId: string) => Promise<MemberActionOutcome>) =>
        (person: { userId?: string }) =>
            person.userId === undefined || members === undefined
                ? undefined
                : act(run(members, person.userId));

    let cancelSearch: (() => void) | undefined;
    function searchMembers(query: string) {
        cancelSearch?.();
        cancelSearch = members?.findMembers(query.trim());
    }

    function openPinned(messageId: string) {
        const ev = pinnedEvents.find((e) => String(e.event.messageId) === messageId);
        if (ev === undefined || chat === undefined) return;
        navigate(
            routeForMessage($chatListScopeStore.kind, { chatId: chat.id }, ev.event.messageIndex),
        );
    }

    async function unpin(messageId: string) {
        const ev = pinnedEvents.find((e) => String(e.event.messageId) === messageId);
        if (ev === undefined || chat === undefined) return;
        if (!(await client.unpinMessage(chat.id, ev.event.messageIndex))) {
            throw new Error("unpin failed");
        }
    }

    // A chat mutes without a duration, so the panel offers only "until I turn it back on"
    // (OFFERED_MUTE_SPANS). A community mutes all its channels, or unmutes them all
    // (logic/communities/muteAll); their @everyone it mutes, which can't be undone from here
    // a guest is asked to sign in instead (logic/auth/guestPass), for the favourite too: the panel
    // rolls the mute back, saying nothing (a change given up: CANCELLED)

    async function mute(key: string | null) {
        if (collection === undefined) return;
        signInFirstOrCancel(client);
        if (collection.kind === "community") {
            return switchMuteAll(client, collection.id, key !== null);
        }
        const failed = await muteChat(client, collection.id, key !== null, undefined, $_);
        if (failed !== undefined) toastStore.showFailureToast(failed, undefined, toastPanel);
    }

    async function muteEveryone(on: boolean) {
        if (collection === undefined) return;
        signInFirstOrCancel(client);
        if (collection.kind === "community") {
            if (!on || !(await client.muteAllChannels(collection.id, true))) {
                throw new Error("can't unmute @everyone in every channel");
            }
            return;
        }
        const failed = await muteChat(client, collection.id, undefined, on, $_);
        if (failed !== undefined) toastStore.showFailureToast(failed, undefined, toastPanel);
    }

    const permissions = $derived(
        collection === undefined
            ? undefined
            : collection.kind === "community"
              ? communityDetailsPermissions(client, collection, $anonUserStore)
              : chatDetailsPermissions(client, collection, community, $anonUserStore),
    );

    // Leave only when it can work (#10822). Settings and invite open Manage: the editor or, for
    // someone who can't edit, the About page.
    const canLeave = $derived(collection !== undefined && canLeaveCollection(client, collection));

    // the Video call tile: the call the conversation header's buttons offer
    const call = $derived(
        chat === undefined || communityScope
            ? ({ show: false } as const)
            : chatCall(client, chat, $activeVideoCall, $blockedUsersStore),
    );
    // TODO(4b): bots, webhooks, convert, import and new channels (parts 4-5)
    // ── bots: a group's, or a channel's community's ──

    const botLocation = $derived.by((): BotInstallationLocation | undefined => {
        if (collection === undefined) return undefined;
        if (collection.kind === "group_chat") return collection.id;
        return community?.id;
    });
    const installedBots = $derived(
        hydrateBots(
            collection?.kind === "group_chat"
                ? $selectedChatBotsStore
                : $selectedCommunityBotsStore,
            botState.externalBots,
        ),
    );
    // the bots to add, for someone who may manage them: loaded once Manage's Bots page opens
    let recommended = $state<ExternalBotLike[]>([]);
    onMount(async () => {
        if (botsPart !== "bots" || botLocation === undefined || !permissions?.canManageBots) return;
        const found = await client.exploreBots(undefined, 0, 20, botLocation, true);
        if (found.kind === "success") recommended = found.matches;
    });
    function knownBot(id: string): ExternalBotLike | undefined {
        return installedBots.find((b) => b.id === id) ?? recommended.find((b) => b.id === id);
    }

    // someone's profile card, as a name clicked in a message opens it (DialogHost)
    function openProfile(userId: string) {
        document.body.dispatchEvent(profileClickedEvent(userId));
    }

    function onDialog(kind: string, payload?: unknown, tab?: string) {
        if (collection === undefined) return;
        if (kind === "user") {
            // a member's row (#11223)
            const { userId } = (payload ?? {}) as { userId?: string };
            if (userId !== undefined) openProfile(userId);
            return;
        }
        if (kind === "bot") {
            const { id } = (payload ?? {}) as { id?: string };
            const bot = id === undefined ? undefined : knownBot(id);
            if (bot !== undefined && botLocation !== undefined) {
                dialogs.open({ kind: "bot", location: botLocation, bot });
            }
            return;
        }
        if (kind === "webhook") {
            if (collection.kind !== "community" && permissions?.canManageWebhooks) {
                const { id } = (payload ?? {}) as { id?: string };
                dialogs.open({ kind: "webhook", chatId: collection.id, webhookId: id });
            }
            return;
        }
        if (kind === "usergroup") {
            if (collection.kind === "community" && permissions?.canManageUserGroups) {
                const { dialogMode, key } = payload as UserGroupDialogRequest;
                dialogs.open({
                    kind: "user_group",
                    communityId: collection.id,
                    mode: dialogMode,
                    userGroupId: key === null ? undefined : Number(key),
                });
            }
            return;
        }
        if (kind === "invite") {
            if (permissions?.canOpenInvite) {
                manage("invite", tab === "share" ? "share" : "people");
            }
            return;
        }
        if (kind === "settings") {
            manage(panelViewSection(tab ?? "main"));
            return;
        }
        const allowed = kind === "delete" ? permissions?.canDelete : kind === "leave" && canLeave;
        if (allowed) {
            dialogs.open({
                kind: "leave_or_delete",
                action: leaveOrDeleteFor(collection, kind as "leave" | "delete"),
                name: collection.name,
            });
        }
    }

    function toggleFavourite() {
        if (collection === undefined || collection.kind === "community") return;
        if (signInFirst(client)) return;
        if ($favouritesStore.has(collection.id)) {
            client.removeFromFavourites(collection.id);
        } else {
            client.addToFavourites(collection.id);
        }
    }

    // GroupPanel's views (the quick panel's, or the one settings were opened from) as Manage's pages
    function panelViewSection(view: string): ManageSection {
        switch (view) {
            case "members":
            case "rules":
            case "gates":
            case "permissions":
                return view;
            case "usergroups":
            case "usergroup":
                return "usergroups";
            default:
                return "main";
        }
    }

    function manage(section: ManageSection, inviteTab?: "people" | "share") {
        if (collection === undefined) return;
        if (onManage) {
            onManage(section, inviteTab);
        } else {
            dialogs.open({ kind: "manage", target: collection.id, section, inviteTab });
        }
    }
</script>

<!-- a pinned message's text as the conversation renders it; its links are off, as they are
     wherever a message is shown outside its chat: Go to message takes you to them -->
{#snippet pinnedBody(pin: { messageId: string })}
    {@const markdown = pinMarkdown.get(pin.messageId)}
    {#if markdown !== undefined}
        <Markdown text={markdown.text} inline={markdown.inline} suppressLinks />
    {/if}
{/snippet}

{#snippet aboutContent()}
    <FormattedText text={header?.about ?? ""} />
{/snippet}

{#if collection !== undefined && header !== undefined && members !== undefined}
    <GroupPanel
        scope={collection.kind === "community"
            ? "community"
            : collection.kind === "channel"
              ? "channel"
              : "group"}
        {...header}
        {aboutContent}
        color={swatchFor(
            collection.kind === "community"
                ? collection.id.communityId
                : chatIdentifierToString(collection.id),
        )}
        ownerHandle={owner?.username ?? ""}
        communityName={collection.kind === "channel" ? community?.name : undefined}
        onOpenCommunity={collection.kind === "channel" ? onOpenCommunity : undefined}
        members={people}
        membersLoading={loadingMembers}
        {lapsed}
        {blocked}
        canModerate={members.canRemoveMembers() || members.canUnblockUsers()}
        canChangeRoles={people.some((p) => p.actions.roles.length > 0)}
        canManageUserGroups={permissions?.canManageUserGroups ?? false}
        canEdit={permissions?.canEdit ?? false}
        canDelete={permissions?.canDelete ?? false}
        {canLeave}
        canCall={call.show}
        tileHandlers={{ video: () => chat && startChatCall(call, chat.id) }}
        permissions={collection.kind === "community"
            ? communityPermissionsValue(collection.permissions)
            : permissionsValue(collection.permissions)}
        permissionDefaults={defaultPermissionsValue(collection.level)}
        addMembers={collection.kind !== "community" && showsAddMembers(collection, community)}
        isFavourite={collection.kind !== "community" && $favouritesStore.has(collection.id)}
        coverUrl={collection.kind === "community" ? collection.banner.blobUrl : undefined}
        onToggleFavourite={collection.kind === "community" ? undefined : toggleFavourite}
        {onDialog}
        canInvite={permissions?.canOpenInvite ?? false}
        canPin={collection.kind !== "community" && client.canPinMessages(collection.id)}
        userGroups={collection.kind === "community" ? userGroups : undefined}
        gateState={gates}
        gateTokens={assets.gateBalanceTokens}
        gateSystems={assets.gateSystems}
        {rules}
        pinned={pins}
        {pinnedBody}
        pinnedLoading={pinnedLoading(pinned.messages.kind, $offlineStore)}
        mutedUntil={collection.kind === "community"
            ? undefined
            : collection.membership.notificationsMuted
              ? "always"
              : null}
        muteEveryone={collection.kind === "community"
            ? undefined
            : collection.membership.atEveryoneMuted}
        muteSpans={OFFERED_MUTE_SPANS}
        onMuteChange={mute}
        onMuteEveryoneChange={muteEveryone}
        memberTotal={roleCounts === null ? collection.memberCount : undefined}
        ownerCount={roleCounts === null ? null : roleCounts.owners}
        adminCount={roleCounts === null ? null : roleCounts.admins}
        {viewRequest}
        storageKey=""
        onViewChange={(v) => {
            view = v;
            onViewChange?.(v);
        }}
        onRoleChange={changeRole}
        onRemoveMember={onPerson((m, id) => m.removeMember(id))}
        onBlockMember={onPerson((m, id) => m.blockUser(id))}
        onUnblock={onPerson((m, id) => m.unblockUser(id))}
        onSearchMembers={searchMembers}
        onOpenOwner={owner === undefined ? undefined : () => openProfile(owner.userId)}
        onOpenPinned={openPinned}
        onUnpin={unpin}
        {embedded}
        {quick}
        {botsPart}
        bots={installedBots.map(botRow)}
        recommendedBots={recommended.map(botRow)}
        webhooks={collection.kind === "community"
            ? []
            : [...$selectedChatWebhooksStore.values()].map(webhookRow)}
        canManageBots={!isEmbeddedChannel(collection) &&
            (botsPart === "webhooks"
                ? (permissions?.canManageWebhooks ?? false)
                : (permissions?.canManageBots ?? false))}
        manageIcon={permissions?.canEdit ? "manage" : "info"}
        {menuOverride}
        onManage={(v) => manage(panelViewSection(v))}
        {back}
        {onClose}
    />
{:else if quick && loadingScope !== undefined}
    <!-- the chat isn't known yet (a link opening it while it loads): the quick panel loading, its
         chrome real (#10779) -->
    <GroupPanelLoading scope={loadingScope} {back} {onClose} />
{:else}
    <!-- the chat or community isn't known yet (a link opening it while it loads): its members to
         come (#10705), where the panel was blank -->
    <div class="loading">
        <Skeleton variant="member" count={8} delay={SKELETON_DELAY_MS} />
    </div>
{/if}

<style lang="scss">
    .loading {
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        padding: var(--space-16) var(--space-10);
        background: var(--surface-1);
    }
</style>
