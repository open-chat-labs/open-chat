<!-- A conversation (native design notes §3.3): pushed over the Chats (or a community's) root, with the
     whole window. The header (back, the avatar, name and status, video and voice, the kebab: Search
     in chat, details, Mute, Favourite, Disappearing messages (a submenu, for those who may set
     them, one setting with the details' switch), Leave group / Block / Delete),
     which turns into the in-chat search bar; the pinned strip under it while something is pinned
     (PinnedStrip: a tap goes to the pin, its list button pushes the Pinned messages screen); the
     header's call button of a call going on here is green and joins it (N14); the messages (core/ChatEventList: paging, deep links, read marking, keeping the scroll),
     received ones with their sender's avatar on a run's first in groups and none in DMs, sent ones
     on the right; swipe right to reply, left to edit your own; call items; who is typing (a bubble
     in DMs, a strip resting on the composer in groups); the media viewer; a message's long-press menu
     (MessageActions: reactions, Reply, Forward, Copy, Info …); and the composer with the keyboard and
     its panels under it (ConversationComposer, KeyboardSlot), and the rules sheet when sending
     needs the chat's rules accepted (RulesSheet). The details (features/details) are pushed over
     it. A message's thread link (its "N replies") and Reply in thread push its thread (N8a, native
     plan 10 "Threads"): the same screen for the thread (`/:rootIndex?open=true`), the native page
     header ("Thread" over the chat's name) over the library's ThreadPanel without its own header
     (its root's card, Follow, Jump to message) around the thread's replies,
     listed, acted on and written here as the chat's messages are, as the web's MessageArea does
     for its thread panel. -->

<script lang="ts">
    import {
        allUsersStore,
        usersLoadingStore,
        anonUserStore,
        blockedUsersStore,
        botState,
        bridgedUsersStore,
        chatListScopeStore,
        chatSummariesListStore,
        byContext as typersByContext,
        chatIdentifiersEqual,
        publish,
        chatIdentifierToString,
        chatsCaughtUpStore,
        chatsInitialisedStore,
        chitStateStore,
        currentUserStore,
        communitiesStore,
        cryptoLookup,
        currentUserIdStore,
        directChatBotsStore,
        eventIndexesLoadedStore,
        eventsStore,
        exchangeRatesLookupStore,
        failedMessagesStore,
        filteredProposalsStore,
        groupProposals,
        isCollapsedProposal,
        queuedMessagesStore,
        favouritesStore,
        formatClock,
        isDiamondStore,
        swapOfferStep,
        isLifetimeDiamondStore,
        isPreviewingOrLapsed,
        messageContextsEqual,
        messageIndexStore,
        messageReadByThem,
        messagesRead,
        selectedChatBlockedUsersStore,
        selectedChatDraftMessageStore,
        selectedChatMembersStore,
        selectedChatExpandedDeletedMessageStore,
        selectedChatIdStore,
        selectedChatPinnedMessagesStore,
        selectedChatPinnedMessageDetailsStore,
        selectedChatSummaryStore,
        selectedChatWebhooksStore,
        selectedCommunityMembersStore,
        selectedCommunitySummaryStore,
        userGroupSummariesStore,
        selectedServerChatStore,
        subscribe,
        TimelineGrouper,
        translationsStore,
        unconfirmedReadByThem,
        unconfirmedStore,
        revealedDeletionsStore,
        serverEventsStore,
        undeletingMessagesStore,
        webhookUserIdsStore,
        i18nKey,
        selectedThreadDraftMessageStore,
        serverThreadEventsStore,
        threadEventsStore,
        threadOpenStore,
        selectedThreadIdStore,
        routeForChatIdentifier,
        threadsFollowedByMeStore,
        withEqCheck,
        type MessageContext,
        type ChatEvent,
        type ChatSummary,
        type EventWrapper,
        type ExternalBot,
        type FileContent,
        type LeaveOrDelete,
        type Message,
        type MultiUserChatIdentifier,
        type OpenChat,
        type P2PSwapContent,
        type PollContent,
        pinNumberRequiredStore,
        type ProposalContent,
        type BlockContext,
        type VideoCallContent,
        proposalTopicsStore,
        proposalVotesStore,
        dailyPuzzleStore,
        localUpdates,
        sharedToChatStore,
        platformModeratorStore,
        tipRecipient,
    } from "@client";
    import { bridgeAvatarsUrl } from "@src/utils/openchatClient";
    import DailyResultBoard from "@src/core/dailyPuzzle/DailyResultBoard.svelte";
    import { dailyPuzzleGame, drawsResultGrid } from "@src/core/dailyPuzzle/registry";
    import { DailyResultVerifier } from "@src/logic/dailyPuzzle/dailyResultVerifier.svelte";
    import { chatHeaderAvatar, favouriteCommunity, underCommunity, userLoading } from "@src/logic/chats/chatRow";
    import Avatar, { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Badge from "@openchat/ui/src/lib/components/Badge.svelte";
    import CallEvent from "@openchat/ui/src/lib/components/CallEvent.svelte";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import MessageGroup from "@openchat/ui/src/lib/components/MessageGroup.svelte";
    import UserBadges from "@openchat/ui/src/lib/components/UserBadges.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import TypingIndicator from "@openchat/ui/src/lib/components/TypingIndicator.svelte";
    import UnreadDivider from "@openchat/ui/src/lib/components/UnreadDivider.svelte";
    import type { GroupMessage } from "@openchat/ui/src/lib/types";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import ThreadPanel from "@openchat/ui/src/features/components/ThreadPanel.svelte";
    import {
        followsThread,
        rowMessageContext,
        threadEventReadByMe,
        threadReplyEvents,
    } from "@src/logic/conversation/threadTimeline";
    import { threadOpenPath } from "@src/logic/threads/threadUrl";
    import {
        deepLinkedThreadRoot,
        rootChat,
        threadRootGone,
    } from "@src/logic/threads/threadRoot";
    import { typedMentions } from "@src/logic/conversation/typedMentions";
    import { threadSummaryProps } from "@src/logic/threads/threadRows";
    import ChatEventList, { type ChatEventListArgs } from "@src/core/ChatEventList.svelte";
    import { TimelineFlattener, type FlatChatItem } from "@src/core/flatChatItems";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@i18n/i18n";
    import MediaViewer from "@src/core/MediaViewer.svelte";
    import QRCode from "@src/core/QRCode.svelte";
    import { observeRead } from "@src/core/observeRead";
    import { stickyDateTop } from "@src/core/stickyDateTop";
    import {
        canSetDisappearing,
        ChatDisappearing,
        setChatDisappearing,
    } from "@src/logic/chats/chatDisappearing.svelte";
    import { makeProposalTo } from "@src/logic/proposal/makeProposalOffer";
    import { chatMenuActions } from "@src/logic/chats/chatMenu";
    import {
        DirectBotInstallPrompt,
        directBotStatus,
        installedDirectBot,
        uninstalledDirectBot,
    } from "@src/logic/bots/directBotInstall";
    import { removeDirectBotWithUndo } from "../botsSettings/bots.adapter";
    import {
        callLength,
        callRequest,
        callMedia,
        isLiveCall,
        overCallProps,
        timelineCallState,
    } from "@src/logic/conversation/callItem";
    import { ChatSearch } from "@src/logic/conversation/chatSearch.svelte";
    import { editMessage, replyToMessage } from "@src/logic/conversation/draftActions";
    import {
        bodyMarkdown,
        captionMarkdown,
        linkedFor,
        quoteFor,
        quoteTarget,
        retryFor,
        withHandlers,
        withResultPreview,
        type MessageHandlers,
        type QuoteTarget,
    } from "@src/logic/conversation/messageHandlers";
    import { measureVideo, videoToMeasure } from "@src/logic/conversation/videoLength.svelte";
    import { LastOnline } from "@src/logic/conversation/lastOnline.svelte";
    import {
        firstUnreadMention as findFirstUnreadMention,
    } from "@src/logic/conversation/firstUnreadMention";
    import { canRemovePreviews, previewLink } from "@src/logic/conversation/linkPreview";
    import { PinnedMessages } from "@src/logic/pinned/pinnedMessages.svelte";
    import { UnexpiredPins } from "@src/logic/pinned/unexpiredPins.svelte";
    import { messageOffer, type MessageOffer } from "@src/logic/conversation/messageOffer";
    import {
        conversationContext,
        hasProposals,
        isMedia,
        mediaHeld,
        messageStatus,
        platformRemovalText,
        queuedMessage,
        screenDrawn,
        senderColor,
        senderMark,
        untilNextDay,
        withFields,
        type ConversationContext,
        type MessageRow,
    } from "@src/logic/conversation/messageRow";
    import type { GalleryActions } from "@src/logic/conversation/mediaGallery";
    import { ConversationClock } from "@src/logic/conversation/conversationClock.svelte";
    import { unexpired } from "@src/logic/conversation/disappearing";
    import { closeExpiredThread } from "@src/logic/conversation/threadExpiry.svelte";
    import { revealedDeletion } from "@src/logic/conversation/revealedDeletion";
    import {
        proposalPage,
        voteOnProposal,
        type ProposalVoteProblem,
    } from "@src/logic/conversation/proposalVote";
    import { clickedBot } from "@src/logic/bots/botProfile";
    import { profileCardShows } from "@src/logic/profile/profileCard";
    import { chatWithRoute } from "@src/logic/appEvents/appEvents";
    import {
        profileClickedEvent,
        type ProfileLinkClickedEvent,
    } from "@src/web-components/profileLink";
    import { SwapOfferFlow, type SwapAsked } from "@src/logic/conversation/swapOffer.svelte";
    import { contentNow, type OpenedMessage } from "@src/logic/conversation/openedMessage";
    import { swapOfferDetails } from "@src/logic/conversation/swapProgress";
    import { tokenRef } from "@src/logic/builders/payment";
    import { pollVotesList, votePoll } from "@src/logic/conversation/pollVote";
    import { toggleReaction } from "@src/logic/conversation/reaction";
    import { RowCache } from "@src/logic/conversation/rowCache";
    import { sameFields } from "@openchat/ui/src/lib/keepSame";
    import {
        externalContentHost,
        externalContentView,
    } from "@src/logic/conversation/externalContent";
    import { currentTheme } from "@theme/themes";
    import {
        aggregateEventTextNewUi,
        isTextEvent,
        timelineEventTextNewUi,
        type EventTextContext,
    } from "@src/logic/conversation/timelineEventText";
    import {
        FirstUnread,
        firstUnreadOnOpen,
        MessageLink,
        OpenAtUnread,
        othersTyping,
        typingPlacement,
        UNREAD_DIVIDER_FADE_MS,
        UNREAD_DIVIDER_LINGER_MS,
    } from "@src/logic/conversation/timeline";
    import { VoicePlayer } from "@src/logic/conversation/voicePlayer.svelte";
    import { claimPrizeFromClick } from "@src/logic/prize/prizeClaim";
    import { claimsStore } from "@src/stores/claims";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { disableChit, lowBandwidth } from "@src/stores/settings";
    import { cardOffersPlayWith } from "@src/logic/dailyPuzzle/dailyResultCard";
    import { applyShared, sharedHere } from "@src/logic/dailyPuzzle/shareResult";
    import { now, now500 } from "@src/stores/time";
    import { toastStore } from "@src/stores/toast";
    import { disableP2PSwapFeature, disableTipsFeature } from "@src/utils/features";
    import { getProxyAdjustedBlobUrl } from "@src/utils/media";
    import { saveMessageFile, type SavableFile } from "@src/utils/native/saveMedia";
    import { hiddenMessagesNotice } from "@src/logic/join/previewBar";
    import { navigate } from "@src/utils/navigation";
    import { nativeMessageSwipes } from "@src/utils/messageSwipe";
    import { buildDisplayName } from "@src/utils/user";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { reactedWith } from "@src/utils/emojis";
    import { DIAMOND_SCREEN, type BuilderStart, type NativeScreen } from "../../router/locations";
    import { missingChats } from "../../router/missing.svelte";
    import { useOverlay } from "../../shell/overlays.svelte";
    import { pinAction, type PinChip } from "../../shell/pinAction.svelte";
    import NoAccess from "../app/NoAccess.svelte";
    import type { ScreenProps } from "../app/screens";
    import { blockWithToast, favouriteWithToast, muteWithToast } from "../chats/chatToasts";
    import { removeWithUndo } from "../chats/removeWithUndo";
    import {
        disappearingPick,
        headerMenuItems,
        isDisappearingItem,
        listWaiting,
        threadWaiting,
        type HeaderMenuAction,
    } from "./conversation.adapter";
    import { durationLabel } from "../details/details.adapter";
    import { disappearingLabel } from "@src/logic/chats/disappearingMessages";
    import { HeldWhileLeaving } from "./heldWhileLeaving";
    import MessageActions from "./MessageActions.svelte";
    import { nativeMessageOffer } from "./messageMenu.adapter";
    import RulesSheet from "./RulesSheet.svelte";
    import PollVotesSheet from "./PollVotesSheet.svelte";
    import SwapDetailsSheet from "./SwapDetailsSheet.svelte";
    import SwapOfferAlert from "./SwapOfferAlert.svelte";
    import ProposalSummarySheet from "./ProposalSummarySheet.svelte";
    import ProposalVoteSheet from "./ProposalVoteSheet.svelte";
    import ProfileSheet, { type ProfilePerson } from "../details/ProfileSheet.svelte";
    import SuspendSheet from "../details/SuspendSheet.svelte";
    import FreezeSheet, { type FreezeRequest } from "../moderation/FreezeSheet.svelte";
    import PriceChartCard from "../cashtag/PriceChartCard.svelte";
    import MiniAppCard from "../miniApp/MiniAppCard.svelte";
    import ModerationReportCard from "../moderation/ModerationReportCard.svelte";
    import NcaFilingSheet from "../moderation/NcaFilingSheet.svelte";
    import ReportedMessageCard from "../moderation/ReportedMessageCard.svelte";
    import VaultAccessLogSheet from "../moderation/VaultAccessLogSheet.svelte";
    import VaultMediaSheet from "../moderation/VaultMediaSheet.svelte";
    import { runInPendingToast } from "../moderation/moderationToast";
    import {
        moderatorChatActionLabel,
        moderatorChatActions,
        unsuspend,
    } from "@src/logic/moderation/chatModeration";
    import { freezeItem, freezeTarget } from "@src/logic/moderation/freeze";
    import type { ReportCardDialog } from "@src/logic/moderation/moderationReportCard.svelte";
    import { blockFromProfile, memberRemovalKey } from "../details/profileBlock";
    import SearchBar from "./SearchBar.svelte";
    import {
        dropWaitingSearch,
        onSearchRequest,
        requestSearch,
        searchOnceOpen,
    } from "./searchRequests";
    import { hasConversation, onJumpRequest, requestJump } from "./jumpRequests";
    import {
        nextPin,
        stripBar,
        stripCurrent,
        stripLine,
        stripOrder,
        unpinKey,
    } from "./pinned.adapter";
    import PinnedStrip from "./PinnedStrip.svelte";
    import ConversationComposer from "./ConversationComposer.svelte";
    import { KeyboardSlot } from "./keyboardSlot.svelte";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import { isIosTauriApp, isTauriApp } from "@client";
    import { reportsKeyboard, tauriApp } from "../../systemBars";
    import { activeVideoCall } from "@src/stores/video";
    import {
        headerCallButtons,
        latestShowsCall,
        type HeaderCallButton,
    } from "../call/call.adapter";
    import type { ComposerBuilder } from "@src/logic/composer/composer";

    let {
        screen,
        context,
    }: ScreenProps<Extract<NativeScreen, { kind: "conversation" | "thread" }>> = $props();

    const client = getContext<OpenChat>("client");
    // the shell's, the same for the screen's life
    const overlays = untrack(() => context.overlays);

    // whether the route's chat is the one the client has selected (RouteEffects: setSelectedChat).
    // It isn't before it's first selected (a link opening the app, a community still loading), and
    // isn't again from when Back changes the URL, while the screen slides away: what the screen
    // showed of it is held until it's gone then (HeldWhileLeaving), never another chat's
    const selected = $derived(
        $selectedChatSummaryStore !== undefined &&
            chatIdentifiersEqual($selectedChatSummaryStore.id, screen.route.chatId),
    );
    const heldChat = new HeldWhileLeaving<ChatSummary | undefined>(undefined);
    const chat = $derived(heldChat.of(selected, $selectedChatSummaryStore));
    // the lookup found no such chat, or none the user can see
    const missing = $derived(chat === undefined && missingChats.has(screen.route.chatId));
    const me = $derived($currentUserIdStore);
    const direct = $derived(chat?.kind === "direct_chat");
    const chatKey = $derived(chat && chatIdentifierToString(chat.id));

    // ---- a thread (N8a): this screen for the thread whose root is the route's message
    // (`/:rootIndex?open=true`), which the client opens as the route does (RouteEffects). Its root
    // is the chat's message, found in the chat's events (as the web's right column finds it),
    // held while the screen slides away as the chat is

    const rootIndex: number | undefined = untrack(() =>
        screen.kind === "thread" ? screen.route.messageIndex : undefined,
    );
    const inThread = rootIndex !== undefined;
    // the route still has this thread open: from Back, it hasn't (its replies are let go)
    const onScreen = $derived(
        selected && (!inThread || ($threadOpenStore && $messageIndexStore === rootIndex)),
    );
    const heldRoot = new HeldWhileLeaving<EventWrapper<Message> | undefined>(undefined);
    const root = $derived.by(() => {
        if (rootIndex === undefined) return undefined;
        const live = $eventsStore.find(
            (evt): evt is EventWrapper<Message> =>
                evt.event.kind === "message" && evt.event.messageIndex === rootIndex,
        );
        return heldRoot.of(onScreen && live !== undefined, live);
    });
    // a thread whose first message is deleted with no replies, or not found, closes and leaves the
    // user in the chat (#11362, as the web's right column does, #10774); one still loading stays
    // open. Decided from the chat's loaded events only (deepLinkedThreadRoot)
    const rootGone = $derived.by(() => {
        if (rootIndex === undefined || !onScreen || chat === undefined) return false;
        if (root !== undefined && root.event.content.kind !== "deleted_content") return false;
        const state = deepLinkedThreadRoot(
            rootIndex,
            screen.route.threadMessageIndex !== undefined,
            $eventsStore,
            $eventIndexesLoadedStore,
            rootChat(chat, $chatsCaughtUpStore),
        );
        return threadRootGone(state);
    });
    $effect(() => {
        if (rootGone && context.onTop()) untrack(() => context.back?.());
    });
    // where the messages are: the chat itself, or the thread in it
    const where = $derived<MessageContext>(
        chat === undefined
            ? { chatId: screen.route.chatId }
            : rootIndex === undefined
              ? { chatId: chat.id }
              : { chatId: chat.id, threadRootMessageIndex: rootIndex },
    );
    // where a row's message is, which its actions go to: in a thread, the root is the chat's
    function rowWhere(evt: EventWrapper<Message>): MessageContext {
        return rowMessageContext(chat?.id ?? screen.route.chatId, root?.event, evt.event);
    }
    // a thread's replies don't show as unread unless the reader follows it
    const following = $derived(
        root !== undefined &&
            chat !== undefined &&
            followsThread(root.event, $threadsFollowedByMeStore.get(chat.id)),
    );

    // the day, which changes at midnight, so "Today" and "Yesterday" are worked out again then
    let day = $state(new Date().toDateString());
    $effect(() => {
        void day;
        const timer = setTimeout(
            () => (day = new Date().toDateString()),
            untilNextDay(new Date()) + 1000,
        );
        return () => clearTimeout(timer);
    });

    // a proposals chat's cards count down to their deadlines, and stop offering a vote at them; a
    // prize's counts down to its end, and stops offering Claim then, as a swap offer's does Accept:
    // its rows' context is made again on the clock's ticks, and the rows key on the time left
    const clock = new ConversationClock(() => ({
        chat,
        events: allEvents,
    }));

    // a thread goes with the disappearing message it's on, once nothing is over it
    closeExpiredThread(
        () => (inThread && onScreen && context.onTop() ? root : undefined),
        () => context.back?.(),
    );

    // ---- the rows' context, as the web's conversation makes it (logic/conversation/messageRow)

    // what a prize's requirements ask of the reader; rows are made again when it changes
    // the same object until one of them changes: a new one redoes every bubble (rows.clear, below),
    // and these stores are set again by any community's messages
    const claimant = $derived.by(
        withEqCheck(
            () => ({
                previewingOrLapsed:
                    chat !== undefined && isPreviewingOrLapsed(chat, $communitiesStore),
                diamond: $isDiamondStore,
                lifetimeDiamond: $isLifetimeDiamondStore,
                streak: $chitStateStore.streak,
                chitEarned: $chitStateStore.totalChitEarned,
                accountCreated: Number($currentUserStore.dateCreated),
            }),
            sameFields,
        ),
    );

    // the exchange rates load after the first rows; once they do, rows are made again
    const ratesLoaded = $derived($exchangeRatesLookupStore.size > 0);

    // what the reader asked to see full size in low bandwidth, and what's open in the viewer
    const revealed = new Set<bigint>();
    let viewing = $state<EventWrapper<Message>>();
    useOverlay(
        overlays,
        () => viewing !== undefined,
        () => (viewing = undefined),
    );
    // bumped when a revealed image needs its row redone
    let rowsVersion = $state(0);

    const heldCtx = new HeldWhileLeaving<ConversationContext | undefined>(undefined);
    const ctx = $derived.by((): ConversationContext => {
        void day;
        void rowsVersion;
        void ratesLoaded;
        // a thread's unread replies ("· N new" on its link) follow what's read, as the web's
        void $messagesRead;
        const live = conversationContext({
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
            revealed: (messageId) => revealed.has(messageId),
            claimant,
            tokens: $cryptoLookup,
            rates: () => exchangeRatesLookupStore.value,
            face: (userId) => AVATAR_GRADIENTS[senderColor(userId)],
            // the replies link under a message, which pushes its thread (none inside the thread:
            // threadLink)
            threads: true,
            locale: $locale ?? "en",
            undeleting: (messageId) => $undeletingMessagesStore.has(messageId),
            // a revealed deleted message's deletion, as the server has it
            deletion: (messageId) =>
                revealedDeletion(
                    revealedDeletionsStore.get(messageId),
                    inThread ? serverThreadEventsStore.value : serverEventsStore.value,
                    messageId,
                ),
            // Twitch doesn't play in the native apps: its links open Twitch
            twitchParent: undefined,
            proposalTopics: $proposalTopicsStore,
            proposalVotes: $proposalVotesStore,
            bridgedUsers: $bridgedUsersStore,
            // read here, so collapsing or expanding a proposal (the same filters, changed) redoes
            // the rows it concerns, as the web's
            proposalFilters: $filteredProposalsStore,
            bridgeAvatarsUrl,
            // a daily puzzle result's card, with Play for today's puzzle of its game while the
            // reader hasn't solved it and CHIT is on (N11, as the web's)
            dailyResult: (content) => ({
                verification: resultVerifier.verification(content),
                drawable: dailyPuzzleGame(content.gameId) !== undefined,
                offersPlay: cardOffersPlayWith($dailyPuzzleStore, content, $disableChit),
            }),
        });
        // the chat's webhooks and details go with the selection
        return heldCtx.of(selected, live) ?? live;
    });

    const level = $derived(chat?.kind === "channel" ? "channel" : "group");
    const eventCtx = $derived.by((): EventTextContext => {
        const users = $allUsersStore;
        return {
            formatter: $_,
            me,
            users,
            displayName: (userId, kind) => buildDisplayName(users, userId, kind),
            level,
            canInvite: chat !== undefined && client.canInviteUsers(chat.id),
            botName: (botId) => botState.externalBots.get(botId)?.name,
        };
    });

    // ---- the header

    const them = $derived(
        chat?.kind === "direct_chat" ? $allUsersStore.get(chat.them.userId) : undefined,
    );
    const title = $derived(
        chat === undefined
            ? ""
            : chat.kind === "direct_chat"
              ? client.displayName(them)
              : chat.name,
    );
    // a DM whose other user is still being fetched: the name and picture shimmer until they arrive
    const titleLoading = $derived(
        chat?.kind === "direct_chat" &&
            userLoading(chat.them.userId, $allUsersStore, $usersLoadingStore),
    );
    const favourite = $derived(chat !== undefined && $favouritesStore.has(chat.id));
    const readonly = $derived(chat !== undefined && client.isChatReadOnly(chat.id));

    // people's badges after their names, each the same object while it's the same, so a user update
    // elsewhere doesn't redo the header or a message: a DM's other user's in the header, and a
    // sender's in a group or channel (a DM's messages show no names)
    const keepBadges = badgeKeeper();
    const themBadges = $derived(
        them === undefined ? null : keepBadges(them.userId, badgeData(them, $disableChit)),
    );
    const senderBadges = $derived.by(() => {
        const users = $allUsersStore;
        const chitOff = $disableChit;
        return (userId: string) => keepBadges(userId, badgeData(users.get(userId), chitOff));
    });

    const verified = $derived(chat?.kind === "group_chat" && chat.verified);

    // a DM: when they were last online (a suspended account says so; a bot, nothing)
    const dmLine = new LastOnline(client, {
        userId: () => (chat?.kind === "direct_chat" ? chat.them.userId : undefined),
        user: () => them,
        now: () => $now,
        formatter: () => $_,
    });

    const sub = $derived.by(() => {
        if (chat === undefined) return "";
        if (chat.kind !== "direct_chat") {
            const members = $_("native.conversation.members", {
                values: {
                    visibility: $_(chat.public ? "access.public" : "access.private"),
                    count: chat.memberCount,
                },
            });
            return underCommunity(
                favouriteCommunity(chat, screen.route.scope, {
                    get: (id) => $communitiesStore.get(id),
                }),
                members,
            );
        }
        return dmLine.text;
    });

    // the chat's own picture over its swatch, as its chat list row has it
    const headerAvatar = $derived(
        chat === undefined
            ? undefined
            : chatHeaderAvatar(client, chat, $allUsersStore, $selectedCommunitySummaryStore),
    );

    // ---- calls (N14): the header's buttons, the live call's Join or Leave, an ended call's Call
    // back. The app's one call (CallHost) takes them.

    // the user's own call, when it's in this chat
    const ownCall = $derived(
        chat !== undefined &&
            $activeVideoCall !== undefined &&
            chatIdentifiersEqual($activeVideoCall.chatId, chat.id)
            ? $activeVideoCall
            : undefined,
    );

    const callButtons = $derived(
        chat === undefined || readonly
            ? []
            : headerCallButtons({
                  canStart:
                      !(chat.kind === "direct_chat" && $blockedUsersStore.has(chat.them.userId)) &&
                      client.canStartVideoCalls(chat.id),
                  isPublic: !client.isChatPrivate(chat),
                  chatCall: chat.videoCallInProgress?.callType,
                  ownCall: ownCall?.callType,
                  // iOS can watch a broadcast but not start one yet (#10445)
                  canStartBroadcast: !isIosTauriApp(),
              }),
    );
    const headerActions = $derived(
        callButtons.map((button) => ({
            icon: button.icon,
            label: $_(button.label),
            onClick: () => pressHeaderCall(button.request),
            live: button.live,
        })),
    );
    // the scroll-to-the-latest button shows the call too, green as the header's (plan 04)
    const latestCall = $derived(latestShowsCall(callButtons));

    function pressHeaderCall(request: HeaderCallButton["request"]) {
        if (chat === undefined) return;
        if (request === "return") activeVideoCall.setView("default");
        else publish("startVideoCall", { chatId: chat.id, ...request });
    }

    // Join, or Leave while the user is in it; Call back joins the call going on if there is one
    function pressCall(action: "join" | "call_back", content: Pick<VideoCallContent, "callType">) {
        if (chat === undefined) return;
        if (action === "join" && ownCall !== undefined) {
            activeVideoCall.setView("default");
            return;
        }
        publish("startVideoCall", {
            chatId: chat.id,
            ...callRequest(action, content, chat.videoCallInProgress !== undefined),
        });
    }

    function openDetails() {
        if (chat !== undefined) context.push({ kind: "chat_details", chatId: chat.id });
    }

    // ---- the header's menu

    let menuAnchor = $state<HTMLElement | null>(null);
    useOverlay(
        overlays,
        () => menuAnchor !== null,
        () => (menuAnchor = null),
    );

    const isBot = $derived(them?.kind === "bot");

    // a DM with a bot not installed for the user asks which permissions to give it, once each time
    // it's opened, as the web does: it can't take their messages until then. Left uninstalled, the
    // DM goes too
    const botToInstall = $derived(
        $chatsInitialisedStore
            ? uninstalledDirectBot(chat, botState.externalBots, $directChatBotsStore)
            : undefined,
    );
    const installedBot = $derived(
        installedDirectBot(chat, botState.externalBots, $directChatBotsStore),
    );
    const installPrompt = new DirectBotInstallPrompt();
    $effect(() => {
        if (inThread || !context.onTop()) return;
        const bot = botToInstall;
        if (installPrompt.turnedDown(chatKey, bot) && bot !== undefined) {
            untrack(() => {
                client.turnDownDirectBot(bot.id);
                context.back?.();
            });
            return;
        }
        installPrompt.update(
            client,
            // not over a screen the user has gone to meanwhile
            () => ({ chat: context.onTop() ? chatKey : undefined, bot: botToInstall }),
            openBot,
        );
    });

    function openBot(bot: ExternalBot): Promise<boolean> {
        return context.push({ kind: "bot", location: { kind: "direct_chat", userId: me }, bot });
    }
    const menuActions = $derived(
        chat === undefined
            ? []
            : chatMenuActions(chat, {
                  canLeave: chat.kind !== "direct_chat" && client.canLeaveGroup(chat.id),
                  blocked: chat.kind === "direct_chat" && $blockedUsersStore.has(chat.them.userId),
                  isBot,
                  bot: directBotStatus(chat, botState.externalBots, $directChatBotsStore),
              }),
    );

    // the chat's disappearing messages, one setting with the details' switch (native plan 04, 10):
    // both a ChatDisappearing, going back to the same length when switched on again; for those who
    // may set them (not in a DM with a bot, a deleted user or someone blocked)
    const disappear = new ChatDisappearing(
        untrack(() => screen.route.chatId),
        () => chat?.eventsTTL,
        (setting) =>
            chat === undefined
                ? Promise.reject(new Error("no chat"))
                : setChatDisappearing(client, chat, setting),
    );
    $effect.pre(() => {
        void chat?.eventsTTL;
        untrack(() => disappear.sync());
    });
    const disappearing = $derived(
        chat !== undefined &&
            canSetDisappearing(
                client,
                chat,
                chat.kind === "channel" ? $selectedCommunitySummaryStore : undefined,
                $anonUserStore,
                {
                    user: them,
                    blocked:
                        chat.kind === "direct_chat" && $blockedUsersStore.has(chat.them.userId),
                },
            )
            ? disappear.current
            : undefined,
    );

    const menuItems = $derived(
        chat === undefined
            ? []
            : headerMenuItems(
                  {
                      kind:
                          chat.kind === "direct_chat"
                              ? "user"
                              : chat.kind === "group_chat"
                                ? "group"
                                : "channel",
                      muted: chat.membership.notificationsMuted,
                      favourite,
                      isBot,
                      previewing: claimant.previewingOrLapsed,
                      actions: menuActions,
                      moderation: moderatorChatActions(chat, {
                          platformModerator: $platformModeratorStore,
                          themSuspended: them?.suspended ?? false,
                          isBot,
                      }),
                      disappearing,
                      proposals: hasProposals(chat),
                      makeProposal: makeProposalTo(client, chat) !== undefined,
                  },
                  menuLabel,
                  {
                      off: $_("native.you.off"),
                      duration: (id) => durationLabel(id, (key, values) => $_(key, { values })),
                  },
              ),
    );

    // a pick from the disappearing submenu: Off or a length
    async function setDisappearing(id: string) {
        const setting = disappearing === undefined ? undefined : disappearingPick(id, disappearing);
        if (setting === undefined) return;
        if (!(await disappear.set(setting.on, setting.after))) {
            context.toast($_("native.details.saveFailed"));
        }
    }

    function menuLabel(id: HeaderMenuAction): string {
        switch (id) {
            case "details":
                return $_(
                    chat?.kind === "direct_chat"
                        ? "native.conversation.menu.contactDetails"
                        : chat?.kind === "channel"
                          ? "native.conversation.menu.channelDetails"
                          : "native.conversation.menu.groupDetails",
                );
            case "leave":
                return $_(
                    chat?.kind === "channel"
                        ? "native.conversation.menu.leaveChannel"
                        : "native.conversation.menu.leaveGroup",
                );
            case "block":
                return $_("native.conversation.menu.block", {
                    values: { name: title },
                });
            case "disappearing":
                return $_("native.details.disappearing");
            case "proposal_filters":
                return $_("proposal.filter");
            case "make_proposal":
                return $_("proposal.makeProposal");
            case "bot_permissions":
                return $_("bots.manage.review");
            case "remove_bot":
                return $_("bots.manage.remove");
            case "freeze":
            case "unfreeze":
            case "suspend":
            case "unsuspend":
                return interpolateNewUi($_, moderatorChatActionLabel(id));
            default:
                return $_(`native.conversation.menu.${id}`);
        }
    }

    function onMenu(id: string) {
        const current = chat;
        if (current === undefined) return;
        if (isDisappearingItem(id)) {
            void setDisappearing(id);
            return;
        }
        switch (id) {
            case "search":
                openSearch("");
                break;
            case "details":
                openDetails();
                break;
            case "proposal_filters":
                void context.push({ kind: "proposal_filters" });
                break;
            case "mute":
            case "unmute": {
                const muting = id === "mute";
                void muteWithToast(
                    client,
                    context,
                    current.id,
                    muting,
                    $_(muting ? "native.chats.toast.muted" : "native.chats.toast.unmuted"),
                    $_,
                );
                break;
            }
            case "favourite":
            case "unfavourite": {
                const adding = id === "favourite";
                void favouriteWithToast(
                    client,
                    context,
                    current.id,
                    adding,
                    $_(
                        adding
                            ? "native.chats.toast.favourited"
                            : "native.chats.toast.unfavourited",
                    ),
                );
                break;
            }
            case "leave":
                if (current.kind !== "direct_chat") {
                    leaveOrDelete(
                        current,
                        { kind: "leave", chatId: current.id },
                        $_("native.chats.toast.left", { values: { name: title } }),
                    );
                }
                break;
            case "delete":
                if (current.kind === "direct_chat") {
                    leaveOrDelete(
                        current,
                        { kind: "delete_direct_chat", chatId: current.id, blockUser: false },
                        $_("native.chats.toast.deleted"),
                    );
                }
                break;
            case "make_proposal": {
                const nervousSystem = makeProposalTo(client, current);
                if (current.kind !== "direct_chat" && nervousSystem !== undefined) {
                    context.push({ kind: "make_proposal", chat: current, nervousSystem });
                }
                break;
            }
            case "bot_permissions":
                if (installedBot !== undefined) void openBot(installedBot);
                break;
            case "remove_bot":
                if (installedBot !== undefined) {
                    const bot = installedBot;
                    context.back?.();
                    removeDirectBotWithUndo(client, context, bot, $_);
                }
                break;
            case "block":
            case "unblock":
                if (current.kind === "direct_chat") {
                    const blocking = id === "block";
                    // the user as their @username, else the chat's name
                    const name = them?.username ? `@${them.username}` : title;
                    const words = (key: string) =>
                        $_(`native.conversation.toast.${key}`, { values: { name } });
                    void blockWithToast(
                        (userId, blocked) => client.setBlockedInDirectChat(userId, blocked),
                        context,
                        current.them.userId,
                        blocking,
                        {
                        blocking: words("blocking"),
                        blocked: words("blocked"),
                        unblocking: words("unblocking"),
                        unblocked: words("unblocked"),
                    });
                }
                break;
            // a platform moderator's (#11014): freezing asks first (FreezeSheet), unfreezing goes
            // ahead in a pending toast; suspending asks for a reason (SuspendSheet), un-suspending
            // goes ahead
            case "freeze":
            case "unfreeze":
                if (current.kind === "group_chat") {
                    const picked = freezeItem(
                        client,
                        freezeTarget(current.id),
                        current.name,
                        id === "freeze",
                    );
                    if (picked.kind === "confirm") {
                        freezing = { target: picked.target, name: current.name };
                    } else {
                        void runInPendingToast(context, picked.action, $_);
                    }
                }
                break;
            case "suspend":
                if (current.kind === "direct_chat") suspending = current.them.userId;
                break;
            case "unsuspend":
                if (current.kind === "direct_chat") liftSuspension(current.them.userId);
                break;
        }
    }

    // ---- a platform moderator's sheets: freezing a group, suspending someone (from the menu or
    // a sender's profile), and a moderation report card's media review, access log and filing

    let freezing = $state<FreezeRequest>();
    useOverlay(
        overlays,
        () => freezing !== undefined,
        () => (freezing = undefined),
    );
    let suspending = $state<string>();
    useOverlay(
        overlays,
        () => suspending !== undefined,
        () => (suspending = undefined),
    );
    let reportSheet = $state<ReportCardDialog>();
    useOverlay(
        overlays,
        () => reportSheet !== undefined,
        () => (reportSheet = undefined),
    );

    function liftSuspension(userId: string) {
        void runInPendingToast(context, unsuspend(client, userId, allUsersStore.value), $_);
    }

    // leaving or deleting goes back to the list, where the chat has gone, with Undo
    function leaveOrDelete(current: ChatSummary, action: LeaveOrDelete, message: string) {
        context.back?.();
        removeWithUndo(client, context, chatIdentifierToString(current.id), action, message);
    }

    // ---- search in the chat (logic/conversation/chatSearch): the header becomes a search bar;
    // the match shown is kept marked (ChatEventList's focus) and scrolled to

    let searchOpen = $state(false);
    let searchAsked = $state(0);
    let query = $state("");
    let list: ChatEventList | null | undefined = $state();

    const search = new ChatSearch({
        search: async (term, mentions) => {
            const current = chat;
            if (current === undefined) return undefined;
            const response = await client.searchChat(current.id, term, mentions, 200);
            return response.kind === "success" ? response.matches : undefined;
        },
        get group() {
            return chat !== undefined && chat.kind !== "direct_chat";
        },
        lookup: (name) => {
            const found = client.lookupUserForMention(name, true);
            return found === undefined ? undefined : (client.userOrUserGroupId(found) ?? "");
        },
        onGoTo: (index) => {
            const current = chat;
            if (current !== undefined) {
                void list?.scrollToMessageIndex({ chatId: current.id }, index, index >= 0);
            }
        },
    });
    onDestroy(() => search.dispose());

    useOverlay(
        overlays,
        () => searchOpen,
        () => closeSearch(),
    );

    function openSearch(words: string) {
        if (searchOpen) closeSearch();
        query = words;
        searchOpen = true;
        searchAsked += 1;
        slot.close();
        if (words !== "") void search.search(words);
    }

    // the details' Search tile goes back to here and opens it (N6). The route's chat is the
    // screen's for its life: another chat is another screen
    // (the conversation's; a thread's screen over it has no search). Once it's mounted, as a search
    // waiting for it (searchOnceOpen) opens straight away
    if (!inThread) {
        onMount(() =>
            onSearchRequest(
                untrack(() => chatIdentifierToString(screen.route.chatId)),
                openSearch,
            ),
        );
    }

    // /search typed here opens the chat's search. A thread has none, so it goes back to the
    // conversation under it; opened from the list of threads it has none under it, and the
    // conversation opens
    $effect(() =>
        subscribe("searchChat", ([at, words]) => {
            if (!messageContextsEqual(at, where)) return;
            const chatKey = chatIdentifierToString(at.chatId);
            if (requestSearch(chatKey, words)) {
                if (inThread) context.back?.();
            } else {
                searchOnceOpen(chatKey, words);
                navigate(routeForChatIdentifier(screen.route.scope.kind, at.chatId));
            }
        }),
    );

    // back on a thread before that conversation was there to take it
    const onTop = $derived(context.onTop());
    $effect(() => {
        if (inThread && onTop) dropWaitingSearch();
    });

    function closeSearch() {
        searchOpen = false;
        query = "";
        search.dispose();
    }

    function onQuery(next: string) {
        query = next;
        search.typed(next);
    }

    const searchCount = $derived.by(() => {
        if (search.searching || query.trim().length === 0 || !search.searched(query)) return "";
        const total = search.matches.length;
        return total === 0
            ? $_("native.conversation.search.none")
            : $_("native.conversation.search.count", {
                  values: { current: search.current + 1, total },
              });
    });

    // ---- the pinned messages (native plan 04): the strip under the header while something is
    // pinned, going through them newest first (pinned.adapter), and the Pinned messages screen. The
    // pinned messages load as the shared PinnedMessages loads them (the web's and the old panels'),
    // marking new pins read: the strip shows them. Pins waiting out an unpin's Undo are left out

    const multiUserId = $derived(
        chat !== undefined && chat.kind !== "direct_chat" ? chat.id : undefined,
    );
    const pinnedLoader = new PinnedMessages(
        client,
        (): MultiUserChatIdentifier => {
            if (multiUserId === undefined) throw new Error("pinned messages are a group's");
            return multiUserId;
        },
        () => (chat !== undefined && chat.kind !== "direct_chat" ? chat.dateLastPinned : undefined),
    );
    // loaded again as the pins change, once the chat's details are in and as the chat changes (an
    // edit to a pin), not on every update to its details (sync follows only those)
    const pinsLoad = $derived(multiUserId !== undefined && selected && !inThread);
    $effect(() => {
        if (pinsLoad) void pinnedLoader.sync();
    });
    const pinHidden = (messageIndex: number) =>
        chatKey !== undefined && context.removals.has(unpinKey(chatKey, messageIndex));
    // a disappearing message goes from the strip as its time comes
    const unexpiredPins = new UnexpiredPins(pinnedLoader);
    // held while the screen slides out, as the chat is, so the strip doesn't go from under the header
    const heldPins = new HeldWhileLeaving<number[]>([]);
    const pinOrder = $derived(
        heldPins.of(
            selected,
            multiUserId === undefined
                ? []
                : stripOrder(
                      $selectedChatPinnedMessagesStore,
                      (index) => pinHidden(index) || unexpiredPins.gone(index),
                      $selectedChatPinnedMessageDetailsStore,
                  ),
        ),
    );
    // the pinned messages loaded, by index
    const pinnedEvents = $derived(
        new Map((pinnedLoader.found ?? []).flat().map((evt) => [evt.event.messageIndex, evt])),
    );
    // the pin the strip shows: the newest, until a tap moves it on
    let pinShown = $state<number>();
    const pinCurrent = $derived(stripCurrent(pinOrder, pinShown));
    const pinStrip = $derived.by(() => {
        if (pinCurrent === undefined) return undefined;
        const position = pinOrder.indexOf(pinCurrent);
        const total = pinOrder.length;
        const evt = pinnedEvents.get(pinCurrent);
        const users = $allUsersStore;
        // as the chat list previews a message: restricted content as such, the reader's translation
        const line =
            evt === undefined
                ? undefined
                : stripLine(evt.event, {
                      formatter: $_,
                      me,
                      displayName: (userId, kind) => buildDisplayName(users, userId, kind, false),
                      translations: $translationsStore,
                      contentText: (content) => client.getContentAsText($_, content),
                      bridgedUsers: $bridgedUsersStore,
                      users,
                  });
        return {
            bar: stripBar(total, position),
            title:
                total === 1
                    ? $_("native.conversation.pinned.strip")
                    : $_("native.conversation.pinned.stripOf", {
                          values: { current: position + 1, total },
                      }),
            line,
        };
    });

    // a tap on the strip: to its pin, marked a moment, and the strip moves on to the next older
    function tapStrip() {
        const at = pinCurrent;
        if (at === undefined) return;
        pinShown = nextPin(pinOrder, at);
        void goToMarked(at, PIN_MARK_MS);
    }

    function openPinned() {
        if (multiUserId !== undefined) {
            context.push({ kind: "pinned_messages", chatId: multiUserId });
        }
    }

    // a pin tapped on the Pinned messages screen comes back here, to its message; and the screen
    // shows the pinned messages loaded here, not fetching (and marking read) them again
    // (the conversation's: a thread's Jump to message comes here too)
    if (!inThread) {
        onDestroy(
            onJumpRequest(untrack(() => chatIdentifierToString(screen.route.chatId)), {
                jump: (index) => void goToMarked(index, PIN_MARK_MS),
                pinned: pinnedLoader,
            }),
        );
    }

    // ---- the live call: its item in the timeline (no strip under the header: the header's button
    // of its kind is green and joins it, native plan 09, 2026-11-10)

    const liveCall = $derived(chat?.videoCallInProgress);

    function liveSub(content: VideoCallContent, started: bigint): string {
        return $_("native.conversation.live.sub", {
            values: {
                elapsed: formatClock((callLength(content, started, $now500) ?? 0) / 1000),
                count: content.participants.length,
            },
        });
    }

    // ---- who is typing: a received-style bubble at the end of a DM, a strip resting on the
    // composer in a group or channel (kept while it fades out; typingPlacement)

    const typingAt = $derived(chat === undefined ? "strip" : typingPlacement(chat.kind, rootIndex));

    const typingNames = $derived(
        chat === undefined
            ? []
            : othersTyping($typersByContext.get(where), me, ctx.userName),
    );
    let stripNames = $state<string[]>([]);
    $effect(() => {
        if (typingNames.length > 0) stripNames = typingNames;
    });
    const typingText = $derived(
        stripNames.length === 0
            ? ""
            : $_("ui.typingIndicator.typing", {
                  values: {
                      count: stripNames.length,
                      name: stripNames[0],
                      second: stripNames[1] ?? "",
                  },
              }),
    );

    // ---- the composer (ConversationComposer) and the slot under it that the keyboard and its
    // panels share (KeyboardSlot): the keyboard's height is followed where it's reported (the apps)

    const slot = new KeyboardSlot(reportsKeyboard(tauriApp()), isTauriApp());
    $effect(() => slot.hold());
    $effect(() => {
        const height = softKeyboard.height;
        untrack(() => slot.keyboardReported(height));
    });
    // Android's back closes a panel before it leaves the chat, while the chat is on top (a builder
    // pushed over it leaves the panel open under it, as it was, for when it's back)
    let covered = $state(false);
    useOverlay(
        overlays,
        () => slot.panel !== undefined && !covered,
        () => slot.close(),
    );

    // whether a screen is pushed over this one: the shell makes the one under it inert
    function followCovered(el: HTMLElement) {
        const section = el.closest("section");
        if (section === null) return;
        const update = () => (covered = section.inert);
        update();
        const observer = new MutationObserver(update);
        observer.observe(section, { attributes: true, attributeFilter: ["inert"] });
        return () => observer.disconnect();
    }

    // ---- someone's profile sheet: a sender's name or avatar, or an @mention, tapped (their
    // `profile-clicked`, as the web's DialogHost listens for it; a bot's opens the bot's screen)

    let profile = $state<ProfilePerson>();
    useOverlay(
        overlays,
        () => profile !== undefined,
        () => (profile = undefined),
    );

    function profileClicks(el: HTMLElement) {
        const opened = (e: Event) => {
            const userId = (e as CustomEvent<ProfileLinkClickedEvent>).detail.userId;
            const bot = clickedBot(userId, chat, botState.externalBots);
            if (bot !== undefined) {
                context.push({ kind: "bot", ...bot });
                return;
            }
            const user = $allUsersStore.get(userId);
            if (!profileCardShows(user)) return;
            profile = { userId, name: ctx.userName(userId), isMe: userId === me };
        };
        el.addEventListener("profile-clicked", opened);
        return () => el.removeEventListener("profile-clicked", opened);
    }

    function messageThem(userId: string) {
        profile = undefined;
        navigate(
            chatWithRoute({ kind: "direct_chat", userId }, $chatSummariesListStore, $chatListScopeStore),
        );
    }

    // the sheet's Block and Unblock, where it was opened (the group, or a channel's community), with
    // Undo, as the members list's
    function blockFromSheet(person: ProfilePerson, blocking: boolean, where: BlockContext) {
        profile = undefined;
        if (chat === undefined) return;
        blockFromProfile(
            client,
            context,
            memberRemovalKey(chatIdentifierToString(chat.id), person.userId),
            person.userId,
            blocking,
            where,
            $_(
                blocking
                    ? "native.conversation.toast.blocked"
                    : "native.details.members.unblockedRejoin",
                { values: { name: person.name } },
            ),
        );
    }

    // a tap on the messages leaves the keyboard (and a panel) as it is: the composer's field, or
    // the emoji search, keeps the focus
    function keepFocus(e: MouseEvent) {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && footer?.contains(focused)) e.preventDefault();
    }
    const os = document.documentElement.dataset.os === "android" ? "android" : "ios";

    // a toast sits above the composer however tall it is (a reply, a panel, the keyboard), or,
    // while a panel shows its own footer at the bottom (Recents' "Attach N"), above that
    let footer = $state<HTMLElement | null>();
    let footerHeight = $state<number>();
    let toastFloor = $state<number>();
    $effect(() => {
        // null once the composer has gone (bind:this), while the search is open
        const el = footer;
        if (el == null) return;
        const observer = new ResizeObserver(() => (footerHeight = el.offsetHeight));
        observer.observe(el);
        return () => {
            observer.disconnect();
            footerHeight = undefined;
        };
    });
    // the shell takes it while this screen is on top (ScreenContext.toastFloor)
    $effect(() => {
        context.toastFloor(toastFloor ?? footerHeight);
    });
    $effect(() => () => context.toastFloor(undefined));

    function jumpTo(index: number) {
        if (chat !== undefined) void list?.scrollToMessageIndex(where, index, false);
    }

    // a builder (N9's screens) is pushed over the chat
    function build(builder: ComposerBuilder, start: BuilderStart = {}) {
        // only a Diamond member makes a swap offer: anyone else gets Diamond
        if (builder === "swap" && swapOfferStep($isDiamondStore, true) === "upgrade") {
            context.push(DIAMOND_SCREEN);
            return;
        }
        if (chat !== undefined) {
            context.push({ kind: "builder", builder, messageContext: where, ...start });
        }
    }

    // ---- the timeline

    // a group or channel whose own settings hide its messages from non-members, or a channel of a
    // previewed community that is private or has a payment gate, shows none until joined, other
    // gates aside (logic/join); the join bar shows either way. The channel's own community, not
    // the selected one: a chat held while leaving outlives its selection
    const hiddenNotice = $derived(
        chat === undefined || chat.kind === "direct_chat" || inThread
            ? undefined
            : hiddenMessagesNotice(
                  client,
                  chat,
                  chat.kind === "channel"
                      ? $communitiesStore.get({
                            kind: "community",
                            communityId: chat.id.communityId,
                        })
                      : undefined,
              ),
    );
    const privatePreview = $derived(hiddenNotice !== undefined);

    // a channel with an external URL shows that site in place of its messages (not in a thread)
    const external = $derived(
        chat === undefined || inThread
            ? undefined
            : externalContentView(
                  chat,
                  client.isChatOrCommunityFrozen(chat, $selectedCommunitySummaryStore),
              ),
    );

    const grouper = new TimelineGrouper();
    const flattener = new TimelineFlattener();
    const heldItems = new HeldWhileLeaving<FlatChatItem[]>([]);
    // a thread's: its replies alone, under the panel's card of its root
    const allEvents = $derived(
        inThread ? threadReplyEvents(root, $threadEventsStore) : $eventsStore,
    );
    // a disappearing message goes as its time comes, a tick of the clock, unless it was never sent
    // (the failed and unconfirmed messages are inputs of the events' stores)
    const events = $derived(
        unexpired(
            allEvents,
            clock.now,
            (id) => localUpdates.isFailed(where, id) || localUpdates.isPendingAcceptance(where, id),
        ),
    );
    // a proposals chat's collapsed proposals run together, and each open one stands alone, as the
    // web's: grouped again as its filters change
    const groupInner = $derived.by(() => {
        const filters = $filteredProposalsStore;
        return !inThread && hasProposals(chat) ? groupProposals(filters) : undefined;
    });
    const items = $derived.by((): FlatChatItem[] => {
        if (!onScreen || chat === undefined) return heldItems.of(false, []);
        const timeline = grouper.group(
            events,
            me,
            chat.kind === "channel" && chat.public,
            $selectedChatExpandedDeletedMessageStore,
            groupInner,
            true,
        );
        return heldItems.of(true, flattener.flatten(timeline));
    });
    // the ranges of events loaded, which the list splits its items by: held with them
    const heldLoaded = new HeldWhileLeaving($eventIndexesLoadedStore);
    const loaded = $derived(heldLoaded.of(selected, $eventIndexesLoadedStore));

    // the unread divider stays above the first message unread when the chat opened, until every
    // message from there on has been read: then it lingers a moment and fades (FirstUnread.seen)
    const firstUnreadMarker = new FirstUnread();
    let dividerSeen = $state(0);
    let dividerFading = $state(false);
    const firstUnread = $derived.by(() => {
        void dividerSeen;
        const current = chat;
        // a thread has none, as in the old trees and the web
        if (current === undefined || inThread) return undefined;
        return firstUnreadMarker.of(current.id, () =>
            untrack(() =>
                firstUnreadOnOpen(current, (chatId, latest) =>
                    messagesRead.getFirstUnreadMessageIndex(chatId, latest),
                ),
            ),
        );
    });

    const unreadLeft = $derived.by(() => {
        // follows the read state as messages are read
        void $messagesRead;
        if (chat === undefined) return 0;
        return messagesRead.unreadMessageCount(chat.id, chat.latestMessage?.event.messageIndex);
    });

    // the chat's first mention of the reader they haven't read, which the @ button goes to (the
    // web's): again as messages are read, so it goes once that one is
    const firstUnreadMention = $derived.by(() => {
        void $messagesRead;
        if (chat === undefined) return undefined;
        return findFirstUnreadMention(client, chat, { inThread, readonly });
    });
    $effect(() => {
        const current = chat;
        if (current === undefined) return;
        if (!FirstUnread.readThrough(firstUnread, selected, () => unreadLeft)) return;
        const fade = setTimeout(() => (dividerFading = true), UNREAD_DIVIDER_LINGER_MS);
        const gone = setTimeout(() => {
            firstUnreadMarker.seen(current.id);
            dividerFading = false;
            dividerSeen += 1;
        }, UNREAD_DIVIDER_LINGER_MS + UNREAD_DIVIDER_FADE_MS);
        // stopped part way (the chat deselected as it fades): back in full, to linger again
        return () => {
            clearTimeout(fade);
            clearTimeout(gone);
            dividerFading = false;
        };
    });

    // a chat opened with unread messages opens at the first of them, as the old UI's: the client
    // loads them as it selects the chat, which happens before this list is there to hear it
    // (OpenAtUnread), so the list is sent there once that message is in
    const openAtUnread = new OpenAtUnread();
    $effect(() => {
        const current = list;
        const here = chat;
        if (current == null || here === undefined || !selected || inThread) return;
        const shown = items;
        const to = openAtUnread.next(here.id, firstUnread, $messageIndexStore, (index) =>
            shown.some(
                (item) =>
                    item.kind === "event" &&
                    item.event.event.kind === "message" &&
                    item.event.event.messageIndex === index,
            ),
        );
        if (to !== undefined) {
            untrack(() => void current.scrollToMessageIndex({ chatId: here.id }, to, false));
        }
    });

    // a new chat's list starts uninitialised, as the old UI's did, unless it has nothing to load
    let initialised = $state(false);
    // a small spinner at the top of the list (never one in the middle of the screen) while its
    // first messages are on their way (not in the cache); in its place while the chat is selected
    const waiting = $derived(listWaiting({ initialised, items: items.length }));
    let initialisedFor: string | undefined;
    $effect.pre(() => {
        const key = chatKey;
        if (key === initialisedFor) return;
        initialisedFor = key;
        initialised = untrack(
            () => !inThread && chat !== undefined && chat.latestEventIndex <= 0,
        );
    });

    // the route's message (a deep link): gone to when it changes, and when the chat does. A
    // thread's own (`/:rootIndex/:threadIndex`) is loaded by the client as it opens the thread
    const messageLink = new MessageLink();
    $effect(() => {
        if (inThread) return;
        const idx = $messageIndexStore;
        const chatId = $selectedChatIdStore;
        const current = list;
        if (current == null || !chatIdentifiersEqual(chatId, screen.route.chatId)) return;
        const to = messageLink.next(chatId, idx, $chatsInitialisedStore);
        if (chatId !== undefined && to !== undefined) {
            untrack(() => current.scrollToMessageIndex({ chatId }, to, false));
        }
    });

    function status(evt: EventWrapper<Message>, args: ChatEventListArgs, failed: boolean) {
        return messageStatus({
            failed,
            // waiting for the connection: sending, with no Retry, until it goes (#10591)
            queued: failed && queuedMessage($queuedMessagesStore, evt.event.messageId),
            accepted: args.isAccepted($unconfirmedStore, evt),
            readByThem:
                chat !== undefined &&
                messageReadByThem(chat, evt.event, $unconfirmedReadByThem),
        });
    }

    // rows kept per event (RowCache), and their messages with them, so user and other chat
    // updates don't redo every bubble; started again for a new chat, wording or day
    const rows = new RowCache();
    // a thread's list shows a spinner until its replies start to come in, as the old one did
    const threadLoading = $derived(
        inThread &&
            threadWaiting({
                initialised,
                replies: $threadEventsStore.length,
                exists: root?.event.thread !== undefined,
            }),
    );
    const groupMessages = new WeakMap<MessageRow, { offers: string; messages: GroupMessage[] }>();
    $effect.pre(() => {
        void chatKey;
        void $_;
        void day;
        void $lowBandwidth;
        void $cryptoLookup;
        void ratesLoaded;
        void claimant;
        rows.clear();
    });

    // the day of the messages at the top of the list, pinned there while it scrolls through that
    // day (the list says which: VirtualChatList's sticky date), as the old app's; the day's own pill
    // takes over as it passes under it. Where it sits is core/stickyDateTop's, as the web's: again
    // whenever what's above the list changes (the search bar, the pinned strip)
    let stickyTop = $state<number>();
    let stickyDate = $state<bigint>();

    function dateLabel(timestamp: bigint): string {
        void day;
        return client.formatMessageDate(timestamp, $_("today"), $_("yesterday"));
    }

    // what a message offers (messageOffer), which says what its swipes and Retry do; a deleted
    // message's placeholder offers no swipes or reactions, and a menu only with Reveal, where it's
    // offered (a deletion of your own: nativeMessageOffer); a tap shows who deleted it and when
    function offeredFor(
        current: ChatSummary,
        evt: EventWrapper<Message>,
        failed: boolean,
        confirmed: boolean,
    ): MessageOffer {
        const offered = messageOffer(client, current, evt, {
            me,
            bridgedUsers: $bridgedUsersStore,
            failed,
            queued: $queuedMessagesStore,
            confirmed,
            readonly,
            // the native tree has no guest pass yet (10a is the web's)
            guest: false,
            collapsed: isCollapsedProposal(evt.event, $filteredProposalsStore),
            // a pin waiting out its unpin's Undo offers Pin again (rather than an Unpin twice)
            pinned: { has: (index) => $selectedChatPinnedMessagesStore.has(index) && !pinHidden(index) },
            translated: $translationsStore,
            undeleting: $undeletingMessagesStore,
            blocked: $selectedChatBlockedUsersStore,
            tipsEnabled: !disableTipsFeature,
            tipRecipient: tipTo(evt.event),
            // in a thread, its root can't be edited or replied to there, and nothing is pinned
            thread: root === undefined ? undefined : { root: root.event, following },
        });
        return nativeMessageOffer(offered, evt.event.content);
    }

    // who a tip on the message goes to, as the web's: its sender, unless a bot, or for a relayed
    // message whoever linked its account, if they're a member (of those held)
    function tipTo(msg: Message): string | undefined {
        return tipRecipient(
            msg,
            $allUsersStore.get(msg.sender),
            $bridgedUsersStore,
            (userId) => $selectedChatMembersStore.has(userId),
        );
    }

    type RowOffers = {
        menu: boolean;
        swipes: ReturnType<typeof nativeMessageSwipes>;
        retry: (() => void) | undefined;
    };

    function rowOffers(evt: EventWrapper<Message>, offered: MessageOffer): RowOffers {
        return {
            menu: offered.menu,
            swipes: nativeMessageSwipes(evt.event.sender === me, offered.actions),
            retry: offered.actions.has("retry") ? () => retry(evt) : undefined,
        };
    }

    // a daily puzzle result card's numbers, checked against the results index once it shows, as
    // the web's
    // svelte-ignore state_referenced_locally
    const resultVerifier = new DailyResultVerifier(client);

    function messagesFor(
        row: MessageRow,
        withBody: boolean,
        body: import("svelte").Snippet,
        evt: EventWrapper<Message>,
        offers: RowOffers,
        preview: import("svelte").Snippet,
        caption: import("svelte").Snippet,
        removal: import("svelte").Snippet | undefined,
    ): GroupMessage[] {
        const key = `${offers.menu}|${offers.swipes.left}|${offers.retry !== undefined}`;
        const kept = groupMessages.get(row);
        if (kept?.offers === key) return kept.messages;
        // a daily puzzle result with its grid, as the web's
        const message = withResultPreview(
            withBody
                ? ({ ...row.message, body } as GroupMessage)
                : withHandlers(row, evt.event, handlers, $cryptoLookup),
            preview,
            drawsResultGrid(evt.event.content),
        );
        // kept between renders, so composed without reading a voice message's live fields
        const quoted =
            chat === undefined
                ? undefined
                : quoteTarget(evt.event, chat.id, $chatListScopeStore.kind, rootIndex);
        const messages = [
            withFields(message, {
                ...previewRemoval(evt),
                ...retryFor(row.message, offers.retry),
                ...threadLink(evt),
                ...quoteFor(quoted, goToQuote),
                ...(captionMarkdown(evt.event.content) === undefined
                    ? {}
                    : { captionBody: caption }),
                ...(removal === undefined ? {} : { deletedBody: removal }),
                ...(chat === undefined
                    ? {}
                    : linkedFor(
                          evt.event,
                          chat.id,
                          $chatListScopeStore.kind,
                          rootIndex,
                          goToQuote,
                      )),
                menu: offers.menu,
                swipeLeft: offers.swipes.left,
            }),
        ];
        groupMessages.set(row, { offers: key, messages });
        return messages;
    }

    // a message's "N replies" pushes its thread; inside the thread its root shows none (the old
    // trees' `canReplyInThread`)
    function threadLink(evt: EventWrapper<Message>): Partial<GroupMessage> {
        if (inThread) return { threadCount: 0 };
        const index = evt.event.messageIndex;
        return { onOpenThread: () => openThread(index) };
    }

    // a thread is pushed over the conversation at its root's own URL (`?open=true`), keeping the
    // list of threads it was opened from (`?threads`); Reply in thread starts one this way too
    function openThread(index: number) {
        if (chat === undefined) return;
        navigate(threadOpenPath(screen.route.scope.kind, chat.id, index, location.search));
    }

    // ---- what's done with a message

    // its long-press menu (MessageActions), and what that opens
    let messageActions: MessageActions | null | undefined = $state();

    // the keyboard goes down as the menu opens (Android's long-press takes the focus off the text
    // box, and the menu takes it): with the composer's keyboard up, its space is kept
    // (KeyboardSlot's holdForMenu), so the chat doesn't move under the menu's copy of the message;
    // once the menu (and what it opened) has closed, the text box is focused again and the
    // keyboard comes back up into it, or, on another screen, it's let go. The search in the chat
    // has no composer: its field's keyboard isn't held
    function openMessageMenu(
        evt: EventWrapper<Message>,
        el: HTMLElement | undefined,
        offered: MessageOffer,
        failed: boolean,
        side: "received" | "sent",
    ) {
        if (messageActions?.open(evt, el, offered, failed, side, rowWhere(evt)) === true) {
            slot.holdForMenu(!searchOpen);
        }
    }

    // the sender takes a link's preview off their own text message, once they've confirmed it
    function previewRemoval(evt: EventWrapper<Message>) {
        const msg = evt.event;
        if (!canRemovePreviews(msg, me)) return {};
        return {
            onRemovePreview: (index: number) => {
                const url = previewLink(msg, index);
                if (url !== undefined) messageActions?.removePreview(evt, url, rowWhere(evt));
            },
        };
    }

    const QUOTED_MARK_MS = 1600;
    // a pin gone to, from the strip or the Pinned messages screen (04: "~1.8s")
    const PIN_MARK_MS = 1800;

    // a message gone to (a reply's quote, a pin): loaded first if it's outside what's loaded, then
    // tinted in the accent for a moment once it's there
    let quotedIndex = $state<number>();
    let quotedTimer: ReturnType<typeof setTimeout> | undefined;
    onDestroy(() => clearTimeout(quotedTimer));

    async function goToMarked(messageIndex: number, markMs: number) {
        if (chat === undefined || list == null) return;
        await list.scrollToMessageIndex(where, messageIndex, false);
        clearTimeout(quotedTimer);
        quotedIndex = messageIndex;
        quotedTimer = setTimeout(() => (quotedIndex = undefined), markMs);
    }

    // a reply's quote or a linked message, tapped: its message in this chat, or the chat or thread
    // it's from, as a link to it would go there
    async function goToQuote(target: QuoteTarget) {
        if (target.kind === "elsewhere") {
            navigate(target.url);
            return;
        }
        await goToMarked(target.messageIndex, QUOTED_MARK_MS);
    }

    // each where the message is (rowWhere): a thread's replies in the thread
    function reply(evt: EventWrapper<Message>) {
        if (chat !== undefined) replyToMessage(rowWhere(evt), evt, $allUsersStore);
    }

    function edit(evt: EventWrapper<Message>) {
        if (chat !== undefined) editMessage(rowWhere(evt), evt, $allUsersStore);
    }

    function retry(evt: EventWrapper<Message>) {
        if (chat !== undefined) void client.retrySendMessage(rowWhere(evt), evt, "prompt");
    }

    function react(evt: EventWrapper<Message>, emoji: string) {
        if (chat !== undefined) void toggleReaction(client, rowWhere(evt), evt.event, emoji);
    }

    // the message replied to or edited (the chat's or thread's draft, which the composer shows),
    // marked
    const draft = $derived(
        inThread ? $selectedThreadDraftMessageStore : $selectedChatDraftMessageStore,
    );
    const composingId = $derived(
        draft?.editingEvent?.event.messageId ?? draft?.replyingTo?.messageId,
    );

    function openMedia(msg: Message) {
        if (!isMedia(msg.content)) return;
        if (mediaHeld(msg.content, msg.messageId, ctx.media)) {
            // the first tap shows it in the bubble; the next opens it
            revealed.add(msg.messageId);
            rows.clear();
            rowsVersion += 1;
        } else {
            // the list's message, or the thread's root (its card is above the replies)
            viewing =
                events.find(
                    (e): e is EventWrapper<Message> =>
                        isMessage(e) && e.event.messageId === msg.messageId,
                ) ?? (root?.event.messageId === msg.messageId ? root : undefined);
        }
    }

    // what the viewer offers on a message's media, as its menu does (messageOffer)
    function viewerActions(evt: EventWrapper<Message>): GalleryActions {
        if (chat === undefined) return {};
        const at = rowWhere(evt);
        const id = evt.event.messageId;
        const failed = localUpdates.isFailed(at, id);
        const offered = offeredFor(chat, evt, failed, !localUpdates.isUnconfirmed(at, id));
        return {
            reply: offered.actions.has("reply") ? () => reply(evt) : undefined,
            forward: offered.actions.has("forward")
                ? () => messageActions?.openForward(evt)
                : undefined,
            react: offered.react ? (emoji) => react(evt, emoji) : undefined,
        };
    }

    function download(content: FileContent) {
        const url = getProxyAdjustedBlobUrl(content.blobUrl);
        if (url !== undefined) void save({ url, name: content.name, mimeType: content.mimeType });
    }

    // a file, photo or video saved: in the apps on the phone (Photos or Files on iOS)
    async function save(file: SavableFile) {
        const native = client.isNativeApp();
        const outcome = await saveMessageFile(file, native);
        if (!native || outcome === "cancelled") return;
        context.toast(
            $_(
                outcome === "saved"
                    ? "native.conversation.save.saved"
                    : "native.conversation.save.failed",
            ),
        );
    }

    async function vote(msg: Message, content: PollContent, next: number[]) {
        if (chat === undefined) return;
        if ((await votePoll(client, chat, me, msg, content, next, rootIndex)) === "failed") {
            context.toast($_("poll.voteFailed"));
        }
    }

    // a public poll's who-voted list (never an anonymous poll's: pollVoters), as the votes are now,
    // as the web's
    let votesOf = $state.raw<OpenedMessage<PollContent>>();
    const pollVotes = $derived(
        votesOf === undefined
            ? undefined
            : pollVotesList(
                  contentNow(votesOf, events, root),
                  { me, sender: votesOf.sender },
                  $allUsersStore,
              ),
    );
    // its voters' users, loaded as it opens and as votes come in (a string, so that one who can't be
    // loaded isn't asked for again each time the users change)
    const votersMissing = $derived(pollVotes?.missing.join());
    $effect(() => {
        if (votersMissing) void client.getMissingUsers(votersMissing.split(","));
    });
    useOverlay(
        overlays,
        () => votesOf !== undefined,
        () => (votesOf = undefined),
    );

    async function claim(msg: Message, e: MouseEvent) {
        if (chat === undefined || chat.kind === "direct_chat") return;
        const failure = await claimPrizeFromClick(client, chat.id, msg.messageId, e);
        if (failure !== undefined) toastStore.showFailureToast(failure);
    }

    // a vote on a proposal (it shows at once; the card offers it only where the reader may vote);
    // why it didn't go through, in a sheet or a toast, as the web's MessageArea says it
    let proposalProblem = $state<ProposalVoteProblem>();
    // a proposal whose summary is open (its card's Read summary)
    let proposalSummary = $state<ProposalContent>();
    useOverlay(
        overlays,
        () => proposalProblem !== undefined,
        () => (proposalProblem = undefined),
    );

    async function voteProposal(msg: Message, content: ProposalContent, adopt: boolean) {
        if (chat === undefined) return;
        const result = await voteOnProposal(client, chat.id, msg, content, adopt);
        if (result.kind === "problem") proposalProblem = result.problem;
        if (result.kind === "failed") toastStore.showFailureToast(result.message);
    }

    // one voice message plays at a time, and none once the chat is left
    const voice = new VoicePlayer();
    onDestroy(() => voice.stop());

    // accepting someone's swap offer (Diamond only) or cancelling your own, once confirmed, as the
    // web's; the PIN sheet says what the accept pays
    const swapFlow = new SwapOfferFlow(client);
    useOverlay(
        overlays,
        () => swapFlow.asked !== undefined,
        () => swapFlow.close(),
    );

    function startSwap(msg: Message, content: P2PSwapContent, action: "accept" | "cancel") {
        if (chat === undefined) return;
        const started = swapFlow.start(
            where,
            msg,
            content,
            action,
            { me, diamond: $isDiamondStore, readonly: client.isChatReadOnly(chat.id) },
            $cryptoLookup,
        );
        if (started === "upgrade") context.push(DIAMOND_SCREEN);
    }

    async function settleSwap() {
        const asked = swapFlow.asked;
        if (asked === undefined) return;
        const settling = () => swapFlow.confirm();
        const failure = await (asked.action === "cancel"
            ? settling()
            : pinAction.during(swapPinChip(asked), settling, pinNumberRequiredStore.value !== false));
        if (failure !== undefined) toastStore.showFailureToast(failure);
    }

    // "Swap 10.0003 ICP for CHAT": all the accept pays, its fees too
    function swapPinChip(asked: Extract<SwapAsked, { action: "accept" }>): PinChip {
        const { symbol, mark, gradient } = tokenRef(asked.token1);
        const amount = asked.pays;
        return {
            text: $_("native.walletFlows.pinSwap", {
                values: { amount, symbol: asked.token0.symbol },
            }),
            amount,
            token: { symbol, mark, grad: gradient },
        };
    }

    // a swap offer's details (who took it, its escrow transfers), as it is now
    let swapDetailsOf = $state.raw<OpenedMessage<P2PSwapContent>>();
    const swapDetails = $derived(
        swapDetailsOf === undefined
            ? undefined
            : swapOfferDetails(swapDetailsOf.sender, contentNow(swapDetailsOf, events, root), {
                  registry: $cryptoLookup,
                  userName: (userId) => client.displayName($allUsersStore.get(userId)),
                  text: (key, values) => $_(key, { values }),
              }),
    );
    useOverlay(
        overlays,
        () => swapDetailsOf !== undefined,
        () => (swapDetailsOf = undefined),
    );

    const handlers: MessageHandlers = {
        openMedia,
        openUrl: (url) => window.open(url, "_blank", "noopener"),
        // an app store build moves no crypto: an offer's card has no Accept or Cancel there
        swap: disableP2PSwapFeature ? undefined : startSwap,
        swapDetails: ({ sender, messageId }, content) =>
            (swapDetailsOf = { sender, messageId, content }),
        claim,
        claiming: (messageId) => $claimsStore.has(messageId),
        vote,
        viewVotes: ({ sender, messageId }, content) => (votesOf = { sender, messageId, content }),
        download,
        voice,
        voteOnProposal: voteProposal,
        openProposal: (content) => window.open(proposalPage(client, content), "_blank", "noopener"),
        proposalSummary: (content) => (proposalSummary = content),
        expandProposal: (msg) => client.toggleProposalFilterMessageExpansion(msg.messageId, true),
        // a result card's Play: today's puzzle of its game, pushed over the conversation (N11)
        playPuzzle: (gameId) => context.push({ kind: "daily_puzzle", gameId }),
    };

    // a daily puzzle result shared here from the puzzle's Share to chat (sharedToChatStore, N11),
    // taken into the draft as this chat opens, or at once in the chat open already, and its text,
    // if any, the draft's: the composer starts again from it (as the web's MessageArea)
    let composerGeneration = $state(0);
    $effect(() => {
        const shared = $sharedToChatStore;
        if (chat === undefined || !sharedHere(shared, chat.id, inThread)) return;
        const here = where;
        untrack(() => {
            sharedToChatStore.set(undefined);
            applyShared(localUpdates.draftMessages, here, shared);
            composerGeneration++;
        });
    });

    // ---- the thread's panel (ThreadPanel): its root's card, who's in it, Follow and Jump to
    // message, as the web's thread panel has them (logic/threads/threadRows)

    const summary = $derived(
        root === undefined
            ? undefined
            : threadSummaryProps(root, {
                  userName: ctx.userName,
                  avatar: ctx.avatar,
                  contentText: (content) => client.getContentAsText($_, content),
                  mentionsAsTyped: typedMentions({
                      users: $allUsersStore,
                      userGroups: $userGroupSummariesStore,
                  }),
                  date: (timestamp) =>
                      client.formatMessageDate(timestamp, $_("today"), $_("yesterday"), true, true),
              }),
    );

    // Follow shows a spinner until this settles, and stays as it was when it rejects
    async function follow(on: boolean) {
        if (chat === undefined || root === undefined) return;
        if (!(await client.followThread(chat.id, root.event, on))) {
            toastStore.showFailureToast(i18nKey(on ? "followThreadFailed" : "unfollowThreadFailed"));
            throw new Error("not followed");
        }
    }

    // back to the conversation under the thread, which goes to the root and marks it
    // (jumpRequests); a thread opened from the list of threads has none under it: its conversation
    // opens at the root
    function jumpToRoot() {
        if (chat === undefined || rootIndex === undefined) return;
        if (requestJump(chatIdentifierToString(chat.id), rootIndex)) {
            context.back?.();
        } else {
            navigate(
                `${routeForChatIdentifier(screen.route.scope.kind, chat.id)}/${rootIndex}`,
            );
        }
    }

    // The client opens a thread from its URL as the chat's list finds its root (ChatEventList),
    // or, for a chat already selected, as the URL changes (RouteEffects). A thread opened from the
    // list of threads has no conversation under it to find the root, so it's opened here once its
    // root is in (the client loads the chat's events around it as it selects the chat)
    let threadOpened = false;
    $effect(() => {
        const current = chat;
        const at = root;
        if (threadOpened || !inThread || current === undefined || at === undefined || !onScreen) {
            return;
        }
        threadOpened = true;
        // over its conversation, the client opens it (RouteEffects, the conversation's list)
        if (hasConversation(chatIdentifierToString(current.id))) return;
        const open = $selectedThreadIdStore;
        if (
            open !== undefined &&
            chatIdentifiersEqual(open.chatId, current.id) &&
            open.threadRootMessageIndex === at.event.messageIndex
        ) {
            return;
        }
        untrack(() =>
            client.openThread(
                current.id,
                at,
                at.event.thread === undefined,
                screen.route.threadMessageIndex,
            ),
        );
    });

    // whether the reader has read an event: in a thread, its root and the replies of a thread
    // they don't follow always count as read
    function readByMe(evt: EventWrapper<ChatEvent>, args: ChatEventListArgs): boolean {
        const read = args.isReadByMe($messagesRead, evt);
        return inThread ? threadEventReadByMe(evt, root?.event.messageId, following, read) : read;
    }

    function isMessage(evt: EventWrapper<ChatEvent>): evt is EventWrapper<Message> {
        return evt.event.kind === "message";
    }

    function isCall(msg: Message): msg is Message<VideoCallContent> {
        return msg.content.kind === "video_call_content";
    }
</script>

<!-- data-chat-surface: in native light, the off-white chat with white bubbles (tokens.css) -->
<div class="conversation" data-chat-surface {@attach followCovered} {@attach profileClicks}>
    {#if missing}
        <!-- no header: the no access page below has its own Back -->
    {:else if inThread}
        <!-- the thread's header: "Thread" over the chat's name, with the platform's back (the
             panel's own is left out) -->
        <NativePageHeader
            title={$_("ui.threadPanel.title")}
            sub={title}
            onBack={context.back}
            divider
        />
    {:else if searchOpen}
        <SearchBar
            showing={context.onTop()}
            asked={searchAsked}
            {query}
            count={searchCount}
            none={searchCount !== "" && search.matches.length === 0}
            searching={search.searching}
            canOlder={search.hasOlder}
            canNewer={search.hasNewer}
            text={{
                placeholder: $_("native.conversation.search.placeholder"),
                close: $_("native.conversation.search.close"),
                older: $_("native.conversation.search.older"),
                newer: $_("native.conversation.search.newer"),
            }}
            {onQuery}
            onSubmit={() => void search.search(query)}
            onOlder={() => search.older(false)}
            onNewer={() => search.newer(false)}
            onClose={closeSearch}
        />
    {:else}
        <NativePageHeader
            {title}
            {titleLoading}
            titleMarks={themBadges === null && !verified ? undefined : headerBadges}
            {sub}
            disappearing={chat === undefined ? undefined : disappearingLabel(chat, $_)}
            onBack={context.back}
            onTitleClick={chat === undefined ? undefined : openDetails}
            titleLabel={chat === undefined ? "" : menuLabel("details")}
            actions={headerActions}
            onMore={chat === undefined ? undefined : (anchor) => (menuAnchor = anchor)}
            moreLabel={$_("native.conversation.options")}
            divider
        >
            {#snippet avatar()}
                <Avatar
                    size={36}
                    color={headerAvatar?.color}
                    url={headerAvatar?.url}
                    online={dmLine.online}
                    loading={titleLoading}
                />
            {/snippet}
        </NativePageHeader>
    {/if}

    <!-- plain marks: the title is the button to the details -->
    {#snippet headerBadges()}
        {#if themBadges}<UserBadges {...themBadges} size="xs" popovers={false} />{/if}
        {#if verified}<Badge variant="verified" label="ui.exploreCommunities.verified" />{/if}
    {/snippet}
    {#snippet pinLine()}
        <Markdown oneLine suppressLinks text={pinStrip?.line ?? ""} />
    {/snippet}
    {#if !inThread && !searchOpen && !privatePreview && pinStrip !== undefined}
        <PinnedStrip
            bar={pinStrip.bar}
            title={pinStrip.title}
            line={pinStrip.line === undefined ? undefined : pinLine}
            listLabel={$_("native.conversation.pinned.all")}
            onTap={tapStrip}
            onList={openPinned}
        />
    {/if}


    <!-- the composer, or the join bar in its place while previewing, messages shown or not -->
    {#snippet composerArea()}
        {#if chat !== undefined}
            <!-- searching has no composer (the design's search mode): it's back when the search closes -->
            {#if searchOpen}
                <div class="search-end"></div>
            {:else}
                <footer class="composer" bind:this={footer}>
                    {#if typingAt === "strip"}
                        <div
                            class="typing-strip"
                            class:shown={typingNames.length > 0}
                            aria-live="polite"
                            aria-hidden={typingNames.length === 0}
                        >
                            <span class="dots small"><span></span><span></span><span></span></span>
                            <span class="typing-text">{typingText}</span>
                        </div>
                    {/if}
                    <!-- one per chat: it starts from that chat's draft, and again once a share
                         has written the draft -->
                    {#key `${chatKey}|${composerGeneration}`}
                        <ConversationComposer
                            {chat}
                            {selected}
                            {ctx}
                            {slot}
                            {os}
                            gallery={isTauriApp()}
                            toast={(message) => context.toast(message)}
                            {overlays}
                            onDiamond={() => context.push(DIAMOND_SCREEN)}
                            onBuild={build}
                            onWebhook={(chatId) =>
                                context.push({ kind: "webhook", chatId, webhookId: undefined })}
                            onJump={jumpTo}
                            onToastFloor={(px) => (toastFloor = px)}
                            thread={rootIndex === undefined || root === undefined
                                ? undefined
                                : {
                                      rootIndex,
                                      rootAuthor: ctx.userName(root.event.sender).split(" ")[0],
                                  }}
                        />
                    {/key}
                </footer>
            {/if}
        {/if}
    {/snippet}

    <!-- a thread where the chat is read only has no composer, as in the old trees: the safe area -->
    {#snippet threadEnd()}
        <div class="search-end"></div>
    {/snippet}

    {#snippet messageList()}
        {#if chat !== undefined}
            <!-- a tap on the messages leaves the keyboard or a panel as it is -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                class="messages"
                class:typing={typingAt === "strip" && typingNames.length > 0}
                style:--group-gap="8px"
                onmousedown={keepFocus}
            >
                <div
                    class="sticky-date"
                    class:shown={stickyDate !== undefined}
                    use:stickyDateTop={(top) => (stickyTop = top)}
                >
                    {#if stickyDate !== undefined}
                        <span class="pill">{dateLabel(stickyDate)}</span>
                    {/if}
                </div>
                <!-- a thread waits only for replies it has: a new one (Reply in thread) has none
                     to load, and shows its root and the composer at once -->
                {#if inThread ? threadLoading : waiting}
                    <div class="waiting"><Spinner size={20} /></div>
                {/if}
                <ChatEventList
                    bind:this={list}
                    rootSelector={inThread ? "native-thread" : "native-conversation"}
                    {chat}
                    threadRootEvent={root}
                    {items}
                    {readonly}
                    loadedRange={loaded}
                    maintainScroll={!inThread}
                    visible
                    followOwnMessages
                    bind:initialised
                    stickyDateElTop={stickyTop}
                    bind:stickyDateTimestamp={stickyDate}
                    viewportClass="native-conversation-list"
                >
                    {#snippet row(item, args)}
                        {#if item.kind === "timeline_date"}
                            <div class="date">
                                <span class="pill">{dateLabel(item.timestamp)}</span>
                            </div>
                        {:else if item.kind === "event"}
                            {@const evt = item.event}
                            {#if isMessage(evt)}
                                {@const msg = evt.event}
                                {@const failed = args.isFailed($failedMessagesStore, evt)}
                                {#if isCall(msg)}
                                    {@const call = timelineCallState(
                                        msg.content,
                                        me,
                                        isLiveCall(liveCall, msg.messageIndex),
                                    )}
                                    {@const media = callMedia(msg.content)}
                                    <div
                                        class="call"
                                        data-index={failed ? "" : msg.messageIndex}
                                        data-id={failed ? "" : msg.messageId}
                                        use:observeRead={{
                                            observer: args.messageObserver,
                                            read: readByMe(evt, args),
                                        }}
                                    >
                                        {#if call === "live"}
                                            <div class="live-pill">
                                                <span
                                                    class="live-icon"
                                                    style:mask="var(--icon-{media === 'voice'
                                                        ? 'phone'
                                                        : 'video'}) center/contain no-repeat"
                                                ></span>
                                                <span class="live-text">
                                                    <span class="live-title">
                                                        {$_(
                                                            media === "voice"
                                                                ? "native.conversation.live.voice"
                                                                : "native.conversation.live.video",
                                                        )}
                                                    </span>
                                                    <span class="live-sub mono">
                                                        {liveSub(msg.content, evt.timestamp)}
                                                    </span>
                                                </span>
                                                {#if ownCall !== undefined && ownCall.messageId === msg.messageId}
                                                    <button
                                                        type="button"
                                                        class="join leave"
                                                        onclick={() => publish("hangup")}
                                                    >
                                                        {$_("ui.callEvent.leave")}
                                                    </button>
                                                {:else}
                                                    <button
                                                        type="button"
                                                        class="join"
                                                        onclick={() => pressCall("join", msg.content)}
                                                    >
                                                        {$_("ui.callEvent.join")}
                                                    </button>
                                                {/if}
                                            </div>
                                        {:else}
                                            <CallEvent
                                                {...overCallProps(
                                                    msg.content,
                                                    me,
                                                    msg.sender === me
                                                        ? { mine: true }
                                                        : {
                                                              mine: false,
                                                              name: ctx.userName(msg.sender),
                                                          },
                                                    evt.timestamp,
                                                    ctx.time(evt.timestamp),
                                                )}
                                                onCallBack={() => pressCall("call_back", msg.content)}
                                            />
                                        {/if}
                                    </div>
                                {:else}
                                    {@const row = rows.row(
                                        item.key,
                                        evt,
                                        status(evt, args, failed),
                                        ctx,
                                    )}
                                    {@const content = msg.content}
                                    {@const confirmed = args.isConfirmed($unconfirmedStore, evt)}
                                    {@const offered = offeredFor(chat, evt, failed, confirmed)}
                                    {@const offers = rowOffers(evt, offered)}
                                    {@const received = row.side === "received"}
                                    {@const searchMatch =
                                        searchOpen && args.focusIndex === msg.messageIndex && !failed}
                                    {@const quoted = quotedIndex === msg.messageIndex && !failed}
                                    {@const markdown = bodyMarkdown(content, row.message)}
                                    <!-- the website's page, which the app opens in the browser -->
                                    {@const removed = platformRemovalText(
                                        msg,
                                        "https://oc.app/guidelines?section=3",
                                        ctx,
                                    )}
                                    <!-- a text message's text as the old UI renders it: markdown, mentions,
                                         links, custom emoji (a lone emoji is the bubble's own, large); a
                                         kind without a bubble of its own, its words (a reminder's notes,
                                         the referral card's link), as the web's -->
                                    {#snippet body()}
                                        {#if markdown !== undefined}
                                            <Markdown
                                                text={markdown}
                                                inline={content.kind === "text_content"
                                                    ? !msg.blockLevelMarkdown
                                                    : false}
                                            />
                                        {/if}
                                        {#if content.kind === "user_referral_card"}
                                            <!-- the referral card's link to copy, and its QR code,
                                                 as the web's -->
                                            <div class="referral">
                                                <CopyButton
                                                    value={ctx.referralLink}
                                                    variant="text"
                                                    label={$_("native.invite.copyLink")}
                                                />
                                                <div class="referral-qr">
                                                    <QRCode text={ctx.referralLink} />
                                                </div>
                                            </div>
                                        {/if}
                                    {/snippet}
                                    {#snippet caption()}
                                        <Markdown
                                            text={captionMarkdown(content) ?? ""}
                                            inline={!msg.blockLevelMarkdown}
                                        />
                                    {/snippet}
                                    <!-- removed by the platform's moderators: the old words, with
                                         their link to the rules, as the web's -->
                                    {#snippet removal()}
                                        <Markdown text={removed ?? ""} />
                                    {/snippet}
                                    {#snippet preview()}
                                        {#if content.kind === "daily_result"}
                                            <DailyResultBoard {content} />
                                        {/if}
                                    {/snippet}
                                    <!-- the moderation channel's report cards, a bot's price chart
                                         and its game, which the library leaves to the app
                                         (MessageGroup's customContent, #11014, #11201) -->
                                    {#snippet customCard(_: number)}
                                        {#if content.kind === "moderation_report_content"}
                                            <ModerationReportCard
                                                {content}
                                                onOpen={(sheet) => (reportSheet = sheet)}
                                            />
                                        {:else if content.kind === "reported_message_content"}
                                            <ReportedMessageCard {content} />
                                        {:else if content.kind === "price_chart_content"}
                                            <PriceChartCard {content} />
                                        {:else if content.kind === "mini_app_content"}
                                            <!-- its game is fixed for the card's life -->
                                            {#key msg.messageId}
                                                <MiniAppCard
                                                    {content}
                                                    {overlays}
                                                    messageContext={rowWhere(evt)}
                                                    messageId={msg.messageId}
                                                    senderId={msg.sender}
                                                    blockLevelMarkdown={msg.blockLevelMarkdown}
                                                />
                                            {/key}
                                        {/if}
                                    {/snippet}
                                    <div
                                        class="row"
                                        class:starts={item.first}
                                        class:received
                                        class:avatars={!direct}
                                        class:search-match={searchMatch || quoted}
                                        data-index={failed ? "" : msg.messageIndex}
                                        data-id={failed ? "" : msg.messageId}
                                        use:observeRead={{
                                            observer: args.messageObserver,
                                            read: readByMe(evt, args),
                                        }}
                                        use:measureVideo={videoToMeasure(content, $lowBandwidth)}
                                    >
                                        {#if firstUnread === msg.messageIndex && msg.sender !== me}
                                            <div class="unread" class:fading={dividerFading}>
                                                <div class="unread-inner">
                                                    <div class="unread-pad"><UnreadDivider /></div>
                                                </div>
                                            </div>
                                        {/if}
                                        <MessageGroup
                                            compactGifs
                                            describeReaction={(emoji) => reactedWith($_, emoji)}
                                            side={row.side}
                                            senderName={row.senderName}
                                            color={row.color}
                                            avatarUrl={row.avatarUrl}
                                            avatarBadge={row.avatarBadge}
                                            showAvatar={!direct && received && item.first}
                                            showName={!direct && received && item.first}
                                            senderBadges={!direct && received && item.first
                                                ? senderBadges(
                                                      ctx.relayed(msg.senderContext)?.userId ??
                                                          msg.sender,
                                                  )
                                                : null}
                                            {...senderMark(msg, $_)}
                                            avatarSpace={!direct && received}
                                            avatarSize={28}
                                            endsRun={item.last}
                                            onSenderClick={(el) =>
                                                el.dispatchEvent(
                                                    profileClickedEvent(
                                                        ctx.relayed(msg.senderContext)?.userId ??
                                                            msg.sender,
                                                    ),
                                                )}
                                            mirror
                                            swipeStyle="inset"
                                            hoverBar={false}
                                            pressVibration={false}
                                            pressScale
                                            marked={searchMatch ||
                                            quoted ||
                                            (args.focusIndex === msg.messageIndex && !failed) ||
                                            composingId === msg.messageId
                                                ? 0
                                                : -1}
                                            onMessageMenu={offered.menu
                                                ? (_, pos) =>
                                                      openMessageMenu(
                                                          evt,
                                                          pos.el,
                                                          offered,
                                                          failed,
                                                          row.side,
                                                      )
                                                : undefined}
                                            onReact={offered.react
                                                ? (_, emoji) => react(evt, emoji)
                                                : undefined}
                                            onReply={offers.swipes.right === undefined
                                                ? undefined
                                                : () => reply(evt)}
                                            onSwipeLeft={offers.swipes.left === undefined
                                                ? undefined
                                                : () => edit(evt)}
                                            onTip={offered.actions.has("tip")
                                                ? (_, ledger) =>
                                                      messageActions?.openTip(
                                                          evt,
                                                          ledger,
                                                          rowWhere(evt),
                                                      )
                                                : undefined}
                                            messages={messagesFor(
                                                row,
                                                markdown !== undefined,
                                                body,
                                                evt,
                                                offers,
                                                preview,
                                                caption,
                                                removed === undefined ? undefined : removal,
                                            )}
                                            customContent={row.message.kind === "custom"
                                                ? screenDrawn(customCard)
                                                : undefined}
                                        />
                                    </div>
                                {/if}
                            {:else if evt.event.kind === "aggregate_common_events"}
                                {@const text = aggregateEventTextNewUi(evt.event, eventCtx)}
                                {@const deleted = evt.event.messagesDeleted}
                                {#if text.joined !== undefined || text.deleted !== undefined || text.rolesChanged.length > 0}
                                    <div
                                        class="event"
                                        data-index={deleted.length > 0 ? deleted.join(" ") : undefined}
                                        use:observeRead={{
                                            observer: args.messageObserver,
                                            read:
                                                deleted.length === 0 ||
                                                readByMe(evt, args),
                                        }}
                                    >
                                        {#if text.joined !== undefined}
                                            <p class="event-line">
                                                <Markdown oneLine suppressLinks text={text.joined} />
                                            </p>
                                        {/if}
                                        {#if text.deleted !== undefined}
                                            <p class="event-line">
                                                <button
                                                    type="button"
                                                    class="expand"
                                                    onclick={() =>
                                                        client.expandDeletedMessages(new Set(deleted))}
                                                >
                                                    {text.deleted}
                                                </button>
                                            </p>
                                        {/if}
                                        {#each text.rolesChanged as line}
                                            <p class="event-line">
                                                <Markdown suppressLinks text={line} />
                                            </p>
                                        {/each}
                                    </div>
                                {/if}
                            {:else if isTextEvent(evt.event)}
                                {@const text = timelineEventTextNewUi(evt.event, eventCtx)}
                                {#if text !== undefined}
                                    <div class="event">
                                        <p class="event-line">
                                            <Markdown suppressLinks {text} />
                                        </p>
                                    </div>
                                {/if}
                            {/if}
                        {/if}
                    {/snippet}
                    {#snippet fabs({ showGoToBottom, scrollToLast, scrollToMention })}
                        <!-- TODO(design): no go-to-mention button in the design; the web's, over
                             go to the latest while that shows -->
                        {#if firstUnreadMention !== undefined}
                            <button
                                type="button"
                                class="to-mention"
                                class:raised={showGoToBottom}
                                aria-label={$_("goToFirstMention")}
                                onclick={() => scrollToMention(firstUnreadMention)}
                            >
                                <span class="at"></span>
                            </button>
                        {/if}
                        <button
                            type="button"
                            class="to-latest"
                            class:shown={showGoToBottom}
                            class:call={latestCall}
                            aria-label={$_(
                                latestCall ? "native.conversation.latestCall" : "goToLatestMessage",
                            )}
                            aria-hidden={!showGoToBottom}
                            tabindex={showGoToBottom ? 0 : -1}
                            onclick={scrollToLast}
                        >
                            <span class="pulse"></span>
                            <span class="arrow"></span>
                            {#if latestCall}
                                <span class="phone"></span>
                            {/if}
                        </button>
                    {/snippet}
                </ChatEventList>
            </div>
        {/if}
    {/snippet}

    {#if hiddenNotice !== undefined}
        <div class="state">
            <EmptyState
                preset="no-conversations"
                title={interpolateNewUi($_, hiddenNotice.title)}
                body={interpolateNewUi($_, hiddenNotice.body)}
                actionLabel=""
            />
        </div>
        {@render composerArea()}
    {:else if external?.kind === "frame"}
        <div class="external">
            <!-- the web design's address bar, without its Open in new tab -->
            <div class="address">
                <span class="address-icon"></span>
                <span class="address-host">{external.host}</span>
            </div>
            <iframe
                {...external.frame}
                use:externalContentHost={{
                    origin: external.origin,
                    src: external.frame.src,
                    username: $currentUserStore.username,
                    theme: $currentTheme,
                }}></iframe>
        </div>
        {@render composerArea()}
    {:else if external !== undefined}
        <div class="state">
            <EmptyState
                preset="no-conversations"
                title={$_("externalContent.label")}
                body={$_(
                    external.kind === "frozen"
                        ? "externalContent.frozen"
                        : "externalContent.error",
                )}
                actionLabel=""
            />
        </div>
        {@render composerArea()}
    {:else if missing}
        <NoAccess onBack={context.back} />
    {:else if chat === undefined}
        <div class="messages"><div class="waiting"><Spinner size={20} /></div></div>
    {:else if inThread}
        <!-- the thread's panel full screen (native plan 10 "Threads"): the replies and the composer
             are this screen's, in the thread -->
        {#if root !== undefined && summary !== undefined}
            <div class="thread">
                <ThreadPanel
                    chatName={title}
                    threadKey={`${rootIndex}`}
                    root={summary.root}
                    faces={summary.faces}
                    replyCount={summary.replyCount}
                    {following}
                    onFollowChange={follow}
                    onJump={jumpToRoot}
                    header={false}
                    list={messageList}
                    composer={readonly ? threadEnd : composerArea}
                />
            </div>
        {:else}
            <div class="messages"><div class="waiting"><Spinner size={20} /></div></div>
        {/if}
    {:else}
        {@render messageList()}

        {#if typingAt === "bubble" && typingNames.length > 0}
            <div class="typing-bubble">
                <TypingIndicator variant="bubble" names={typingNames} />
            </div>
        {/if}

        {@render composerArea()}
    {/if}
</div>

<AnchoredMenu
    anchor={menuAnchor}
    items={menuItems}
    label={$_("native.conversation.options")}
    onSelect={onMenu}
    onClose={() => (menuAnchor = null)}
/>

<MessageActions
    bind:this={messageActions}
    {chat}
    {context}
    threadRoot={root?.event}
    onOpenThread={openThread}
    onSettled={(exit) => slot.menuClosed(exit)}
    {tipTo}
/>

<!-- sending here needs the chat's rules accepted first: the client waits for the answer. The top
     screen's: a thread's, over the conversation of the same chat, asks for a send in the thread -->
<RulesSheet shown={selected && context.onTop()} {overlays} />

<SwapOfferAlert
    question={swapFlow.question}
    onConfirm={settleSwap}
    onClose={() => swapFlow.close()}
/>
<SwapDetailsSheet details={swapDetails} onClose={() => (swapDetailsOf = undefined)} />
<PollVotesSheet votes={pollVotes} onClose={() => (votesOf = undefined)} />
<ProposalVoteSheet problem={proposalProblem} onClose={() => (proposalProblem = undefined)} />
<ProposalSummarySheet content={proposalSummary} onClose={() => (proposalSummary = undefined)} />

<ProfileSheet
    person={profile}
    onMessage={messageThem}
    onBlock={blockFromSheet}
    onSuspend={(person) => {
        profile = undefined;
        suspending = person.userId;
    }}
    onUnsuspend={(person) => {
        profile = undefined;
        liftSuspension(person.userId);
    }}
    onClose={() => (profile = undefined)}
/>

<FreezeSheet request={freezing} {context} onClose={() => (freezing = undefined)} />
<SuspendSheet userId={suspending} {context} onClose={() => (suspending = undefined)} />
<VaultMediaSheet
    sheet={reportSheet?.kind === "vault_media" ? reportSheet : undefined}
    onClose={() => (reportSheet = undefined)}
/>
<VaultAccessLogSheet
    sheet={reportSheet?.kind === "vault_access_log" ? reportSheet : undefined}
    onClose={() => (reportSheet = undefined)}
/>
<NcaFilingSheet
    sheet={reportSheet?.kind === "nca_filing" ? reportSheet : undefined}
    onClose={() => (reportSheet = undefined)}
/>

{#if viewing !== undefined}
    <!-- a mention in its caption opens the profile sheet too -->
    <div {@attach profileClicks}>
        <MediaViewer
            {events}
            {ctx}
            opened={viewing}
            actions={viewerActions}
            onClose={() => (viewing = undefined)}
            touch
            topInset="var(--safe-top)"
            onSave={save}
        />
    </div>
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .conversation {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        background: var(--surface-0);
    }

    // a thread: its panel under the page header, on the page colour (the prototype's)
    .thread {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        --surface-1: var(--surface-0);

        :global(.replies.hosted) {
            display: flex;
            flex-direction: column;
        }
    }

    .state {
        flex: 1;
        display: grid;
        place-items: center;
        padding: var(--space-24) var(--space-16);
    }

    // the messages' text can't be selected, nor does a long-press offer iOS's callout: a
    // long-press is the message's menu, which has Copy (a field in a message still can be)
    .external {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;

        iframe {
            flex: 1;
            width: 100%;
            border: none;
        }
    }

    .address {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-10);
        height: 40px;
        padding: 0 var(--space-16);
        border-block-end: 1px solid var(--line-1);
    }

    .address-icon {
        @include icon(embed, 14px, var(--ink-3));
    }

    .address-host {
        min-width: 0;
        font: var(--weight-medium) text-size(12px) / 1.2 var(--font-mono);
        color: var(--ink-3);
        @include truncate;
    }

    .messages {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;

        :global(:is(input, textarea, [contenteditable="true"])) {
            user-select: text;
            -webkit-user-select: text;
        }
    }

    // over the top of the list, after a moment: a load from the cache is in before it shows
    .waiting {
        position: absolute;
        z-index: 1;
        inset-block-start: var(--space-12);
        inset-inline: 0;
        display: flex;
        justify-content: center;
        pointer-events: none;
        animation: oc-veil-in 200ms 400ms both;

        @media (prefers-reduced-motion: reduce) {
            animation-duration: 1ms;
        }
    }

    // 12px 12px 10px (04); while a group's typing strip shows, 30px at the end, so it never covers
    // the last message (the list is bottom-anchored: the content slides up)
    :global(.vcl-viewport.native-conversation-list) {
        flex: auto;
        padding: var(--space-12) var(--space-12) var(--space-10);
        transition: padding-bottom 0.2s ease-out;
        overflow-x: hidden;
        overscroll-behavior-y: contain;
        scrollbar-width: none;
    }

    // 6px within a sender's run, 16px between runs, a date or an event line
    .row {
        padding-block-start: var(--space-6);
        // a marked message (the search's match, the one replied to or edited) is tinted in a
        // rounded box 6px outside the row, as the prototype's: each mark reaches past its message
        // to the row's edges
        --message-mark-radius: 14px;
        --group-ring: transparent;

        // received messages leave room on the end side, sent ones on the start side
        padding-inline-start: 60px;
        --message-mark-start: -66px;
        --message-mark-end: -6px;

        &.received {
            padding-inline-start: 0;
            padding-inline-end: 44px;
            --message-mark-start: -6px;
            --message-mark-end: -50px;
        }

        // past the avatar's column (28px and its 8px gap) in groups
        &.received.avatars {
            --message-mark-start: -42px;
        }

        // the search's current match, and a quote's message gone to, accent-tinted
        &.search-match {
            --message-mark: color-mix(in oklch, var(--accent) 16%, transparent);
        }
    }

    .row.starts,
    .event,
    .date,
    .call {
        padding-block-start: var(--space-16);
    }

    .referral {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-12);
        margin-block: var(--space-12) var(--space-4);
    }

    // on a white tile, whatever the theme, so cameras read it (as the You tab's)
    .referral-qr {
        width: 184px;
        height: 184px;
        box-sizing: border-box;
        padding: var(--space-10);
        border-radius: 14px;
        background: #fff;
    }

    /* the old UI's markdown, inside the bubble's own text: no outer spacing */
    .row :global(.markdown-wrapper > p:first-child),
    .row :global(.markdown-wrapper > ul:first-child),
    .row :global(.markdown-wrapper > ol:first-child) {
        margin-block-start: 0;
    }

    .row :global(.markdown-wrapper > :last-child) {
        margin-block-end: 0;
    }

    // fades and folds away once it has been read past
    // the whole list's width, centred: back out of the received row's room on the end side
    .unread {
        margin-inline-end: -44px;
        display: grid;
        grid-template-rows: 1fr;
        transition:
            grid-template-rows 0.3s var(--ease-out),
            opacity 0.3s ease;

        &.fading {
            grid-template-rows: 0fr;
            opacity: 0;
        }

        @include reduced-motion {
            transition: none;
        }
    }

    .unread-inner {
        min-height: 0;
        overflow: hidden;
    }

    .unread-pad {
        padding-block-end: var(--space-12);
    }

    // a day's pill
    .date {
        display: flex;
        justify-content: center;
    }

    // the day pinned at the top: where a day's own pill sits in its row (16px down), over the
    // messages
    .sticky-date {
        position: absolute;
        z-index: 2;
        inset-block-start: var(--space-16);
        inset-inline: 0;
        display: flex;
        justify-content: center;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.15s ease;

        &.shown {
            opacity: 1;
        }

        // the same look as a day's own pill, but opaque over the messages
        .pill {
            background: linear-gradient(var(--overlay-1), var(--overlay-1)), var(--surface-0);
        }
    }

    .pill {
        padding: var(--space-6) var(--space-12);
        border-radius: var(--radius-pill);
        background: var(--overlay-1);
        font: var(--weight-semibold) text-size(11.5px) / 1 var(--font-sans);
        color: var(--ink-3);
    }

    .event-line {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    .expand {
        all: unset;
        cursor: pointer;
    }

    .call {
        display: flex;
        justify-content: center;
    }

    // the live call: a compact two-line pill in the live colours, Join on the end
    .live-pill {
        box-sizing: border-box;
        max-width: 100%;
        display: flex;
        align-items: center;
        gap: var(--space-10);
        padding-block: 5px;
        padding-inline: var(--space-14) 5px;
        border: 0;
        border-radius: var(--radius-pill);
        background: color-mix(in oklch, var(--status-online) 10%, var(--surface-2));
        box-shadow: inset 0 0 0 1.5px color-mix(in oklch, var(--status-online) 45%, transparent);
        color: var(--ink);
        text-align: start;
    }

    .live-icon {
        flex: none;
        width: 16px;
        height: 16px;
        background: var(--status-online);
    }

    .live-text {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding-inline-end: var(--space-4);
    }

    .live-title {
        font: var(--weight-semibold) text-size(13.5px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .live-sub {
        font: var(--weight-medium) text-size(12px) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;

        &.mono {
            font-family: var(--font-mono);
            color: var(--status-online);
        }
    }

    .join {
        flex: none;
        height: 34px;
        padding: 0 var(--space-16);
        display: flex;
        align-items: center;
        border: 0;
        border-radius: 17px;
        background: var(--accent);
        color: var(--on-accent);
        font: var(--weight-bold) text-size(13.5px) / 1 var(--font-sans);
        cursor: pointer;
    }

    .join.leave {
        background: var(--status-danger);
        color: #fff;
    }

    // scroll to the latest (plan 04) and to the first unread mention: 40px round buttons
    .to-latest,
    .to-mention {
        position: absolute;
        inset-block-end: var(--space-12);
        inset-inline-end: var(--space-16);
        width: 40px;
        height: 40px;
        padding: 0;
        border: none;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--surface-1);
        box-shadow:
            inset 0 0 0 1px var(--line-2),
            0 4px 12px rgba(0, 0, 0, 0.18);
        color: var(--ink-2);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }

    // the latest, fading and rising 8px in; during a call here the user isn't in, green with a
    // phone badge, pulsing three times as it appears
    .to-latest {
        opacity: 0;
        transform: translateY(8px) scale(0.9);
        pointer-events: none;
        transition:
            opacity 0.2s,
            transform 0.2s;

        &.shown {
            opacity: 1;
            transform: none;
            pointer-events: auto;
        }

        &.call {
            background: color-mix(in oklch, var(--status-online) 16%, var(--surface-1));
            box-shadow:
                inset 0 0 0 1.5px var(--status-online),
                0 4px 12px rgba(0, 0, 0, 0.18);
            color: var(--status-online);
        }

        &.shown.call .pulse {
            animation: ocCallPulse 1.8s ease-out 3;

            @include reduced-motion {
                animation: none;
            }
        }

        @include reduced-motion {
            transition: none;
        }
    }

    .pulse {
        position: absolute;
        inset: 0;
        border-radius: 50%;
    }

    .arrow {
        @include icon(arrow-down, 18px);
    }

    // the mention's: in the latest's place, and 8px over it while that shows
    .to-mention {
        transition: transform 0.2s;

        &.raised {
            transform: translateY(calc(-40px - var(--space-8)));
        }

        @include reduced-motion {
            transition: none;
        }
    }

    .at {
        @include icon(at, 18px);
    }

    .phone {
        position: absolute;
        inset-block-start: -2px;
        inset-inline-end: -2px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--status-online);
        box-shadow: 0 0 0 2px var(--surface-0);

        &::after {
            content: "";
            @include icon(phone, 9px, #04241a);
        }
    }

    // a DM's typing bubble (the library's: received style, no avatar, 34px tall, small corner top
    // left) under the list, which is bottom-anchored: the messages slide up for it
    .typing-bubble {
        flex: none;
        display: flex;
        padding: var(--space-4) var(--space-12) var(--space-6);
    }

    .dots {
        display: flex;
        align-items: center;
        gap: 4px;

        span {
            width: 6px;
            height: 6px;
            border-radius: var(--radius-circle);
            background: var(--ink-3);
            animation: oc-typing 1.2s infinite;

            &:nth-child(2) {
                animation-delay: 0.15s;
            }

            &:nth-child(3) {
                animation-delay: 0.3s;
            }
        }

        &.small {
            flex: none;
            gap: 3px;
            height: 16px;

            span {
                width: 4px;
                height: 4px;
                background: currentColor;
            }
        }
    }

    // the safe area under the list while the composer is away
    .search-end {
        flex: none;
        height: var(--safe-bottom);
    }

    .messages.typing :global(.vcl-viewport.native-conversation-list) {
        padding-bottom: 30px;
    }

    @media (prefers-reduced-motion: reduce) {
        :global(.vcl-viewport.native-conversation-list) {
            transition: none;
        }
    }

    // a sent bubble's text in the light chat: orange's white needs a shadow to read (04;
    // --bubble-text-shadow is set for orange only)
    .conversation :global([data-bubble-sent]) {
        text-shadow: var(--bubble-text-shadow);
    }

    // the composer, 4px under the messages (05), then the safe area or the keyboard's slot under it
    // (ConversationComposer's)
    .composer {
        position: relative;
        flex: none;
        display: flex;
        flex-direction: column;
        padding-block-start: var(--space-4);
    }

    // who is typing in a group: a 24px strip resting on the composer (over its 4px top padding),
    // over the messages, taking no row; it fades and rises 8px in, and goes the same way
    .typing-strip {
        position: absolute;
        inset-inline: 0;
        bottom: calc(100% - 4px);
        z-index: 3;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: var(--space-8);
        height: text-size(24px);
        padding: 0 var(--space-16);
        background: var(--surface-0);
        color: var(--accent-bright);
        font: var(--weight-medium) text-size(12px) / text-size(16px) var(--font-sans);
        pointer-events: none;
        opacity: 0;
        transform: translateY(8px);
        transition:
            opacity 0.2s ease,
            transform 0.26s var(--ease-out);

        &.shown {
            opacity: 1;
            transform: none;
        }
    }

    .typing-text {
        min-width: 0;
        @include truncate;
    }

    @include reduced-motion {
        .typing-strip {
            transition: none;
            transform: none;
        }

        .dots span {
            animation: none;
        }
    }
</style>
