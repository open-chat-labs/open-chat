<!-- A message's info (native design notes §3.3), pushed from its long-press menu over the
     conversation: the message as the conversation shows it, on a panel of its own, then when it was
     sent, its status (a DM's own message: sending, sent, read, failed), whether it was forwarded or
     edited, its reactions, each with who added it, and its tips, each with who gave it (a phone has
     no hover for the tip chip's tooltip; TODO(design): the design has no tips). Groups' "Read by" /
     "Delivered to" and an edit history aren't kept by the backend. It follows the message as it
     changes (a reaction added, an edit), and holds what it showed while it slides out, or once the
     message is gone (deleted for good, disappeared). -->
<script lang="ts">
    import {
        allUsersStore,
        chatIdentifiersEqual,
        chitStateStore,
        currentUserStore,
        communitiesStore,
        cryptoLookup,
        currentUserIdStore,
        eventsStore,
        exchangeRatesLookupStore,
        failedMessagesStore,
        queuedMessagesStore,
        isDiamondStore,
        isLifetimeDiamondStore,
        isPreviewingOrLapsed,
        localUpdates,
        messageReadByThem,
        ownUserAvatarUrl,
        selectedChatSummaryStore,
        selectedChatWebhooksStore,
        selectedCommunityMembersStore,
        revealedDeletionsStore,
        serverEventsStore,
        undeletingMessagesStore,
        userGroupSummariesStore,
        selectedServerChatStore,
        unconfirmedReadByThem,
        unconfirmedStore,
        webhookUserIdsStore,
        type ChatSummary,
        type EventWrapper,
        type Message,
        type OpenChat,
        proposalTopicsStore,
        proposalVotesStore,
        bridgedUsersStore,
    } from "@client";
    import { bridgeAvatarsUrl } from "@src/utils/openchatClient";
    import { dailyPuzzleGame } from "@src/core/dailyPuzzle/registry";
    import { DailyResultVerifier } from "@src/logic/dailyPuzzle/dailyResultVerifier.svelte";
    import Avatar, { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import MessageGroup from "@openchat/ui/src/lib/components/MessageGroup.svelte";
    import type { GroupMessage } from "@openchat/ui/src/lib/types";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { ConversationClock } from "@src/logic/conversation/conversationClock.svelte";
    import { captionMarkdown, textAsMarkdown } from "@src/logic/conversation/messageHandlers";
    import { measureVideo, videoToMeasure, withVideoLength } from "@src/logic/conversation/videoLength.svelte";
    import {
        conversationContext,
        messageRow,
        messageStatus,
        queuedMessage,
        senderColor,
        senderMark,
    } from "@src/logic/conversation/messageRow";
    import { revealedDeletion } from "@src/logic/conversation/revealedDeletion";
    import { lowBandwidth } from "@src/stores/settings";
    import { getContext } from "svelte";
    import { _, locale } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import { HeldWhileLeaving } from "./heldWhileLeaving";
    import { infoStatus, reactionRows, tipRows } from "./messageInfo.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "message_info" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const resultVerifier = new DailyResultVerifier(client);
    const me = $derived($currentUserIdStore);

    // the conversation under it keeps its chat selected; once that goes (Back from the
    // conversation), what was shown is held
    const selected = $derived(
        $selectedChatSummaryStore !== undefined &&
            chatIdentifiersEqual($selectedChatSummaryStore.id, screen.chatId),
    );
    const live = $derived.by((): EventWrapper<Message> | undefined => {
        if (!selected) return undefined;
        for (const evt of $eventsStore) {
            if (evt.event.kind === "message" && evt.event.messageId === screen.messageId) {
                return evt as EventWrapper<Message>;
            }
        }
        return undefined;
    });
    const held = new HeldWhileLeaving<EventWrapper<Message> | undefined>(undefined);
    const evt = $derived(held.of(live !== undefined, live));
    const heldChat = new HeldWhileLeaving<ChatSummary | undefined>(undefined);
    const chat = $derived(heldChat.of(selected, $selectedChatSummaryStore));

    // whether it failed, and whether the backend has it yet (as the conversation's list says)
    const where = $derived({ chatId: screen.chatId });
    const failed = $derived.by(() => {
        void $failedMessagesStore;
        return evt !== undefined && localUpdates.isFailed(where, evt.event.messageId);
    });
    const accepted = $derived.by(() => {
        void $unconfirmedStore;
        return (
            evt !== undefined && !localUpdates.isPendingAcceptance(where, evt.event.messageId)
        );
    });

    // the cards' time left keeps up, as in the conversation
    const clock = new ConversationClock(() => ({ chat, events: evt === undefined ? [] : [evt] }));

    // the message as the conversation draws it (logic/conversation/messageRow), without its controls
    const ctx = $derived(
        conversationContext({
            now: clock.now,
            client,
            chat,
            me,
            formatter: $_,
            users: $allUsersStore,
            userGroups: $userGroupSummariesStore,
            communityMembers: $selectedCommunityMembersStore,
            webhooks: $selectedChatWebhooksStore,
            webhookIds: $webhookUserIdsStore,
            detailsLoaded: $selectedServerChatStore !== undefined,
            lowBandwidth: $lowBandwidth,
            revealed: () => true,
            claimant: {
                previewingOrLapsed: chat !== undefined && isPreviewingOrLapsed(chat, $communitiesStore),
                diamond: $isDiamondStore,
                lifetimeDiamond: $isLifetimeDiamondStore,
                streak: $chitStateStore.streak,
                chitEarned: $chitStateStore.totalChitEarned,
                accountCreated: Number($currentUserStore.dateCreated),
            },
            tokens: $cryptoLookup,
            rates: () => exchangeRatesLookupStore.value,
            face: (userId) => AVATAR_GRADIENTS[senderColor(userId)],
            threads: false,
            locale: $locale ?? "en",
            undeleting: (messageId) => $undeletingMessagesStore.has(messageId),
            // a revealed deleted message's deletion, as the server has it
            deletion: (messageId) =>
                revealedDeletion(
                    revealedDeletionsStore.get(messageId),
                    serverEventsStore.value,
                    messageId,
                ),
            twitchParent: undefined,
            proposalTopics: $proposalTopicsStore,
            proposalVotes: $proposalVotesStore,
            bridgedUsers: $bridgedUsersStore,
            bridgeAvatarsUrl,
            // a daily puzzle result's card, its numbers checked as the conversation's are; no Play
            dailyResult: (content) => ({
                verification: resultVerifier.verification(content),
                drawable: dailyPuzzleGame(content.gameId) !== undefined,
                offersPlay: false,
            }),
        }),
    );

    const theirsRead = $derived(
        evt !== undefined &&
            chat !== undefined &&
            messageReadByThem(chat, evt.event, $unconfirmedReadByThem),
    );
    const queued = $derived(
        failed && evt !== undefined && queuedMessage($queuedMessagesStore, evt.event.messageId),
    );
    const status = $derived(messageStatus({ failed, queued, accepted, readByThem: theirsRead }));
    const row = $derived(evt === undefined ? undefined : messageRow(evt, status, ctx));

    const mine = $derived(evt?.event.sender === me);
    const statusKey = $derived(
        chat?.kind === "direct_chat" && mine ? infoStatus(status) : undefined,
    );

    const reactions = $derived(
        evt === undefined
            ? []
            : reactionRows(evt.event.reactions, me, (userId) =>
                  userId === me
                      ? $_("native.conversation.info.you")
                      : ctx.userName(userId),
              ),
    );

    const tips = $derived(
        evt === undefined
            ? []
            : tipRows(evt.event.tips, { ...ctx, you: $_("native.conversation.info.you") }),
    );

    // the users who reacted or tipped that aren't known yet
    $effect(() => {
        const missing = [
            ...(evt?.event.reactions ?? []).flatMap((r) => [...r.userIds]),
            ...Object.values(evt?.event.tips ?? {}).flatMap((byUser) => Object.keys(byUser)),
        ].filter((userId) => !$allUsersStore.has(userId));
        if (missing.length > 0) void client.getMissingUsers(missing);
    });
</script>

<div class="info">
    <NativePageHeader title={$_("native.conversation.info.title")} onBack={context.back} />
    <div class="body">
        {#if row !== undefined && evt !== undefined}
            {@const content = evt.event.content}
            {#snippet body()}
                {#if content.kind === "text_content"}
                    <Markdown text={content.text} inline={!evt.event.blockLevelMarkdown} />
                {/if}
            {/snippet}
            {@const caption = captionMarkdown(content)}
            {#snippet captionBody()}
                <Markdown text={caption ?? ""} inline={!evt.event.blockLevelMarkdown} />
            {/snippet}
            {@const message =
                content.kind === "text_content" && textAsMarkdown(content.text)
                    ? ({ ...row.message, body } as GroupMessage)
                    : caption !== undefined
                      ? ({ ...row.message, captionBody } as GroupMessage)
                      : row.message}
            <div
                class="panel"
                inert
                use:measureVideo={videoToMeasure(content, $lowBandwidth)}
            >
                <MessageGroup
                    compactGifs
                    side={row.side}
                    senderName={row.senderName}
                    color={row.color}
                    showAvatar={false}
                    showName={chat?.kind !== "direct_chat" && row.side === "received"}
                    {...senderMark(evt.event, $_)}
                    avatarSize={28}
                    mirror
                    hoverBar={false}
                    messages={[withVideoLength(message, content)]}
                />
            </div>

            <SettingsGroup>
                <div class="settings-row line">
                    <span class="icon" style:mask="var(--icon-clock) center/contain no-repeat"
                    ></span>
                    <span class="label">{$_("native.conversation.info.sentAt")}</span>
                    <span class="value">
                        {client.toDatetimeString(new Date(Number(evt.timestamp)))}
                    </span>
                </div>
                {#if statusKey !== undefined}
                    <div class="settings-row line">
                        <span
                            class="icon"
                            style:mask="var(--icon-{status === 'delivered'
                                ? 'check-double'
                                : 'check'}) center/contain no-repeat"></span>
                        <span class="label">{$_("native.conversation.info.status")}</span>
                        <span class="value" class:read={status === "delivered"}>
                            {$_(statusKey)}
                        </span>
                    </div>
                {/if}
                {#if evt.event.forwarded}
                    <div class="settings-row line">
                        <span
                            class="icon"
                            style:mask="var(--icon-forward) center/contain no-repeat"></span>
                        <span class="label">{$_("native.conversation.info.forwarded")}</span>
                    </div>
                {/if}
                {#if evt.event.edited}
                    <div class="settings-row line">
                        <span class="icon" style:mask="var(--icon-edit) center/contain no-repeat"
                        ></span>
                        <span class="label">{$_("native.conversation.info.edited")}</span>
                    </div>
                {/if}
            </SettingsGroup>

            {#snippet person(userId: string, name: string)}
                <Avatar
                    size={32}
                    color={senderColor(userId)}
                    url={ownUserAvatarUrl($allUsersStore.get(userId))}
                />
                <span class="label">{name}</span>
            {/snippet}
            {#if reactions.length > 0}
                <SettingsGroup label={$_("native.conversation.info.reactions")}>
                    {#each reactions as reaction (`${reaction.userId}:${reaction.emoji}`)}
                        <div class="settings-row line person">
                            {@render person(reaction.userId, reaction.name)}
                            <span class="emoji">{reaction.emoji}</span>
                        </div>
                    {/each}
                </SettingsGroup>
            {/if}
            {#if tips.length > 0}
                <SettingsGroup label={$_("native.conversation.info.tips")}>
                    {#each tips as tip (`${tip.userId}:${tip.ledger}`)}
                        <div class="settings-row line person">
                            {@render person(tip.userId, tip.name)}
                            <span class="value">{tip.amount}</span>
                        </div>
                    {/each}
                </SettingsGroup>
            {/if}
        {/if}
    </div>
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .info {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 8px var(--space-16) var(--scroll-end);
    }

    // the message on a panel of its own, as the chat shows it, and as unselectable
    .panel {
        flex: none;
        padding: var(--space-16) var(--space-12);
        border-radius: 16px;
        background: var(--overlay-1);
        --group-gap: 8px;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }

    .line {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 52px;
        padding: 0 var(--space-16);

        &.person {
            min-height: 56px;
        }
    }

    .icon {
        flex: none;
        width: 19px;
        height: 19px;
        background: var(--ink-3);
    }

    .label {
        flex: 1;
        min-width: 0;
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .value {
        flex: none;
        max-width: 60%;
        font: var(--weight-medium) text-size(14px) / 1.3 var(--font-sans);
        color: var(--ink-3);
        text-align: end;

        &.read {
            color: var(--accent-bright);
        }
    }

    .emoji {
        flex: none;
        font-size: 22px;
        line-height: 1;
    }
</style>
