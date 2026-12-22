<!-- A group's or channel's details (native plan 10, Design Notes §3.6): the cover (a channel's is its
     community's banner) with back, favourite and Edit (N7's Edit group, for those who may edit it; its
     link is shared from Invite people); the avatar, the name and "Private · 48 members"; the tiles Mute
     / Search / Invite; About (the description, when it was created, whether new members see the
     history); Members (MembersRow: "Members" over "N members", a few faces) to the Members screen; This chat (the
     disappearing messages, the library's TimedToggle for those its settings let change them
     (DisappearingRow), read only for the rest, then muting @everyone); the rules, read only; its Access gates, read
     only, for those Manage isn't for (as a community's Info card: RequirementsCard); Manage for those whose role
     meets "Update group" (Access gates, Rules, Permissions, Bots and webhooks, Stats: N7's group_settings; Convert
     to community and Import into community for a group's owner: MoveGroup), and for the rest Permissions alone,
     read only; Leave and Delete, each with Undo, Delete once the name is typed (DeleteByNameSheet). What
     the viewer may do is the web panel's (logic/groupOrCommunity/detailsPermissions). -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        chatIdentifierToString,
        chatListScopeStore,
        communitiesStore,
        compareMembers,
        currentUserIdStore,
        enhancedCryptoLookup,
        nervousSystemLookup,
        favouritesStore,
        groupDescription,
        isDiamondStore,
        knownMembers,
        ownGroupAvatarUrl,
        ROLE_NONE,
        querystringStore,
        selectedChatMembersStore,
        selectedChatRulesStore,
        selectedCommunityRulesStore,
        selectedCommunitySummaryStore,
        ownUserAvatarUrl,
        type GroupCreation,
        type MultiUserChat,
        type OpenChat,
    } from "@client";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { chatMenuActions } from "@src/logic/chats/chatMenu";
    import { groupAvatarLookups } from "@src/logic/chats/chatRow";
    import { muteChat } from "@src/logic/chats/muteChat";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { importTargets } from "@src/logic/communities/importTargets";
    import {
        canChangeDisappearing,
        chatDetailsPermissions,
        chatManageAccess,
        chatRulesText,
    } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { visibilityLabel } from "@src/logic/groupOrCommunity/visibility";
    import { toastStore } from "@src/stores/toast";
    import { interpolateNewUi } from "@i18n/i18n";
    import { navigate } from "@src/utils/navigation";
    import { isEmbeddedChannel } from "@src/utils/externalContent";
    import { appStoreBuild } from "@src/utils/features";
    import { getContext, onMount, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { afterChatRemoved, DIAMOND_SCREEN } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import { favouriteWithToast, muteWithToast } from "../chats/chatToasts";
    import { removeWithUndo } from "../chats/removeWithUndo";
    import { requirementCard } from "../communities/communityPreview.adapter";
    import RequirementsCard from "../communities/RequirementsCard.svelte";
    import { requestSearch } from "../conversation/searchRequests";
    import DeleteByNameSheet from "./DeleteByNameSheet.svelte";
    import DetailsHead from "./DetailsHead.svelte";
    import DetailTiles from "./DetailTiles.svelte";
    import DisappearingRow from "./DisappearingRow.svelte";
    import FactRow from "./FactRow.svelte";
    import MembersRow from "./MembersRow.svelte";
    import MoveGroup from "./MoveGroup.svelte";
    import TextRow from "./TextRow.svelte";
    import { openInvite } from "./openInvite";
    import {
        createdFacts,
        disappearingValue,
        groupTiles,
        historyValue,
        manageRows,
        showsManage,
        type DetailTileId,
    } from "./details.adapter";

    let { chat, context }: { chat: MultiUserChat; context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");

    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    const channel = $derived(chat.kind === "channel");
    const community = $derived(channel ? $selectedCommunitySummaryStore : undefined);
    const me = $derived($currentUserIdStore);
    const member = $derived(chat.membership.role !== ROLE_NONE);
    const favourite = $derived($favouritesStore.has(chat.id));
    const muted = $derived(chat.membership.notificationsMuted);
    const frozen = $derived(
        client.isChatFrozen(chat.id) ||
            (community !== undefined && client.isCommunityFrozen(community.id)),
    );
    const permissions = $derived(
        chatDetailsPermissions(client, chat, community, $anonUserStore),
    );

    const sub = $derived(
        t("native.conversation.members", {
            visibility: interpolateNewUi($_, visibilityLabel(chat)),
            count: chat.memberCount,
        }),
    );

    // Invite is every member's (not in a frozen chat): it opens Invite people for those who may
    // invite or add, and in a public group; it says who can otherwise (logic/members/invitePeople)
    // an embedded channel shows a page, not messages: no history, disappearing messages, rules or
    // muting, and its page's URL in About
    const embedded = $derived(isEmbeddedChannel(chat));
    const tiles = $derived(groupTiles({ canInvite: member && !frozen, muted, embedded }, t));

    // ---- About, and the Members row: the members held (a large group's first page), highest
    // role first, as the web's panel lists them

    const description = $derived(groupDescription(chat, me));
    const members = $derived(
        knownMembers($allUsersStore, $selectedChatMembersStore.values()).sort(compareMembers),
    );

    // when it was created and by whom: its first event, read once as the screen opens (the screen
    // is this chat's for its life), and its creator's name, loaded if it isn't held (they may have
    // left). Nothing shows until then, nor where it can't be read (the history before the reader
    // joined is hidden)
    let created = $state<GroupCreation>();
    onMount(async () => {
        created = await client.groupCreated(untrack(() => chat));
        if (created !== undefined && allUsersStore.value.get(created.createdBy) === undefined) {
            client
                .getUser(created.createdBy, true)
                .catch((e) => console.warn("Couldn't load the group's creator", e));
        }
    });
    const createdRows = $derived(
        createdFacts(
            created,
            created === undefined ? undefined : $allUsersStore.get(created.createdBy)?.username,
            $locale ?? "en",
            t,
        ),
    );
    const faces = $derived(
        members.slice(0, 4).map((m) => ({
            src: ownUserAvatarUrl(m),
            grad: AVATAR_GRADIENTS[senderColor(m.userId)],
        })),
    );

    const rules = $derived(
        chatRulesText(client, chat, $selectedChatRulesStore, $selectedCommunityRulesStore),
    );

    const manages = $derived(
        showsManage(chatManageAccess(client, chat, community, $anonUserStore)),
    );

    // its own gates, read only, for those who can't open Manage's Access gates
    const gates = $derived.by(() => {
        const { gate, expiry } = chat.gateConfig;
        if (manages || gate.kind === "no_gate") return undefined;
        const card = requirementCard(
            { ...gate, level: chat.level, expiry, collectionName: chat.name },
            (g) => client.doesUserMeetAccessGate(g),
            $enhancedCryptoLookup,
            $nervousSystemLookup,
            appStoreBuild,
        );
        return card.rows.length > 0 ? card : undefined;
    });

    // ---- leaving and deleting: each with Undo, as the conversation's menu

    const canLeave = $derived(
        chatMenuActions(chat, {
            canLeave: client.canLeaveGroup(chat.id),
            blocked: false,
            isBot: false,
            bot: "not_installed",
        }).includes("leave"),
    );

    // back to the list, where the chat has gone (or the activity feed it was opened from:
    // afterChatRemoved), with Undo
    function leave() {
        navigate(afterChatRemoved($chatListScopeStore, $querystringStore), "dismiss");
        removeWithUndo(
            client,
            context,
            chatIdentifierToString(chat.id),
            { kind: "leave", chatId: chat.id },
            $_("native.chats.toast.left", { values: { name: chat.name } }),
        );
    }

    // Delete asks for the name to be typed first (DeleteByNameSheet), then it's back to the list,
    // where the chat has gone (or the activity feed: afterChatRemoved), with
    // Undo: the delete is sent once the toast has
    // gone (the shell's PendingRemovals), and Undo sends nothing
    let deleting = $state(false);
    useOverlay(
        untrack(() => context.overlays),
        () => deleting,
        () => (deleting = false),
    );

    function deleteChat() {
        navigate(afterChatRemoved($chatListScopeStore, $querystringStore), "dismiss");
        removeWithUndo(
            client,
            context,
            chatIdentifierToString(chat.id),
            { kind: "delete", chatId: chat.id },
            $_("native.details.deleted", { values: { name: chat.name } }),
        );
    }

    // ---- Manage's Convert to community and Import into community, for the group's owner
    // (MoveGroup); with no community of their own there's nothing to import into, as on the web
    let moving = $state<"convert" | "import">();

    // converting is Diamond's: anyone else is offered it first
    function startConvert() {
        if ($isDiamondStore) moving = "convert";
        else context.push(DIAMOND_SCREEN);
    }

    function startImport() {
        if (importTargets($communitiesStore.values()).length === 0) {
            context.toast($_("communities.noOwned"));
        } else {
            moving = "import";
        }
    }

    // ---- the cover's Edit (N7's Edit group), for those who may edit the group; sharing its link is
    // Invite people's (the Invite tile)
    function onEdit() {
        context.push({ kind: "group_settings", chatId: chat.id, page: "edit" });
    }

    // ---- the tiles and toggles

    function onTile(id: DetailTileId) {
        switch (id) {
            case "mute":
                void muteWithToast(
                    client,
                    context,
                    chat.id,
                    !muted,
                    $_(muted ? "native.chats.toast.unmuted" : "native.chats.toast.muted"),
                    $_,
                );
                return;
            case "search":
                // back to the conversation, which opens its search
                context.back?.();
                requestSearch(chatIdentifierToString(chat.id));
                return;
            case "invite":
                openInvite(client, chat, community, $anonUserStore, context, $_);
                return;
        }
    }

    function toggleFavourite() {
        void favouriteWithToast(
            client,
            context,
            chat.id,
            !favourite,
            $_(favourite ? "native.chats.toast.unfavourited" : "native.chats.toast.favourited"),
        );
    }

    async function muteEveryone(on: boolean) {
        const failed = await muteChat(client, chat.id, undefined, on, $_);
        if (failed !== undefined) toastStore.showFailureToast(failed);
    }

    // ---- disappearing messages: switched and set by those its settings let change them (as the
    // conversation's menu offers them), read only otherwise

    const canSetDisappearing = $derived(
        canChangeDisappearing(client, chat, community, $anonUserStore),
    );
</script>

<div class="scroll">
    <DetailsHead
        title={chat.name}
        {sub}
        locked={!chat.public}
        coverUrl={community?.banner.blobUrl}
        photoUrl={ownGroupAvatarUrl(chat, groupAvatarLookups(client, community))}
        color={senderColor(chatIdentifierToString(chat.id))}
        square
        {favourite}
        onBack={context.back}
        onFavourite={toggleFavourite}
        onMore={undefined}
        onEdit={permissions.canEdit ? onEdit : undefined}
        editLabel={$_(channel ? "native.details.menu.editChannel" : "native.details.menu.editGroup")} />

    <div class="content">
        <DetailTiles {tiles} {onTile} />

        <SettingsGroup label={$_("native.you.about")}>
            {#if description !== ""}
                <TextRow text={description} />
            {/if}
            {#each createdRows as fact (fact.label)}
                <FactRow label={fact.label} value={fact.value} />
            {/each}
            {#if embedded && chat.kind === "channel"}
                <FactRow label={$_("externalContent.label")} value={chat.externalUrl ?? ""} />
            {:else}
                <FactRow
                    label={$_("native.details.history")}
                    value={historyValue(chat.historyVisible, t)} />
            {/if}
        </SettingsGroup>

        <SettingsGroup>
            <MembersRow
                count={chat.memberCount}
                {faces}
                onOpen={() => context.push({ kind: "chat_members", chatId: chat.id })} />
        </SettingsGroup>

        {#if member && !embedded}
            <SettingsGroup label={$_("native.details.thisChat")}>
                {#if canSetDisappearing}
                    <DisappearingRow {chat} {context} />
                {:else}
                    <FactRow
                        label={$_("native.details.disappearing")}
                        value={disappearingValue(chat.eventsTTL, t)} />
                {/if}
                <SettingsSwitch
                    label={$_("native.details.muteEveryone")}
                    help={$_("native.details.muteEveryoneHelp")}
                    on={chat.membership.atEveryoneMuted}
                    onChange={muteEveryone} />
            </SettingsGroup>
        {/if}

        {#if rules !== "" && !embedded}
            <SettingsGroup label={$_("native.details.rules")}>
                <TextRow text={rules} />
            </SettingsGroup>
        {/if}

        {#if gates !== undefined}
            <RequirementsCard label={$_("native.details.manage.gates")} card={gates} status={false} />
        {/if}

        {#if manages}
            <SettingsGroup label={$_("native.details.manage.title")}>
                {#each manageRows(t, embedded) as row (row.page)}
                    <SettingsLink
                        icon={row.icon}
                        label={row.label}
                        onClick={() =>
                            context.push({ kind: "group_settings", chatId: chat.id, page: row.page })} />
                {/each}
                {#if permissions.canConvert}
                    <SettingsLink
                        icon="community"
                        label={$_("native.details.manage.convert")}
                        onClick={startConvert} />
                {/if}
                {#if permissions.canImport}
                    <SettingsLink
                        icon="import"
                        label={$_("native.details.manage.import")}
                        onClick={startImport} />
                {/if}
            </SettingsGroup>
        {:else}
            <!-- who may do what, read only (GroupSettingsEditor: nothing to save) -->
            <SettingsGroup>
                <SettingsLink
                    icon="shield"
                    label={$_("native.details.manage.permissions")}
                    onClick={() =>
                        context.push({ kind: "group_settings", chatId: chat.id, page: "permissions" })} />
            </SettingsGroup>
        {/if}

        {#if canLeave || permissions.canDelete}
            <SettingsGroup>
                {#if canLeave}
                    <SettingsAction
                        icon="exit"
                        label={$_(
                            channel
                                ? "native.conversation.menu.leaveChannel"
                                : "native.conversation.menu.leaveGroup",
                        )}
                        danger
                        onClick={leave} />
                {/if}
                {#if permissions.canDelete}
                    <SettingsAction
                        icon="trash"
                        label={$_(
                            channel ? "native.details.deleteChannel" : "native.details.deleteGroup",
                        )}
                        danger
                        onClick={() => (deleting = true)} />
                {/if}
            </SettingsGroup>
        {/if}
    </div>
</div>

<DeleteByNameSheet
    open={deleting}
    name={chat.name}
    message={$_("native.details.deleteMessage")}
    onClose={() => (deleting = false)}
    onDelete={deleteChat} />

{#if chat.kind === "group_chat"}
    <MoveGroup
        group={chat}
        {moving}
        {context}
        onClose={() => (moving = undefined)} />
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
    }

    .content {
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 20px var(--space-16) var(--scroll-end);
    }
</style>
