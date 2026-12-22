<!-- A chat's messages and its composer, or a thread's (4c): the conversation and the thread panel
     both show their messages through this, so a thread's replies are listed, acted on and written
     as the conversation's are. The list is the old UI's (ChatEventList: paging, deep links, marking
     read, keeping the scroll), one row per event, each message in a MessageGroup of its own that
     keeps its place in the sender's run (DATA.md, Conversation). `thread` is the open thread's
     root, or none for the chat itself; the host lays out the list and the composer (`frame`)
     with whatever goes round them (a header, the thread panel), over a drop target for files. -->
<script lang="ts">
    import {
        allServerChatsStore,
        allUsersStore,
        customEmojis,
        draftRestoredStore,
        selectedServerChatStore,
        webhookUserIdsStore,
        anonUserStore,
        audioRecordingMimeType,
        blockedUsersStore,
        botCommandFailure,
        botState,
        bridgedUsersStore,
        byContext as typersByContext,
        chatIdentifiersEqual,
        chatIdentifierToString,
        chatListScopeStore,
        chatsInitialisedStore,
        chitStateStore,
        communitiesStore,
        communityPreviewOriginStore,
        cryptoBalanceStore,
        currentUserStore,
        cryptoLookup,
        currentUserIdStore,
        premiumItemsStore,
        directChatBotsStore,
        eventsStore,
        exchangeRatesLookupStore,
        formatClock,
        failedMessagesStore,
        queuedMessagesStore,
        runningInIframe,
        twitchPlayerParent,
        i18nKey,
        isDiamondStore,
        isLifetimeDiamondStore,
        isPreviewingOrLapsed,
        lastCryptoSent,
        LEDGER_CANISTER_ICP,
        localUpdates,
        messageContextsEqual,
        messageReadByThem,
        maxMediaSizes,
        messageIndexStore,
        messagePermissionsForSelectedChatStore,
        messagesRead,
        publish,
        screenWidth,
        selectedChatBlockedUsersStore,
        selectedChatBotsStore,
        selectedChatMembersStore,
        selectedChatRecipientStore,
        usersLoadingStore,
        selectedChatDraftMessageStore,
        selectedChatExpandedDeletedMessageStore,
        selectedChatIdStore,
        revealedDeletionsStore,
        serverEventsStore,
        serverThreadEventsStore,
        selectedChatPinnedMessagesStore,
        selectedChatWebhooksStore,
        selectedCommunityBotsStore,
        selectedCommunityMembersStore,
        selectedCommunitySummaryStore,
        selectedCommunityUserGroupsStore,
        selectedThreadDraftMessageStore,
        suspendedUserStore,
        ownGroupAvatarUrl,
        ownUserAvatarUrl,
        swapOfferStep,
        threadEventsStore,
        threadOpenStore,
        threadPermissionsForSelectedChatStore,
        threadsFollowedByMeStore,
        throttleDeadline,
        TimelineGrouper,
        filteredProposalsStore,
        groupProposals,
        tipRecipient,
        toLongDatetimeString,
        translationsStore,
        unconfirmedReadByThem,
        unconfirmedStore,
        undeletingMessagesStore,
        userGroupSummariesStore,
        withEqCheck,
        videoProcessingProgress,
        subscribe,
        type AttachmentContent,
        type BotCommandResult,
        type ChatEvent,
        type ChatSummary,
        type EventWrapper,
        type FileContent,
        type FlattenedCommand,
        type Message,
        type VideoCallContent,
        type GiphyContent,
        type MessageContext,
        type PremiumItem,
        type OpenChat,
        type P2PSwapContent,
        type PollContent,
        type ProposalContent,
        type ToastPanel,
        proposalTopicsStore,
        proposalVotesStore,
        dailyPuzzleStore,
        sharedToChatStore,
    } from "@client";
    import { bridgeAvatarsUrl } from "@src/utils/openchatClient";
    import { applyShared, sharedHere } from "@src/logic/dailyPuzzle/shareResult";
    import { dailyPuzzleGame, drawsResultGrid } from "@src/core/dailyPuzzle/registry";
    import DailyResultBoard from "@src/core/dailyPuzzle/DailyResultBoard.svelte";
    import ModerationReportCard from "../moderation/ModerationReportCard.svelte";
    import ReportedMessageCard from "../moderation/ReportedMessageCard.svelte";
    import PriceChartCard from "../cashtag/PriceChartCard.svelte";
    import MiniAppCard from "../miniApp/MiniAppCard.svelte";
    import { cardOffersPlayWith } from "@src/logic/dailyPuzzle/dailyResultCard";
    import { DailyResultVerifier } from "@src/logic/dailyPuzzle/dailyResultVerifier.svelte";
    import { openLinked } from "../app/linkedDialogs.svelte";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import IconButton from "@openchat/ui/src/lib/components/IconButton.svelte";
    import MessageActions from "@openchat/ui/src/lib/components/MessageActions.svelte";
    import MessageGroup from "@openchat/ui/src/lib/components/MessageGroup.svelte";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import CallEvent from "@openchat/ui/src/lib/components/CallEvent.svelte";
    import {
        callEventProps,
        callLength,
        callMedia,
        callRequest,
        groupCalls,
        isLiveCall,
        overCallState,
        timelineCallState,
        type CallEventProps,
    } from "@src/logic/conversation/callItem";
    import ChatStart from "./ChatStart.svelte";
    import MessagesSkeleton from "./MessagesSkeleton.svelte";
    import { messageSkeletonRows, messagesLoading } from "./messagesLoading";
    import Toggle from "@openchat/ui/src/lib/components/Toggle.svelte";
    import TypingIndicator from "@openchat/ui/src/lib/components/TypingIndicator.svelte";
    import UnreadDivider from "@openchat/ui/src/lib/components/UnreadDivider.svelte";
    import ChatEventList, { type ChatEventListArgs } from "@src/core/ChatEventList.svelte";
    import { chatStartItem, TimelineFlattener, type FlatChatItem } from "@src/core/flatChatItems";
    import Markdown from "@src/core/Markdown.svelte";
    import { groupAvatarLookups } from "@src/logic/chats/chatRow";
    import type {
        ComposerAttachKind,
        ComposerAttachment,
        ComposerCommand,
        GroupMessage,
        PickerEmojiItem,
    } from "@openchat/ui/src/lib/types";
    import { customEmojiPacks } from "@src/logic/composer/customEmoji";
    import PremiumItemDialog from "../profile/PremiumItemDialog.svelte";
    import InviteQrCode from "../profile/InviteQrCode.svelte";
    import { EmojiPickerEmoji, pickedReaction } from "@src/logic/composer/emojiPicker.svelte";
    import { reactedWith } from "@src/utils/emojis";
    import { carriesOutCommand } from "@src/logic/bots/builtInCommands";
    import { CommandPicker } from "@src/logic/bots/commandPicker.svelte";
    import { composerCommand, pickComposerCommand } from "@src/logic/bots/composerCommand";
    import {
        attachRefusal,
        canAttachNow,
        canRecordVoice,
        chatEntryState,
        composerBuilders,
        draftAttachment,
        editStartText,
        entryBlock,
        entryNotice,
        entryNoticeText,
        entryPermitted,
        entryPlaceholder,
        entryTakesText,
        focusEntryOnOpen,
        MemberFinder,
        mentionsFor,
        pickableAttachments,
        composerAnswer,
        sendComposed,
        sendVoiceRecording,
        throttleCountdown,
        type ComposerBuilder,
        type EntryPermissions,
    } from "@src/logic/composer/composer";
    import {
        composerAttachment,
        composerContext,
        composerMention,
        composerRestore,
        composerStartText,
    } from "@src/logic/composer/composerProps";
    import {
        attachGif,
        attachPrepared,
        cancelComposing,
        composingMessageIndex,
        submitEdit,
    } from "@src/logic/conversation/draftActions";
    import {
        fileAttachStep,
        incomingBuilder,
        replaceNeedsConfirm,
        type ReplaceQuestion,
    } from "@src/logic/composer/replaceStaged";
    import {
        followsThread,
        rowMessageContext,
        threadEventReadByMe,
        threadReplyEvents,
    } from "@src/logic/conversation/threadTimeline";
    import { openThreadInColumn } from "../app/rightPanel";
    import { mentionedUsers, pickedMention } from "@src/core/richText/composerEditor";
    import { fileFromDataTransferItems } from "@src/utils/datatransfer";
    import {
        confirmMessageDeletion,
        convertEmoticons,
        dclickReply,
        disableChit,
        enterSend,
        lowBandwidth,
    } from "@src/stores/settings";
    import { quickReactions } from "@src/stores/quickReactions";
    import { composerBuildersOff, disableTipsFeature } from "@src/utils/features";
    import { stagedSwapOffer } from "@src/logic/builders/swap";
    import { stagedPrize } from "@src/logic/builders/prize";
    import type { Translate } from "@src/logic/builders/payment";
    import { stagedTransfer } from "@src/logic/builders/transfer";
    import { webMessageSwipeLeft } from "@src/utils/messageSwipe";
    import { messageDoubleClickAction } from "@src/logic/conversation/messageDoubleClick";
    import {
        firstUnreadMention as findFirstUnreadMention,
    } from "@src/logic/conversation/firstUnreadMention";
    import { getProxyAdjustedBlobUrl, microphoneDenied, saveFile } from "@src/utils/media";
    import { now500 } from "@src/stores/time";
    import { toastStore } from "@src/stores/toast";
    import { activeVideoCall } from "@src/stores/video";
    import { isTouchOnlyDevice } from "@src/utils/devices";
    import { buildDisplayName } from "@src/utils/user";
    import {
        aggregateEventTextNewUi,
        isTextEvent,
        timelineEventTextNewUi,
        type EventTextContext,
    } from "@src/logic/conversation/timelineEventText";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onMount, untrack, type ComponentProps, type Snippet } from "svelte";
    import { _, locale } from "svelte-i18n";
    import type { LocalDialog, ReplaceNext } from "../app/dialogs";
    import type { ScreenContext } from "../app/screens";
    import Composer from "./Composer.svelte";
    import { messageMenuItems } from "./conversation.adapter";
    import {
        conversationContext,
        hasProposals,
        isMedia,
        mediaHeld,
        messageStatus,
        platformRemovalText,
        proposalCountdown,
        queuedMessage,
        senderColor,
        showsSenderName,
        sentByBot,
        untilNextDay,
        withFields,
        type ConversationContext,
        type MessageRow,
    } from "@src/logic/conversation/messageRow";
    import type { GalleryActions } from "@src/logic/conversation/mediaGallery";
    import { ConversationClock } from "@src/logic/conversation/conversationClock.svelte";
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
    import {
        canRemovePreviews,
        previewLink,
        removeLinkPreview,
    } from "@src/logic/conversation/linkPreview";
    import {
        guestMessageAction,
        messageOffer,
        type MessageOffer,
        type OfferedAction,
    } from "@src/logic/conversation/messageOffer";
    import { chatStartShows } from "@src/logic/conversation/chatStart";
    import { senderRoleMarks } from "@src/logic/profile/chatRoles";
    import { reminderSubject } from "@src/logic/conversation/reminderSet";
    import { revealedDeletion } from "@src/logic/conversation/revealedDeletion";
    import { toggleReaction } from "@src/logic/conversation/reaction";
    import { askToSignIn, signInFirst } from "@src/logic/auth/guestPass";
    import { observeRead } from "@src/core/observeRead";
    import { stickyDateTop } from "@src/core/stickyDateTop";
    import { pollVotesList, votePoll } from "@src/logic/conversation/pollVote";
    import { contentNow, type OpenedMessage } from "@src/logic/conversation/openedMessage";
    import { swapOfferDetails } from "@src/logic/conversation/swapProgress";
    import PollVotesDialog from "./PollVotesDialog.svelte";
    import SwapDetailsDialog from "./SwapDetailsDialog.svelte";
    import {
        FirstUnread,
        firstUnreadOnOpen,
        jumpToLatest,
        MessageLink,
        newerMessagesToLoad as newerToLoad,
        othersTyping,
        typingPlacement,
        UNREAD_DIVIDER_FADE_MS,
        UNREAD_DIVIDER_LINGER_MS,
    } from "@src/logic/conversation/timeline";
    import MediaViewer from "@src/core/MediaViewer.svelte";
    import ConfirmDialog from "./ConfirmDialog.svelte";
    import BotCommandDialog from "./BotCommandDialog.svelte";
    import ProposalSummaryDialog from "./ProposalSummaryDialog.svelte";
    import ProposalVoteDialog from "./ProposalVoteDialog.svelte";
    import {
        proposalPage,
        voteOnProposal,
        type ProposalVoteProblem,
    } from "@src/logic/conversation/proposalVote";
    import { deleteMessage, runMessageAction } from "./messageMenu";
    import { claimsStore } from "@src/stores/claims";
    import { claimPrizeFromClick } from "@src/logic/prize/prizeClaim";
    import { interpolateNewUi } from "@i18n/i18n";
    import { VoicePlayer } from "@src/logic/conversation/voicePlayer.svelte";
    import { SwapOfferFlow } from "@src/logic/conversation/swapOffer.svelte";
    import { RowCache } from "@src/logic/conversation/rowCache";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { sameFields } from "@openchat/ui/src/lib/keepSame";
    import {
        EphemeralReply,
        ephemeralReplyView,
    } from "@src/logic/conversation/ephemeralReply.svelte";
    import {
        externalContentHost,
        externalContentView,
    } from "@src/logic/conversation/externalContent";
    import { currentTheme } from "@theme/themes";
    import { profileClickedEvent } from "@src/web-components/profileLink";
    import { isJoining, type JoinTarget } from "@src/logic/join/joinFlow.svelte";
    import {
        chatPreviewBar,
        hiddenMessagesNotice,
        type PreviewBar,
    } from "@src/logic/join/previewBar";
    import { join } from "../join/join";
    import { previewBarProps } from "../join/previewBar.adapter";
    import { bottomAnchorFor } from "../../shell/bottomAnchors.svelte";

    type Props = {
        /** The chat (the selected one). */
        chat: ChatSummary;
        /** The open thread's root message: the thread's replies and composer. None for the chat. */
        thread: EventWrapper<Message> | undefined;
        /** The app's dialogs and right column. */
        screen: ScreenContext;
        /** Lays out the list and the composer, with whatever goes round them. */
        frame: Snippet<[list: Snippet, composer: Snippet]>;
    };

    let { chat, thread, screen, frame }: Props = $props();

    // a thread's toasts dock at the right column's foot (shell/Toasts)
    const toastPanel = $derived<ToastPanel | undefined>(thread === undefined ? undefined : "right");

    const client = getContext<OpenChat>("client");

    const me = $derived($currentUserIdStore);

    // where the messages are: the chat itself, or the thread in it
    const rootIndex = $derived(thread?.event.messageIndex);
    const context = $derived<MessageContext>(
        rootIndex === undefined
            ? { chatId: chat.id }
            : { chatId: chat.id, threadRootMessageIndex: rootIndex },
    );
    // where a row's message is, which its actions go to: in a thread, the root is the chat's
    function rowContext(evt: EventWrapper<Message>): MessageContext {
        return rowMessageContext(chat.id, thread?.event, evt.event);
    }
    const contextKey = $derived(
        `${chatIdentifierToString(chat.id)}${rootIndex === undefined ? "" : `/${rootIndex}`}`,
    );
    // a thread's replies don't show as unread unless the reader follows it (4c invariant 2)
    const following = $derived(
        thread !== undefined && followsThread(thread.event, $threadsFollowedByMeStore.get(chat.id)),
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
    const clock = new ConversationClock(() => ({ chat, events }));

    // what a prize's requirements ask of the reader; rows are made again when it changes (joining
    // a previewed chat offers its prizes' Claim)
    // the same object until one of them changes: a new one redoes every bubble (rows.clear, below),
    // and these stores are set again by any community's messages
    const claimant = $derived.by(
        withEqCheck(
            () => ({
                previewingOrLapsed: isPreviewingOrLapsed(chat, $communitiesStore),
                diamond: $isDiamondStore,
                lifetimeDiamond: $isLifetimeDiamondStore,
                streak: $chitStateStore.streak,
                chitEarned: $chitStateStore.totalChitEarned,
                accountCreated: Number($currentUserStore.dateCreated),
            }),
            sameFields,
        ),
    );

    // the exchange rates load after the first rows; once they do, rows are made again (below)
    const ratesLoaded = $derived($exchangeRatesLookupStore.size > 0);

    // a sender's badges after their name (in a group or channel: a DM's rows show no names), the
    // same object while they're the same, so a user update elsewhere doesn't redo the bubble; a
    // relayed message's are the linked OpenChat account's, else its sender's (the bridge bot, which
    // has none), as the old trees' are
    const keepBadges = badgeKeeper();
    const senderBadges = $derived.by(() => {
        const users = $allUsersStore;
        const chitOff = $disableChit;
        return (userId: string) => keepBadges(userId, badgeData(users.get(userId), chitOff));
    });

    // the marks after a sender's name for their roles in the chat and its community
    const roleMarks = $derived.by(() => {
        const members = $selectedChatMembersStore;
        const communityMembers = $selectedCommunityMembersStore;
        return (userId: string) =>
            senderRoleMarks(userId, chat, members, communityMembers).map((m) => ({
                url: m.url,
                label: interpolateNewUi($_, m.label),
            }));
    });

    const ctx = $derived.by((): ConversationContext => {
        void day;
        void clock.tick;
        // a revealed image redoes its row (the cache is cleared with it), as do the token registry
        // and the exchange rates arriving: rows are made again from this, so it has to change too
        void rowsVersion;
        void $cryptoLookup;
        void ratesLoaded;
        // a thread's unread replies ("· N new" on its link) follow what's read
        void $messagesRead;
        // a deleted message's tombstone says while it's being undeleted (rows key on it, RowCache)
        const undeleting = $undeletingMessagesStore;
        // the thread open beside the chat (the route's), its link on the accent; rows key on it
        // (RowCache), so opening another redoes only the two it concerns
        const openThread = thread === undefined && $threadOpenStore ? $messageIndexStore : undefined;
        return conversationContext({
            client,
            chat,
            me,
            openThread,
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
            threads: true,
            locale: $locale ?? "en",
            undeleting: (messageId) => undeleting.has(messageId),
            deletion,
            // a Twitch link plays here, unless this page is framed by another site
            twitchParent: twitchPlayerParent({
                hostname: window.location.hostname,
                native: client.isNativeApp(),
                framed: $runningInIframe,
            }),
            proposalTopics: $proposalTopicsStore,
            proposalVotes: $proposalVotesStore,
            // read here, so collapsing or expanding a proposal (the same filters, changed) redoes
            // the rows it concerns (RowCache keys on it)
            proposalFilters: $filteredProposalsStore,
            bridgedUsers: $bridgedUsersStore,
            bridgeAvatarsUrl,
            dailyResult: (content) => ({
                verification: resultVerifier.verification(content),
                drawable: dailyPuzzleGame(content.gameId) !== undefined,
                // no Play while CHIT is turned off: its puzzle dialog wouldn't show (DialogHost)
                offersPlay: cardOffersPlayWith($dailyPuzzleStore, content, $disableChit),
            }),
        });
    });

    // a daily puzzle result card's numbers, checked against the results index once it shows
    // (read as rows are made: RowCache keys on what came back)
    // svelte-ignore state_referenced_locally
    const resultVerifier = new DailyResultVerifier(client);

    // ── media ──

    // what the reader asked to see full size in low bandwidth (5a invariant 1), and what's open
    // in the viewer
    const revealed = new Set<bigint>();
    let viewing = $state<EventWrapper<Message>>();

    function openMedia(msg: Message) {
        if (!isMedia(msg.content)) return;
        if (mediaHeld(msg.content, msg.messageId, ctx.media)) {
            // the first click shows it in the bubble; the next opens it
            revealed.add(msg.messageId);
            rows.clear();
            rowsVersion += 1;
        } else {
            // the list's message, or the thread's root (its card is above the replies)
            viewing =
                events.find(
                    (e): e is EventWrapper<Message> =>
                        isMessage(e) && e.event.messageId === msg.messageId,
                ) ?? (thread?.event.messageId === msg.messageId ? thread : undefined);
        }
    }

    // what the viewer offers on a message's media, as its menu does (messageOffer)
    function viewerActions(evt: EventWrapper<Message>): GalleryActions {
        const where = rowContext(evt);
        const id = evt.event.messageId;
        const failed = localUpdates.isFailed(where, id);
        const offered = offeredFor(chat, evt, failed, !localUpdates.isUnconfirmed(where, id));
        return {
            reply: offered.actions.has("reply")
                ? () => void run(where, "reply", evt, failed)
                : undefined,
            forward: offered.actions.has("forward")
                ? () => void run(where, "forward", evt, failed)
                : undefined,
            react: offered.react ? (emoji) => react(where, evt, emoji) : undefined,
        };
    }

    const level = $derived(chat.kind === "channel" ? "channel" : "group");
    const eventCtx = $derived.by((): EventTextContext => {
        const users = $allUsersStore;
        return {
            formatter: $_,
            me,
            users,
            displayName: (userId, kind) => buildDisplayName(users, userId, kind),
            level,
            canInvite: client.canInviteUsers(chat.id),
            botName: (botId) => botState.externalBots.get(botId)?.name,
        };
    });

    // ── the composer ──

    // what the reader may send here: a thread has its own permissions
    const permissions = $derived<EntryPermissions>({
        message: $messagePermissionsForSelectedChatStore,
        thread: $threadPermissionsForSelectedChatStore,
    });
    const permitted = $derived(entryPermitted(permissions, thread !== undefined));

    // read only: suspended, or previewing the chat
    const readonly = $derived(client.isChatReadOnly(chat.id));
    // a thread's composer isn't there at all where the chat is read only, as in the old trees
    const composerShown = $derived(thread === undefined || !readonly);

    // why the reader can't send here; a thread's "can't send" says it's the thread that's read
    // only (entryBlock)
    const block = $derived(
        entryBlock(
            chatEntryState(client, chat, thread !== undefined, {
                suspended: $suspendedUserStore,
                anonymous: $anonUserStore,
                blockedUsers: $blockedUsersStore,
                community: $selectedCommunitySummaryStore,
                recipient: $selectedChatRecipientStore,
                permissions,
                usersLoading: $usersLoadingStore,
            }),
        ),
    );

    // a preview's bar in place of the composer (8b): the community's while the community is
    // previewed, else the group's or channel's (logic/join/previewBar)
    const preview = $derived.by(() => {
        if (block?.kind !== "preview" || chat.kind === "direct_chat") {
            return undefined;
        }
        const community = $selectedCommunitySummaryStore;
        // what the client's calls below read through `.value`, so the bar follows it: a lapse or a
        // join (the communities), Diamond bought or CHIT earned (the user), a top-up (balances)
        void [$communitiesStore, $currentUserStore, $cryptoBalanceStore];
        const bar = chatPreviewBar(client, chat, {
            community,
            guest: $anonUserStore,
            origin: $communityPreviewOriginStore,
        });
        // its own picture, else its swatch (as everywhere in the new web UI, 2026-11-10)
        const avatarUrl =
            bar.community !== undefined
                ? bar.community.avatar.blobUrl
                : ownGroupAvatarUrl(chat, groupAvatarLookups(client, community));
        return { bar, props: previewBarProps(bar, avatarUrl, (key) => interpolateNewUi($_, key)) };
    });

    // "You joined …" names what the bar does
    function joinPreviewed(bar: PreviewBar) {
        void join(client, bar.target, screen.dialogs, bar.name);
    }

    // cancels the preview: back where it was opened from (Explore), else the list
    function leavePreview(target: JoinTarget) {
        navigate(
            client.cancelPreview(
                target.kind === "community" ? target.community.id : target.chat.id,
            ),
        );
    }

    // the others in this chat or thread who are typing: a bubble at the end of a DM's messages, a
    // strip resting on the composer in a group, a channel or a thread (native plan 04's rule)
    const typingNames = $derived(
        othersTyping($typersByContext.get(context), me, (userId) =>
            client.displayName($allUsersStore.get(userId)),
        ),
    );
    // a DM's bubble goes only after the latest message: at the end of a stretch of history loaded
    // from further back it'd be out of place, so who's typing shows on the strip until the latest
    // are loaded (the items are read so it follows them loading); a DM no one has written in yet
    // has nothing to load (#10665)
    const newerMessagesToLoad = $derived.by(() => {
        void items;
        return newerToLoad($allServerChatsStore.get(chat.id), () =>
            client.moreNewMessagesAvailable(chat.id, thread),
        );
    });
    const typingAt = $derived(typingPlacement(chat.kind, rootIndex, newerMessagesToLoad));
    // a DM's bubble is the other person's, with their face as their messages have it (web 05,
    // "Typing": avatar and three dots)
    const typingBubble = $derived.by(() => {
        if (typingAt !== "bubble" || typingNames.length === 0 || chat.kind !== "direct_chat") {
            return undefined;
        }
        const them = chat.them.userId;
        return { avatarUrl: ctx.avatar(them), color: senderColor(them) };
    });

    // too many messages a minute: a countdown until sending resumes (the old ThrottleCountdown);
    // the clock only ticks once there's a deadline
    const countdown = $derived(
        $throttleDeadline > 0 ? throttleCountdown($throttleDeadline, $now500) : undefined,
    );

    // the message being replied to or edited, above the composer's text (the draft, which the
    // reply and the edit set); an edit starts from the message's text, with its mentions as they
    // were typed
    const draft = $derived(
        thread === undefined ? $selectedChatDraftMessageStore : $selectedThreadDraftMessageStore,
    );
    const composing = $derived(
        composerContext(
            draft,
            ctx,
            draft?.editingEvent === undefined
                ? undefined
                : editStartText(
                      draft.editingEvent.event.content,
                      $allUsersStore,
                      $selectedCommunityUserGroupsStore,
                  ),
        ),
    );

    // over the composer, the most pressing first: the throttle countdown, a video picked here
    // being prepared
    const notice = $derived.by(() => {
        const progress = $videoProcessingProgress;
        const shown = entryNotice({
            throttledSeconds: countdown?.seconds,
            videoProgress:
                progress !== undefined && messageContextsEqual(progress.context, context)
                    ? progress.progress
                    : undefined,
        });
        if (shown === undefined) return undefined;
        const words = entryNoticeText(shown);
        return { text: interpolateNewUi($_, words.key), tone: words.tone };
    });

    // the draft's photo, video or file, a puzzle result shared here (#10236), or a builder's
    // payment (5d), staged above the text (only what the composer shows is sent with it)
    // (none during an edit, when the draft holds the edited message's own content)
    const staged = $derived(
        composerAttachment(draftAttachment(draft), ctx) ?? stagedPayment(draftAttachment(draft)),
    );

    // a transfer, prize or swap offer as the composer's chip shows it, in tokens the registry
    // carries
    function stagedPayment(content: AttachmentContent | undefined): ComposerAttachment | null {
        const t: Translate = (key, values) => $_(key, { values });
        switch (content?.kind) {
            case "crypto_content":
                return (
                    stagedTransfer(content, $cryptoLookup, $exchangeRatesLookupStore, $allUsersStore, t) ??
                    null
                );
            case "prize_content_initial":
                return stagedPrize(content, $cryptoLookup, t) ?? null;
            case "p2p_swap_content_initial":
                return stagedSwapOffer(content, $cryptoLookup, $exchangeRatesLookupStore, t) ?? null;
            default:
                return null;
        }
    }

    // a direct chat with a bot takes text only (its direct-message command)
    const directBot = $derived(thread === undefined && client.directChatWithBot(chat) !== undefined);

    // nothing is attached during an edit, or while a voice message is recorded or reviewed
    let voiceActive = $state(false);
    const attachable = $derived(
        !directBot &&
            canAttachNow({ editing: draft?.editingEvent !== undefined, voiceActive }),
    );

    // what the + menu offers (following the reader's permissions here): to pick from the device and
    // the builders, all while something can be attached (`canAttachNow`), the ones that send (a
    // poll, a meme) too: one sent mid-edit would reply to the edited message's reply
    const attachKinds = $derived.by((): ComposerAttachKind[] => {
        if (!attachable) return [];
        return [...pickableAttachments(permitted), ...composerBuilders(permitted, composerBuildersOff)];
    });

    // a prize, transfer or swap offer staged asks before anything takes its place
    // (replaceNeedsConfirm), in a dialog of the host's (ReplaceStagedDialogScreen): Replace goes
    // on with `next`, Cancel keeps what's staged and drops what came; anything else staged is
    // replaced at once
    function askToReplace(question: ReplaceQuestion, next: ReplaceNext) {
        screen.dialogs.open({ kind: "replace_staged", question, next });
    }

    // a builder picked from the + menu opens its dialog, for this chat or thread; one whose
    // content would take a staged prize, transfer or swap offer's place asks first, and Replace
    // hands off to it over the same backdrop (a poll and a meme are sent as they're made,
    // replacing nothing)
    function build(context: MessageContext, builder: ComposerBuilder) {
        // only a Diamond member makes an offer: anyone else gets the Diamond dialog
        if (builder === "swap" && swapOfferStep($isDiamondStore, true) === "upgrade") {
            publish("upgrade");
            return;
        }
        openBuilder(context, builder);
    }

    // a builder's dialog, asking first where its content would take a staged payment's place (the
    // "+" menu's builders, and /crypto's transfer dialog)
    function openBuilder(context: MessageContext, builder: ComposerBuilder) {
        const dialog = builderDialog(context, builder);
        const incoming = incomingBuilder(builder);
        const question =
            incoming === undefined
                ? undefined
                : replaceNeedsConfirm(draftAttachment(draft), incoming);
        if (question === undefined) screen.dialogs.open(dialog);
        else askToReplace(question, { kind: "open", dialog });
    }

    function builderDialog(context: MessageContext, builder: ComposerBuilder): LocalDialog {
        switch (builder) {
            case "poll":
                return { kind: "poll_builder", context };
            case "prize":
                return { kind: "prize_builder", context };
            case "swap":
                return { kind: "swap_offer", context };
            case "memeFighter":
                return { kind: "meme_fighter", context };
            case "crypto":
                // to the one being replied to, unless the user picks someone else
                return {
                    kind: "send_crypto",
                    context,
                    defaultReceiver: draft?.replyingTo?.sender?.userId,
                };
        }
    }

    // the chip's Edit opens the staged payment's builder again, to change it
    function editStaged(context: MessageContext) {
        const content = draftAttachment(draft);
        switch (content?.kind) {
            case "crypto_content":
                screen.dialogs.open({ kind: "send_crypto", context, editing: content });
                break;
            case "prize_content_initial":
                screen.dialogs.open({ kind: "prize_builder", context, editing: content });
                break;
            case "p2p_swap_content_initial":
                screen.dialogs.open({ kind: "swap_offer", context, editing: content });
                break;
        }
    }

    // (the composer says "Add a caption" itself while there's an attachment); a thread's says who
    // it replies to, as the design's thread panel does
    const rootAuthor = $derived(
        thread === undefined ? undefined : ctx.userName(thread.event.sender).split(" ")[0],
    );
    // a chat that takes no text keeps its composer for what it does take (the + menu, the mic),
    // without its text box, unless there's an attachment to caption or an edit
    const textDisabled = $derived(
        !entryTakesText({
            textPermitted: permitted.has("text"),
            editing: draft?.editingEvent !== undefined,
            attached: staged !== null,
        }),
    );
    const placeholder = $derived(
        rootAuthor !== undefined && !textDisabled
            ? $_("ui.threadPanel.replyTo", { values: { name: rootAuthor } })
            : interpolateNewUi(
                  $_,
                  entryPlaceholder({ canEnterText: !textDisabled, attached: false, directBot }),
              ),
    );

    // a voice message is recorded in a format every device plays (no mic where the browser can't),
    // and stops at the size limit; no mic once the reader has turned the microphone down
    const voiceMimeType =
        typeof MediaRecorder === "undefined" ? undefined : audioRecordingMimeType();
    let micDenied = $state(false);
    onMount(async () => {
        micDenied = await microphoneDenied();
    });
    const canRecord = $derived(
        canRecordVoice({
            audioPermitted: permitted.has("audio"),
            recorderMimeType: voiceMimeType,
            micDenied,
            directBot,
        }),
    );
    // a Diamond member's voice messages may be longer
    const voiceMaxBytes = $derived(maxMediaSizes($isDiamondStore).audio);

    // sent as a reply to the draft's reply, if any; refused, the take stays to send again (quietly
    // when the rules were turned down)
    async function sendVoice(
        context: MessageContext,
        recording: Blob,
        mimeType: string,
    ): Promise<false | undefined> {
        return composerAnswer(await sendVoiceRecording(client, context, recording, mimeType));
    }

    // the composer's GIF tab: offered where GIFs may be sent and something can be attached now (not
    // mid-edit, where the GIF would reply to the edited message's reply, nor during a voice take,
    // nor in a bot DM); a GIF picked becomes the draft's attachment, in place of any, and goes with
    // Send, the text its caption (attachGif), asking first in place of a staged prize, transfer or
    // swap offer
    const gifsAllowed = $derived(attachable && permitted.has("giphy"));

    // bot commands: a "/" at the start of the composer's text lists those the reader may run here
    // (CommandPicker, logic/bots), of the built-in ones those this tree carries out
    // (carriesOutCommand); a pick runs it, or asks for its arguments first (BotCommandDialog), as
    // the old trees' selector and builder do. TODO(design): neither is in the design
    const commandPicker = new CommandPicker(client);
    $effect(() => () => commandPicker.cancel());
    let commandQuery = $state<string | undefined>(undefined);

    function commandQueried(query: string | undefined) {
        commandQuery = query;
        commandPicker.typed(query);
    }

    // the bots installed where the command would run (a channel's are its community's)
    const installedBots = $derived(
        chat.id.kind === "channel"
            ? $selectedCommunityBotsStore
            : chat.id.kind === "direct_chat"
              ? $directChatBotsStore
              : $selectedChatBotsStore,
    );
    const offeredCommands = $derived.by((): FlattenedCommand[] => {
        if (commandQuery === undefined) return [];
        return commandPicker.offered(
            {
                chatKind: chat.id.kind,
                chat,
                directBotId: client.directChatWithBot(chat),
                permitted,
                installedBots,
            },
            (c) => carriesOutCommand(c.name, attachKinds),
        );
    });
    const commands = $derived(offeredCommands.map((c) => composerCommand(c, (key) => $_(key))));

    // the command whose arguments are being asked for (the composer's pick waits on it); it closes
    // with the composer, as when another chat's opened
    const commandForm = $derived(commandPicker.form);

    // resolves true once the command is on its way (the composer's text goes), false if it's
    // dropped
    function pickCommand(context: MessageContext, picked: ComposerCommand): Promise<boolean> {
        return pickComposerCommand(
            commandPicker,
            context,
            offeredCommands,
            picked.key,
            (result) => void reportCommand(result),
        );
    }

    // a command that failed says so, as the old trees' toasts do
    async function reportCommand(result: Promise<BotCommandResult>) {
        const failure = botCommandFailure(await result);
        if (failure !== undefined) toastStore.showFailureToast(failure, undefined, toastPanel);
    }

    // the built-in commands' own screens, for one run from this composer (the client publishes
    // what the old trees open for each)
    $effect(() =>
        subscribe("createPoll", (at) => {
            if (messageContextsEqual(at, context)) {
                screen.dialogs.open({ kind: "poll_builder", context: at });
            }
        }),
    );
    // the amount and token typed after /crypto aren't put in the transfer dialog (decided 2026-11-19)
    $effect(() =>
        subscribe("tokenTransfer", ({ context: at }) => {
            if (messageContextsEqual(at, context)) openBuilder(at, "crypto");
        }),
    );
    $effect(() =>
        subscribe("registerWebhook", (group) => {
            if (thread === undefined && chatIdentifiersEqual(group.id, chat.id)) {
                screen.dialogs.open({ kind: "webhook", chatId: group.id });
            }
        }),
    );
    // a bot's ephemeral reply to a command run here, in the composer's banner; it goes with the
    // chat or thread
    const ephemeral = new EphemeralReply();
    $effect(() => {
        void contextKey;
        return untrack(() => ephemeral.listen(context));
    });
    const ephemeralView = $derived(
        ephemeral.event === undefined
            ? undefined
            : ephemeralReplyView(
                  ephemeral.event,
                  botState.externalBots.get(ephemeral.event.botId)?.name,
                  (content) => client.getContentAsText($_, content),
              ),
    );

    // the @mention picker: for the "@word" being typed, who in this chat can be mentioned (never
    // the reader; @everyone first), and, in a chat that holds only some of its members, those it
    // doesn't hold who match once two characters are typed
    let mentionQuery = $state<string | undefined>(undefined);
    const memberFinder = new MemberFinder((prefix) => client.findMembersToMention(prefix));
    $effect(() => () => memberFinder.cancel());

    function mentionQueried(query: string | undefined) {
        mentionQuery = query;
        memberFinder.typed(query);
    }

    const mentionCandidates = $derived.by(() => {
        if (mentionQuery === undefined) return [];
        // what the lookup reads through `.value`: it changes as members not held are found
        void [$selectedChatMembersStore, $selectedCommunityMembersStore, $allUsersStore];
        return mentionsFor(client, mentionQuery, me);
    });
    const mentions = $derived(
        mentionCandidates.map((candidate) => composerMention(candidate, ownUserAvatarUrl)),
    );

    // a file picked, pasted or dropped goes to the chat or thread it was picked in, if it may be
    // sent there: one that may not is refused at once; one that may asks first in place of a
    // staged prize, transfer or swap offer, and is prepared once that's answered (fileAttachStep)
    function attachFile(context: MessageContext, file: File) {
        const step = fileAttachStep(client, context, file.type, draftAttachment(draft));
        switch (step.kind) {
            case "refused":
                toastStore.showFailureToast(attachRefusal(step.refusal, $_), undefined, toastPanel);
                break;
            case "confirm": {
                const agreed = draftAttachment(draft);
                askToReplace(step.question, {
                    kind: "attach",
                    attach: () => void attachNow(context, file, agreed),
                });
                break;
            }
            case "attach":
                void attachNow(context, file, undefined);
                break;
        }
    }

    // a GIF picked, asking first in place of a staged prize, transfer or swap offer
    function pickGif(context: MessageContext, content: GiphyContent) {
        const question = replaceNeedsConfirm(draftAttachment(draft), "gif");
        if (question === undefined) attachGif(context, content);
        else askToReplace(question, { kind: "attach", attach: () => attachGif(context, content) });
    }

    // prepared (a video's transcode takes a while), then attached to the draft where it was picked
    // as it is then: a payment staged meanwhile is asked about too, not one already agreed to
    // (`agreed`), and Replace attaches it (attachPrepared)
    async function attachNow(
        context: MessageContext,
        file: File,
        agreed: AttachmentContent | undefined,
    ) {
        const prepared = await client.prepareAttachment(file, context);
        if (prepared.kind !== "prepared") {
            toastStore.showFailureToast(attachRefusal(prepared, $_), undefined, toastPanel);
            return;
        }
        const content = prepared.content;
        const question = attachPrepared(context, content, agreed);
        if (question !== undefined) {
            askToReplace(question, {
                kind: "attach",
                attach: () => localUpdates.draftMessages.setAttachment(context, content),
            });
        }
    }

    // a file dragged over the messages is attached when it's dropped (the old DropTarget), where
    // the composer takes files
    let dragging = $state(false);
    const droppable = $derived(composerShown && block === undefined && attachable);

    // a file held over the messages is never left to the browser, which would open it in place of
    // the app (as the old DropTarget): where nothing can be attached, it's refused
    function dragOver(e: DragEvent) {
        if (!e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        if (droppable) {
            dragging = true;
        } else {
            e.dataTransfer.dropEffect = "none";
        }
    }

    function drop(context: MessageContext, e: DragEvent) {
        dragging = false;
        if (e.dataTransfer === null || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        if (!droppable) return;
        const file = fileFromDataTransferItems([...e.dataTransfer.items]);
        if (file !== undefined) attachFile(context, file);
    }

    // the client puts the draft back as the edit goes out, and undoes the edit if it fails
    async function saveEdit(context: MessageContext, text: string) {
        if (!(await submitEdit(client, context, draft, text))) {
            toastStore.showFailureToast(i18nKey("errorEditingMessage"), undefined, toastPanel);
        }
    }

    // the message replied to or edited, if it's here (a private reply quotes another chat's)
    const composingIndex = $derived(composingMessageIndex(draft, context));

    // where the header's search last marked a match, which, and the words searched for in it
    type SearchMarked = { context: MessageContext; index: number; term: string };
    let searchMarked = $state.raw<SearchMarked | undefined>();

    /**
     * Shows a match of the header's search, kept marked, with the search's words (`term`,
     * mentions taken out) highlighted in it; -1 unmarks it (a new search, the search ended).
     * Unmarking isn't a navigation, so it doesn't cancel one under way (a reply quote's or a
     * pin's jump still loading as the search moves on).
     */
    export function showSearchMatch(messageIndex: number, term: string): void {
        if (messageIndex < 0) {
            clearSearchMatch();
            return;
        }
        const marked = { context, index: messageIndex, term };
        searchMarked = marked;
        void markSearchMatch(marked);
    }

    /**
     * The search's words to highlight in a row's text: only in the match shown, while it's still
     * marked (another navigation, a reply quote's jump say, unmarks it).
     */
    function searchTermIn(where: MessageContext, index: number, focusIndex: number | undefined) {
        const marked = searchMarked;
        return marked !== undefined &&
            marked.index === index &&
            focusIndex === index &&
            messageContextsEqual(marked.context, where)
            ? marked.term
            : undefined;
    }

    async function markSearchMatch(marked: SearchMarked) {
        await list?.scrollToMessageIndex(marked.context, marked.index, true);
        // the search moved on (or ended) while this match was still loading: not marked after all
        const now = searchMarked;
        const still =
            now !== undefined &&
            now.index === marked.index &&
            messageContextsEqual(now.context, marked.context);
        if (!still) list?.clearFocusIn(marked.context, marked.index);
    }

    /** Unmarks the search's match, in whichever chat it was marked (the chat may have changed). */
    export function clearSearchMatch(): void {
        if (searchMarked !== undefined) list?.clearFocusIn(searchMarked.context, searchMarked.index);
        searchMarked = undefined;
    }

    function jumpToComposing(context: MessageContext, index: number) {
        list?.scrollToMessageIndex(context, index, false);
    }

    // done once the message shows here; the rules or the PIN turned down, the composer keeps the
    // draft quietly (false); refused (throttled, a send already on its way, a bot that takes no
    // direct messages), it rejects and the composer keeps the draft and says so (logic/composer's
    // sendComposed, which a thread sends to the thread with)
    async function send(context: MessageContext, text: string): Promise<false | undefined> {
        const sent = await sendComposed(
            client,
            chat,
            context,
            text,
            { content: draftAttachment(draft), shown: staged !== null },
            permitted,
            mentionedUsers(text, $allUsersStore),
        );
        if (sent.notice !== undefined) {
            toastStore.showFailureToast(sent.notice, undefined, toastPanel);
        }
        return composerAnswer(sent);
    }

    // ── what can be shown ──

    // a group or channel whose own settings hide its messages from non-members, or a channel of a
    // previewed community that is private or has a payment gate, shows none until joined, other
    // gates aside (logic/join); the join bar shows either way. The channel's own community, not
    // the selected one, so a route change doesn't drop the notice
    const hiddenNotice = $derived(
        thread !== undefined || chat.kind === "direct_chat"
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

    // a channel with an external URL shows that site in place of its messages (not in a thread)
    const external = $derived(
        thread === undefined
            ? externalContentView(
                  chat,
                  client.isChatOrCommunityFrozen(chat, $selectedCommunitySummaryStore),
              )
            : undefined,
    );

    // ── the timeline ──

    // one grouper per list, so a cosmetic update doesn't regroup (memoised)
    const grouper = new TimelineGrouper();
    const flattener = new TimelineFlattener();
    // a thread's: its replies alone, under the panel's card of its root (4c invariant 3)
    const events = $derived(
        thread === undefined ? $eventsStore : threadReplyEvents(thread, $threadEventsStore),
    );
    // a proposals chat's collapsed proposals run together, and each open one stands alone
    // (groupProposals); made again as its filters change (the same object, changed), so the
    // grouper regroups
    const groupInner = $derived.by(() => {
        const filters = $filteredProposalsStore;
        return thread === undefined && hasProposals(chat) ? groupProposals(filters) : undefined;
    });
    // whether the list has its first messages (it says so itself: ChatEventList)
    let initialised = $state(false);
    // a group's or channel's welcome block, once the list is loaded back to its start; a DM has
    // none here (nor its own block for a bot), nor a thread, whose root is over it
    const showsStart = $derived(
        thread === undefined &&
            chat.kind !== "direct_chat" &&
            chatStartShows({
                initialised,
                empty: chat.latestEventIndex <= 0,
                earliestLoaded: events[0]?.index,
                earliestAvailable: client.earliestAvailableEventIndex(chat),
            }),
    );
    const items = $derived.by((): FlatChatItem[] => {
        const timeline = grouper.group(
            events,
            me,
            chat.kind === "channel" && chat.public,
            $selectedChatExpandedDeletedMessageStore,
            groupInner,
            true,
        );
        const flat = flattener.flatten(timeline);
        // the oldest end of the list: its top
        return showsStart ? [...flat, chatStartItem(chatIdentifierToString(chat.id))] : flat;
    });

    // ── calls ──

    // calls in a row show as one grouped pill (web/05: two or more with nothing between them,
    // each within 8h of the next; never the live one): the list shows the run's newest, which
    // draws the run (`groupCalls`)
    const calls = $derived(
        groupCalls(items, (item) =>
            item.kind === "event" && isCallEvent(item.event) && !callIsLive(item.event.event)
                ? { timestamp: item.event.timestamp }
                : undefined,
        ),
    );

    function isCallEvent(
        evt: EventWrapper<ChatEvent>,
    ): evt is EventWrapper<Message<VideoCallContent>> {
        return evt.event.kind === "message" && evt.event.content.kind === "video_call_content";
    }

    // the chat's call in progress (`videoCallInProgress`), whose message shows it live
    function callIsLive(msg: Message<VideoCallContent>): boolean {
        const inProgress = isLiveCall(chat.videoCallInProgress, msg.messageIndex);
        return timelineCallState(msg.content, me, inProgress) === "live";
    }

    // an ended or missed call as CallEvent shows it: who started it ("You" for the reader), how
    // long it ran, when
    function overCall(evt: EventWrapper<Message<VideoCallContent>>): CallEventProps {
        const msg = evt.event;
        const length =
            msg.content.ended === undefined ? undefined : callLength(msg.content, evt.timestamp, 0);
        return callEventProps(
            overCallState(msg.content, me),
            callMedia(msg.content),
            msg.sender === me ? { mine: true } : { mine: false, name: ctx.userName(msg.sender) },
            length === undefined ? "" : formatClock(length / 1000),
            ctx.time(evt.timestamp),
        );
    }

    // a run's calls (`calls.runs`), oldest first
    function runCalls(run: FlatChatItem[]): EventWrapper<Message<VideoCallContent>>[] {
        return run.flatMap((item) =>
            item.kind === "event" && isCallEvent(item.event) ? [item.event] : [],
        );
    }

    // Join, Call back and Leave on a call in the timeline (web 7b): the app's one call session
    // takes them (CallHost); Call back joins the call going on in the chat if there is one by then
    function pressCall(action: "join" | "call_back", content: VideoCallContent) {
        publish("startVideoCall", {
            chatId: chat.id,
            ...callRequest(action, content, chat.videoCallInProgress !== undefined),
        });
    }

    // the user is in this live call (the app's active call is this message's)
    function inThisCall(msg: Message<VideoCallContent>): boolean {
        return (
            $activeVideoCall !== undefined &&
            chatIdentifiersEqual($activeVideoCall.chatId, chat.id) &&
            $activeVideoCall.messageId === msg.messageId
        );
    }

    // The first unread message when the chat was opened: the unread divider stays above it while
    // the chat is open, until every message from there on has been read: then it lingers a moment
    // and fades (FirstUnread.seen), as the native conversation's. Worked out with the chat, so a
    // new chat never shows the last one's. A thread has none, as in the old trees
    const firstUnreadMarker = new FirstUnread();
    let dividerSeen = $state(0);
    let dividerFading = $state(false);
    const firstUnread = $derived.by(() => {
        void dividerSeen;
        if (thread !== undefined) return undefined;
        const current = chat;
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
        return messagesRead.unreadMessageCount(chat.id, chat.latestMessage?.event.messageIndex);
    });
    // how many the jump-to-latest button counts: none in a thread or a chat only being previewed
    const unreadToJumpTo = $derived(
        thread !== undefined || claimant.previewingOrLapsed ? 0 : unreadLeft,
    );
    $effect(() => {
        const current = chat;
        const selected =
            $selectedChatIdStore !== undefined &&
            chatIdentifiersEqual($selectedChatIdStore, current.id);
        if (!FirstUnread.readThrough(firstUnread, selected, () => unreadLeft)) return;
        const fade = setTimeout(() => (dividerFading = true), UNREAD_DIVIDER_LINGER_MS);
        const gone = setTimeout(() => {
            firstUnreadMarker.seen(current.id);
            dividerFading = false;
            dividerSeen += 1;
        }, UNREAD_DIVIDER_LINGER_MS + UNREAD_DIVIDER_FADE_MS);
        // stopped part way (another chat opened as it fades): back in full, to linger again
        return () => {
            clearTimeout(fade);
            clearTimeout(gone);
            dividerFading = false;
        };
    });

    // Go to the route's message (a deep link), as the old list does: when it changes, and when the
    // chat does. A thread's own deep link (`/:tmi`) is loaded by the client as it opens
    let list: ChatEventList | null | undefined = $state();

    // A new chat's list starts uninitialised, as the old UI's did, unless the chat has nothing to
    // load
    let initialisedFor: string | undefined;
    $effect.pre(() => {
        const key = contextKey;
        if (key === initialisedFor) return;
        initialisedFor = key;
        initialised = untrack(() => thread === undefined && chat.latestEventIndex <= 0);
    });
    const messageLink = new MessageLink();
    $effect(() => {
        if (thread !== undefined) return;
        void $threadOpenStore;
        const idx = $messageIndexStore;
        const chatId = $selectedChatIdStore;
        // until the list is there (the chat loading, a private preview), the link waits for it
        const current = list;
        if (current == null) return;
        const to = messageLink.next(chatId, idx, $chatsInitialisedStore);
        if (chatId !== undefined && to !== undefined) {
            untrack(() => current.scrollToMessageIndex({ chatId }, to, false));
        }
    });

    // the conversation goes to a message the right column asks for (the thread's "Jump to
    // message"), once
    $effect(() => {
        if (thread !== undefined) return;
        const jump = screen.jumps.wanted;
        const current = list;
        if (jump === undefined || current == null) return;
        if (!chatIdentifiersEqual(jump.chatId, chat.id)) return;
        untrack(() => {
            screen.jumps.done(jump);
            current.scrollToMessageIndex({ chatId: jump.chatId }, jump.messageIndex, false);
        });
    });

    // the message skeleton until the first messages are in (#10705): in a thread's list's place
    // until its replies start to come in (where the old one had a spinner), over a chat's list
    // until it has its first messages
    const loading = $derived(
        messagesLoading({
            thread: thread !== undefined,
            threadHasReplies: thread?.event.thread !== undefined,
            initialised,
            eventCount: thread === undefined ? $eventsStore.length : $threadEventsStore.length,
        }),
    );

    function status(evt: EventWrapper<Message>, args: ChatEventListArgs, failed: boolean) {
        return messageStatus({
            failed,
            // waiting for the connection: sending, with no Retry, until it goes (#10591)
            queued: failed && queuedMessage($queuedMessagesStore, evt.event.messageId),
            accepted: args.isAccepted($unconfirmedStore, evt),
            readByThem: messageReadByThem(chat, evt.event, $unconfirmedReadByThem),
        });
    }

    // whether the reader has read an event: in a thread, its root and the replies of a thread
    // they don't follow always count as read (4c invariant 2)
    function readByMe(evt: EventWrapper<ChatEvent>, args: ChatEventListArgs): boolean {
        const read = args.isReadByMe($messagesRead, evt);
        return thread === undefined
            ? read
            : threadEventReadByMe(evt, thread.event.messageId, following, read);
    }

    // rows kept per event (RowCache), and their messages with them, so user and other chat
    // updates don't redo every bubble; started again for a new chat or thread, wording or day
    const rows = new RowCache();
    const groupMessages = new WeakMap<MessageRow, { offers: string; messages: GroupMessage[] }>();
    // bumped when a revealed image needs its row redone
    let rowsVersion = $state(0);
    $effect.pre(() => {
        void contextKey;
        void $_;
        void day;
        // rows don't key on the media view or the token registry (a transfer shows as text until
        // its ledger is known), so a change to either starts them again
        void $lowBandwidth;
        void $cryptoLookup;
        // nor the exchange rates: they're redone once the rates first load (a dollar value would be
        // missing), not at every five-minute refresh
        void ratesLoaded;
        void claimant;
        rows.clear();
    });

    // a date pill's label, worked out again when the day changes
    function dateLabel(timestamp: bigint): string {
        void day;
        return client.formatMessageDate(timestamp, $_("today"), $_("yesterday"));
    }

    // the day of the messages at the top of the list, pinned there while it scrolls through that
    // day (the list says which: VirtualChatList's sticky date), as web/05 asks and the old lists
    // do. Where it sits is core/stickyDateTop's, as native's. The list hands the day back to its
    // own pill while that pill's row starts less than 32px above where it's told the pinned one
    // is; a day's pill sits 16px into its row (.date), so it's told 16px lower, and the two swap
    // just as the day's own pill reaches the pinned one's place. That pill, scrolled on up under
    // the pinned one, is hidden, so a date never shows twice
    const STICKY_HANDOFF_OFFSET = 16;
    let stickyTop = $state<number>();
    let stickyDate = $state<bigint>();

    // the chat's first mention of the reader they haven't read, which the list goes to: again as
    // messages are read, so it goes once that one is
    const firstUnreadMention = $derived.by(() => {
        void $messagesRead;
        return findFirstUnreadMention(client, chat, { inThread: thread !== undefined, readonly });
    });

    function messagesFor(
        row: MessageRow,
        body: Snippet,
        withBody: boolean,
        evt: EventWrapper<Message>,
        offers: RowOffers,
        preview: Snippet,
        caption: Snippet,
        removal: Snippet | undefined,
    ): GroupMessage[] {
        const key = `${offers.menu}|${offers.retry !== undefined}`;
        const kept = groupMessages.get(row);
        if (kept?.offers === key) return kept.messages;
        const where = rowContext(evt);
        const acting = withBody
            ? ({ ...row.message, body } as GroupMessage)
            : withActions(where, row, evt.event);
        // a daily puzzle result's grid, where its board can be drawn (core/dailyPuzzle)
        const message = withResultPreview(acting, preview, drawsResultGrid(evt.event.content));
        // kept between renders, so composed without reading a voice message's live fields
        // (withFields): a spread would freeze its playback
        const quoted = quoteTarget(evt.event, chat.id, $chatListScopeStore.kind, rootIndex);
        const messages = [
            withFields(message, {
                ...previewRemoval(where, evt),
                ...retryFor(row.message, offers.retry),
                ...threadLink(evt),
                ...quoteFor(quoted, goToQuote),
                ...linkedFor(
                    evt.event,
                    chat.id,
                    $chatListScopeStore.kind,
                    rootIndex,
                    goToQuote,
                ),
                ...(captionMarkdown(evt.event.content) === undefined
                    ? {}
                    : { captionBody: caption }),
                ...(removal === undefined ? {} : { deletedBody: removal }),
                menu: offers.menu,
            }),
        ];
        groupMessages.set(row, { offers: key, messages });
        return messages;
    }

    // a message's "N replies" opens its thread in the right column (shown even if it was closed),
    // keeping the list of threads open; inside a thread its root shows none (the old trees'
    // `canReplyInThread`)
    function threadLink(evt: EventWrapper<Message>): Partial<GroupMessage> {
        if (thread !== undefined) return { threadCount: 0 };
        const index = evt.event.messageIndex;
        return {
            onOpenThread: () =>
                openThreadInColumn(screen.rightColumn, $chatListScopeStore.kind, chat.id, index),
        };
    }

    // ── message actions ──

    // a reply's quote, clicked: its message in this chat or thread, marked (loaded first if it's
    // outside what's loaded), or the chat or thread it's quoted from
    function goToQuote(target: QuoteTarget) {
        if (target.kind === "elsewhere") {
            navigate(target.url);
        } else {
            void list?.scrollToMessageIndex(context, target.messageIndex, false);
        }
    }

    type MenuPos = Parameters<NonNullable<ComponentProps<typeof MessageGroup>["onMessageMenu"]>>[1];

    // what a row's message offers that's part of how it shows (its menu, Retry)
    type RowOffers = {
        menu: boolean;
        retry: (() => void) | undefined;
    };

    // what a message offers (messageMenu, as the old trees decide it): read as it renders, so a
    // row follows the chat's permissions and the message's state. In a thread, its root can't be
    // edited or replied to there, and nothing is pinned
    // a revealed deleted message's deletion: as kept when it was revealed, else the server's copy's
    function deletion(messageId: bigint) {
        return revealedDeletion(
            revealedDeletionsStore.get(messageId),
            thread === undefined ? serverEventsStore.value : serverThreadEventsStore.value,
            messageId,
        );
    }

    function offeredFor(
        current: ChatSummary,
        evt: EventWrapper<Message>,
        failed: boolean,
        confirmed: boolean,
    ): MessageOffer {
        return messageOffer(client, current, evt, {
            me,
            bridgedUsers: $bridgedUsersStore,
            failed,
            queued: $queuedMessagesStore,
            confirmed,
            readonly,
            guest: $anonUserStore,
            pinned: $selectedChatPinnedMessagesStore,
            translated: $translationsStore,
            undeleting: $undeletingMessagesStore,
            blocked: $selectedChatBlockedUsersStore,
            tipsEnabled: !disableTipsFeature,
            tipRecipient: tipTo(evt.event),
            thread: thread === undefined ? undefined : { root: thread.event, following },
        });
    }

    // who a tip on the message goes to (as the old messages decide it): its sender, unless a bot,
    // or for a relayed message whoever linked its account, if they're a member. Only the members
    // held count: in a chat too big for them all, the linked user can't be tipped until found
    function tipTo(msg: Message): string | undefined {
        return tipRecipient(
            msg,
            $allUsersStore.get(msg.sender),
            $bridgedUsersStore,
            (userId) => $selectedChatMembersStore.has(userId),
        );
    }

    // the tip dialog for the message, starting on `ledger` (the one last sent, from the menu; a
    // tip chip's own, to tip again in it). Only where its menu offers Tip
    function openTip(context: MessageContext, evt: EventWrapper<Message>, ledger: string) {
        if ($anonUserStore) return;
        const recipient = tipTo(evt.event);
        if (recipient === undefined) return;
        screen.dialogs.open({ kind: "tip_message", context, message: evt.event, recipient, ledger });
    }

    function rowOffers(
        context: MessageContext,
        evt: EventWrapper<Message>,
        failed: boolean,
        offered: MessageOffer,
    ): RowOffers {
        return {
            menu: offered.menu,
            retry: offered.actions.has("retry") ? () => run(context, "retry", evt, failed) : undefined,
        };
    }

    // the message whose menu (or emoji picker) is open, and where it is: what's picked acts there,
    // and the menu closes when another chat or thread opens
    let menu = $state<{
        context: MessageContext;
        evt: EventWrapper<Message>;
        failed: boolean;
        offered: MessageOffer;
        pos: MenuPos;
        pickerOnly: boolean;
    }>();

    function openMenu(
        current: ChatSummary,
        evt: EventWrapper<Message>,
        failed: boolean,
        confirmed: boolean,
        pos: MenuPos,
        pickerOnly: boolean,
    ) {
        const offered = offeredFor(current, evt, failed, confirmed);
        if (pickerOnly ? !offered.react : !offered.menu) return;
        // a guest's reaction asks them to sign in, before they pick one
        if (pickerOnly && signInFirst(client)) return;
        menu = { context: rowContext(evt), evt, failed, offered, pos, pickerOnly };
    }

    $effect.pre(() => {
        void contextKey;
        untrack(() => (menu = undefined));
    });

    // the open menu's items, in the app's words
    const messageItems = $derived.by(() => {
        if (menu === undefined) return [];
        const { context, evt, failed } = menu;
        return messageMenuItems(menu.offered.actions).map((item) =>
            item.action === "separator"
                ? { label: "", variant: "separator" as const }
                : {
                      label: $_(item.label),
                      variant: item.variant,
                      mask: item.mask,
                      onSelect: () => run(context, item.action, evt, failed),
                  },
        );
    });

    // the user's own reactions on the message whose menu is open
    const menuSelected = $derived(
        menu === undefined
            ? []
            : menu.evt.event.reactions
                  .filter((r) => r.userIds.has(me))
                  .map((r) => r.reaction),
    );

    // the message being deleted, once confirmed, and where it is (another chat may be open by then)
    let deleting = $state<{ context: MessageContext; evt: EventWrapper<Message> }>();

    // an action on a message, where it is
    // a guest is asked to sign in for what needs an account, and stays here (guestMessageAction)
    async function run(
        context: MessageContext,
        action: OfferedAction,
        evt: EventWrapper<Message>,
        failed: boolean,
    ) {
        if ($anonUserStore && guestMessageAction(action) === "sign_in") {
            askToSignIn(client);
            return;
        }
        const { chatId, threadRootMessageIndex } = context;
        const dialog = await runMessageAction(action, {
            client,
            context,
            threadRoot: thread?.event,
            openThread: (index) =>
                openThreadInColumn(screen.rightColumn, $chatListScopeStore.kind, chat.id, index),
            evt,
            failed,
            me,
            users: $allUsersStore,
            userGroups: $userGroupSummariesStore,
            cryptoLookup: $cryptoLookup,
            formatter: $_,
            locale: $locale,
            diamond: $isDiamondStore,
            confirmDelete: $confirmMessageDeletion,
        });
        if (dialog?.kind === "delete") deleting = { context, evt: dialog.evt };
        if (dialog?.kind === "forward") {
            screen.dialogs.open({ kind: "forward", message: dialog.evt.event });
        }
        if (dialog?.kind === "report") {
            screen.dialogs.open({
                kind: "report_message",
                chatId,
                messageId: dialog.evt.event.messageId,
                threadRootMessageIndex,
                canDelete: client.canDeleteOtherUsersMessages(chatId),
            });
        }
        if (dialog?.kind === "tip") {
            openTip(context, dialog.evt, lastCryptoSent.value ?? LEDGER_CANISTER_ICP);
        }
        if (dialog?.kind === "remind") {
            screen.dialogs.open({
                kind: "remind_message",
                ...reminderSubject({ chatId, threadRootMessageIndex }, dialog.evt),
            });
        }
    }

    // the composer starts again from the draft's text when something outside it writes the text
    // (a share taken in below): it reads the draft's text only as it mounts
    let composerGeneration = $state(0);

    // a daily puzzle result shared here (sharedToChatStore, from the puzzle's chat picker, which
    // has already asked in place of a staged transfer, prize or swap offer), taken into the draft
    // as this chat opens, or at once in the chat open already, and its text, if any, the draft's
    // (the composer starts again from it)
    $effect(() => {
        const shared = $sharedToChatStore;
        if (!sharedHere(shared, chat.id, thread !== undefined)) return;
        untrack(() => {
            sharedToChatStore.set(undefined);
            if (applyShared(localUpdates.draftMessages, context, shared)) composerGeneration++;
        });
    });

    function confirmDelete() {
        const confirmed = deleting;
        deleting = undefined;
        if (confirmed === undefined) return;
        void deleteMessage(client, confirmed.context, confirmed.evt);
    }

    // a reaction added or taken off (toggleReaction counts it towards the quick ones); a guest
    // (a chip, the hover bar's or the menu's) is asked to sign in
    function react(context: MessageContext, evt: EventWrapper<Message>, emoji: string) {
        if (signInFirst(client)) return;
        void toggleReaction(client, context, evt.event, emoji);
    }

    // the menu's emoji picker offers the composer's emoji, the custom packs among them; one from a
    // pack not bought yet offers to buy it, then reacts
    const pickerEmoji = new EmojiPickerEmoji(untrack(() => me));
    $effect(() => () => pickerEmoji.dispose());
    const reactionEmoji = $derived(
        pickerEmoji.source(customEmojiPacks(customEmojis, $premiumItemsStore), $_),
    );
    let buyingReaction = $state<{
        item: PremiumItem;
        reaction: string;
        context: MessageContext;
        evt: EventWrapper<Message>;
    }>();

    function reactionPicked(item: PickerEmojiItem) {
        if (menu === undefined) return;
        const { context, evt } = menu;
        const picked = pickedReaction(item, customEmojis);
        if (picked.kind === "react") {
            // Recent keeps it; toggleReaction counts it towards the favourites
            pickerEmoji.sections.picked(picked.reaction);
            react(context, evt, picked.reaction);
        } else if (picked.kind === "buy") {
            buyingReaction = { item: picked.item, reaction: picked.reaction, context, evt };
        }
    }

    function boughtReaction() {
        const bought = buyingReaction;
        buyingReaction = undefined;
        if (bought !== undefined) react(bought.context, bought.evt, bought.reaction);
    }

    // double-click to edit your own message or reply to someone else's (the "double-click to reply"
    // setting), not on the hover bar or a control in the message
    function doubleClick(
        context: MessageContext,
        e: MouseEvent,
        evt: EventWrapper<Message>,
        failed: boolean,
        offered: MessageOffer,
    ) {
        const target = e.target;
        // a guest's double-click is theirs (selecting a word), not a reply that asks to sign in
        if ($anonUserStore) return;
        if (
            target instanceof Element &&
            target.closest("[data-msg-acts],a,button,input,textarea,[role=button]") !== null
        ) {
            return;
        }
        const action = messageDoubleClickAction(
            $dclickReply,
            { mine: evt.event.sender === me, deleted: evt.event.deleted },
            offered.actions,
        );
        if (action !== undefined) void run(context, action, evt, failed);
    }

    // the message replied to or edited, tinted in the list
    const composingId = $derived(
        draft?.editingEvent?.event.messageId ?? draft?.replyingTo?.messageId,
    );

    // ── link previews ──

    // the sender can remove a preview from their own text message, once they've confirmed it, as
    // in the old trees
    let removingPreview = $state<{
        context: MessageContext;
        evt: EventWrapper<Message>;
        url: string;
    }>();

    function previewRemoval(where: MessageContext, evt: EventWrapper<Message>) {
        const msg = evt.event;
        if (!canRemovePreviews(msg, me)) return {};
        return {
            onRemovePreview: (index: number) => {
                const url = previewLink(msg, index);
                if (url !== undefined) removingPreview = { context: where, evt, url };
            },
        };
    }

    async function removePreview() {
        const removing = removingPreview;
        removingPreview = undefined;
        if (removing === undefined) return;
        const failure = await removeLinkPreview(
            client,
            removing.context,
            removing.evt,
            removing.url,
        );
        if (failure !== undefined) toastStore.showFailureToast(failure, undefined, toastPanel);
    }

    // a rich kind's controls (withHandlers), acting where its message is (a swap's accept or
    // cancel, a poll vote), and a voice message's playing state (read as it renders, so playing
    // doesn't redo the row)
    function withActions(where: MessageContext, row: MessageRow, msg: Message): GroupMessage {
        const handlers: MessageHandlers = {
            openMedia,
            openUrl: (url) => window.open(url, "_blank", "noopener"),
            swap: (m, content, action) => startSwap(where, m, content, action),
            swapDetails: ({ sender, messageId }, content) =>
                (swapDetails = { sender, messageId, content }),
            claim,
            claiming: (messageId) => $claimsStore.has(messageId),
            vote: (m, content, next) => vote(where, m, content, next),
            viewVotes: ({ sender, messageId }, content) =>
                (votesOf = { sender, messageId, content }),
            voteOnProposal: (m, content, adopt) => voteProposal(m, content, adopt),
            openProposal: (content) => window.open(proposalPage(client, content), "_blank", "noopener"),
            proposalSummary: (content) => (proposalSummary = content),
            expandProposal: (m) => client.toggleProposalFilterMessageExpansion(m.messageId, true),
            proposalCountdown: (content) =>
                proposalCountdown(content.proposal.deadline, $now500, ctx),
            // a result card's Play: today's puzzle of its game (?chit=puzzle:<gameId>)
            playPuzzle: (gameId) => openLinked({ kind: "puzzle", gameId }),
            download,
            get voice() {
                return voice;
            },
        };
        return withHandlers(row, msg, handlers, $cryptoLookup);
    }

    // a file is saved under its own name (saveFile)
    function download(content: FileContent) {
        const url = getProxyAdjustedBlobUrl(content.blobUrl);
        if (url !== undefined) void saveFile(url, content.name);
    }

    // a poll vote, if the poll can take one (votePoll), where the poll is; the vote shows at once,
    // as in the old trees
    async function vote(
        context: MessageContext,
        msg: Message,
        content: PollContent,
        next: number[],
    ) {
        const rootIndex = context.threadRootMessageIndex;
        if ((await votePoll(client, chat, me, msg, content, next, rootIndex)) === "failed") {
            toastStore.showFailureToast(i18nKey("poll.voteFailed"), undefined, toastPanel);
        }
    }

    // a public poll's who-voted list (never an anonymous poll's: pollVoters), as the votes are now
    let votesOf = $state.raw<OpenedMessage<PollContent>>();
    const pollVotes = $derived(
        votesOf === undefined
            ? undefined
            : pollVotesList(
                  contentNow(votesOf, events, thread),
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

    // a swap offer's details (who took it, its escrow transfers), as it is now
    let swapDetails = $state.raw<OpenedMessage<P2PSwapContent>>();

    function swapDetailsText(opened: OpenedMessage<P2PSwapContent>) {
        return swapOfferDetails(opened.sender, contentNow(opened, events, thread), {
            registry: $cryptoLookup,
            userName: (userId) => client.displayName($allUsersStore.get(userId)),
            text: (key, values) => $_(key, { values }),
        });
    }

    // a vote on a proposal (it shows at once); why it didn't go through, in a dialog or a toast, as
    // the old trees' proposal card said it
    let proposalProblem = $state<ProposalVoteProblem>();
    // a proposal whose summary is open (its card's Read summary)
    let proposalSummary = $state<ProposalContent>();

    async function voteProposal(msg: Message, content: ProposalContent, adopt: boolean) {
        const result = await voteOnProposal(client, chat.id, msg, content, adopt);
        if (result.kind === "problem") proposalProblem = result.problem;
        if (result.kind === "failed") {
            toastStore.showFailureToast(result.message, undefined, toastPanel);
        }
    }

    // a prize claim, from the reader's own click (claimPrize refuses any other)
    async function claim(msg: Message, e: MouseEvent) {
        if (chat.kind === "direct_chat") return;
        const failure = await claimPrizeFromClick(client, chat.id, msg.messageId, e);
        if (failure !== undefined) toastStore.showFailureToast(failure, undefined, toastPanel);
    }

    // accepting someone's swap offer (Diamond only: anyone else is offered the upgrade, as in the
    // old trees) or cancelling your own, once confirmed
    const swapFlow = new SwapOfferFlow(client);
    const swapQuestion = $derived(swapFlow.question);

    function startSwap(
        context: MessageContext,
        msg: Message,
        content: P2PSwapContent,
        action: "accept" | "cancel",
    ) {
        const started = swapFlow.start(
            context,
            msg,
            content,
            action,
            { me, diamond: $isDiamondStore, readonly: client.isChatReadOnly(chat.id) },
            $cryptoLookup,
        );
        if (started === "upgrade") publish("upgrade");
    }

    async function settleSwap() {
        const failure = await swapFlow.confirm();
        if (failure !== undefined) toastStore.showFailureToast(failure, undefined, toastPanel);
    }

    // one voice message plays at a time, and none once the chat or thread is left
    const voice = new VoicePlayer();
    $effect(() => {
        void contextKey;
        return () => voice.stop();
    });

    function isMessage(evt: EventWrapper<ChatEvent>): evt is EventWrapper<Message> {
        return evt.event.kind === "message";
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a file dropped anywhere on it) -->
<div
    class="area"
    ondragover={dragOver}
    ondragleave={(e) => {
        // leaving the area, not moving between its parts
        const to = e.relatedTarget;
        if (!(to instanceof Node && e.currentTarget.contains(to))) dragging = false;
    }}
    ondrop={(e) => drop(context, e)}>
    {#if dragging}
        <!-- TODO(design): no drop state in the design; the old DropTarget's words -->
        <div class="drop" aria-hidden="true">{$_("dropFile")}</div>
    {/if}
    {@render frame(messageList, messageComposer)}
</div>

{#snippet messageList()}
    {#if hiddenNotice !== undefined}
        <div class="state">
            <EmptyState
                preset="no-conversations"
                title={interpolateNewUi($_, hiddenNotice.title)}
                body={interpolateNewUi($_, hiddenNotice.body)}
                actionLabel=""
            />
        </div>
    {:else if external?.kind === "frame"}
        <div class="external">
            <iframe
                {...external.frame}
                use:externalContentHost={{
                    origin: external.origin,
                    src: external.frame.src,
                    username: $currentUserStore.username,
                    theme: $currentTheme,
                }}></iframe>
        </div>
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
    {:else if loading === "skeleton"}
        <MessagesSkeleton count={messageSkeletonRows(thread?.event.thread?.numberOfReplies)} />
    {:else}
        <div class="messages">
            {#if loading === "skeleton_over_list"}
                <!-- over the list, which loads the first messages under it -->
                <div class="skeleton-over"><MessagesSkeleton /></div>
            {/if}
            <!-- web/05: the date of the messages at the top stays pinned there, in the inline
                 dates' pill -->
            <div
                class="sticky-date"
                use:stickyDateTop={(top) => (stickyTop = top + STICKY_HANDOFF_OFFSET)}
            >
                {#if stickyDate !== undefined}
                    <UnreadDivider tone="neutral" label={dateLabel(stickyDate)} />
                {/if}
            </div>
            <ChatEventList
                bind:this={list}
                rootSelector={thread === undefined ? "conversation" : "thread"}
                {chat}
                threadRootEvent={thread}
                items={calls.items}
                {readonly}
                maintainScroll={thread === undefined}
                visible
                bind:initialised
                stickyDateElTop={stickyTop}
                bind:stickyDateTimestamp={stickyDate}
                viewportClass="message-list"
            >
                {#snippet row(item, args)}
                    {@render eventRow(item, args)}
                {/snippet}
                <!-- the last thing in the list, after the newest message, as a received run of
                     its own: it comes into view at the bottom and stays out of view below when
                     scrolled up (the list keeps the reading position as it comes and goes) -->
                {#snippet footer()}
                    {#if typingBubble !== undefined}
                        <div class="typing-bubble">
                            <TypingIndicator
                                variant="bubble"
                                names={typingNames}
                                showAvatar
                                avatarUrl={typingBubble.avatarUrl}
                                avatarColor={typingBubble.color} />
                        </div>
                    {/if}
                    <!-- where the strip shows who's typing, the room it rises into, always there
                         (so nothing moves as it comes and goes): it covers this, not the newest
                         message. Not under a preview's Join bar or a blocked entry: no strip there -->
                    {#if typingAt === "strip" && composerShown && block === undefined}
                        <div class="typing-room"></div>
                    {/if}
                {/snippet}
                {#snippet fabs({
                    showGoToTop,
                    showGoToBottom,
                    scrollToTop,
                    scrollToLast,
                    scrollToMention,
                })}
                    {@const jump = jumpToLatest(showGoToBottom, unreadToJumpTo)}
                    <!-- TODO(design): no go-to-mention button in the design or web/05; the old
                         lists', as go-to-latest -->
                    <div class="fabs">
                        {#if thread !== undefined && showGoToTop}
                            <IconButton
                                icon="arrow-up"
                                label="ui.exploreCommunities.backToTop"
                                onClick={scrollToTop}
                            />
                        {/if}
                        {#if firstUnreadMention !== undefined}
                            <IconButton
                                icon="at"
                                label={$_("goToFirstMention")}
                                onClick={() => scrollToMention(firstUnreadMention)}
                            />
                        {/if}
                        {#if jump.shown}
                            <IconButton
                                icon="arrow-down"
                                label={$_("goToLatestMessage")}
                                badge={jump.count}
                                onClick={scrollToLast}
                            />
                        {/if}
                    </div>
                {/snippet}
            </ChatEventList>
        </div>
    {/if}
{/snippet}

{#snippet eventRow(item: FlatChatItem, args: ChatEventListArgs)}
    {#if item.kind === "timeline_date"}
        <!-- the day pinned at the top is this one's: this one, scrolled up under it, isn't
             shown too -->
        <div class="date" class:pinned={stickyDate === item.timestamp}>
            <UnreadDivider tone="neutral" label={dateLabel(item.timestamp)} />
        </div>
    {:else if item.kind === "chat_start"}
        {#if chat.kind !== "direct_chat"}<ChatStart {chat} />{/if}
    {:else if item.kind === "event"}
        {@const evt = item.event}
        {#if isCallEvent(evt)}
            {@const msg = evt.event}
            {@const run = calls.runs.get(item.key)}
            {@const shown = run === undefined ? [evt] : runCalls(run)}
            <!-- a call is a centred pill in the timeline, not a bubble (web/05, web/12), with no
                 menu; a run of them one grouped pill, read as one -->
            <div
                class="call"
                data-index={shown.map((e) => e.event.messageIndex).join(" ")}
                use:observeRead={{
                    observer: args.messageObserver,
                    read: shown.every((e) => readByMe(e, args)),
                }}
            >
                {#if run !== undefined}
                    <CallEvent
                        calls={shown.map(overCall)}
                        onCallBack={() => pressCall("call_back", shown[shown.length - 1].event.content)} />
                {:else if callIsLive(msg)}
                    <CallEvent
                        state="live"
                        media={callMedia(msg.content)}
                        startedBy={msg.sender === me ? "You" : ctx.userName(msg.sender)}
                        faces={msg.content.participants.map(
                            (p) => ctx.avatar(p.userId) ?? ctx.face(p.userId),
                        )}
                        elapsed={formatClock(
                            (callLength(msg.content, evt.timestamp, $now500) ?? 0) / 1000,
                        )}
                        joined={inThisCall(msg)}
                        onJoin={() => pressCall("join", msg.content)}
                        onLeave={() => publish("hangup")} />
                {:else}
                    <CallEvent
                        {...overCall(evt)}
                        onCallBack={() => pressCall("call_back", msg.content)} />
                {/if}
            </div>
        {:else if isMessage(evt)}
            {@const msg = evt.event}
            {@const failed = args.isFailed($failedMessagesStore, evt)}
            {@const row = rows.row(item.key, evt, status(evt, args, failed), ctx)}
            {@const content = msg.content}
            {@const confirmed = args.isConfirmed($unconfirmedStore, evt)}
            {@const offered = offeredFor(chat, evt, failed, confirmed)}
            {@const actions = offered.actions}
            {@const where = rowContext(evt)}
            {@const offers = rowOffers(where, evt, failed, offered)}
            {@const swipeLeft = webMessageSwipeLeft(actions)}
            {@const markdown = bodyMarkdown(content, row.message)}
            {@const removed = platformRemovalText(msg, "/guidelines?section=3", ctx)}
            <!-- a text message's text as the old UI renders it: markdown, mentions, links, custom
                 emoji (a lone emoji is the bubble's own, large); a kind without a bubble of its
                 own, its words (a reminder's notes, the referral card's link) -->
            {#snippet body()}
                {#if markdown !== undefined}
                    <!-- the header search's words highlighted in the match shown (its text only,
                         not a quoted reply's, nor the sender's name); the Markdown stays the
                         body's first child, which ChatBubble places the time stamp by -->
                    <Markdown
                        text={markdown}
                        inline={content.kind === "text_content" ? !msg.blockLevelMarkdown : false}
                        highlight={failed
                            ? undefined
                            : searchTermIn(where, msg.messageIndex, args.focusIndex)} />
                {/if}
                {#if content.kind === "user_referral_card"}
                    <!-- the referral card's link to copy, and its QR code, as the profile's
                         invite section has them (the old card's) -->
                    <div class="referral">
                        <CopyButton
                            value={ctx.referralLink}
                            variant="text"
                            label={$_("native.invite.copyLink")} />
                        <div class="referral-qr"><InviteQrCode link={ctx.referralLink} /></div>
                    </div>
                {/if}
            {/snippet}
            {#snippet caption()}
                <Markdown text={captionMarkdown(content) ?? ""} inline={!msg.blockLevelMarkdown} />
            {/snippet}
            <!-- removed by the platform's moderators: the old words, with their link to the rules -->
            {#snippet removal()}
                <Markdown text={removed ?? ""} />
            {/snippet}
            {#snippet preview()}
                {#if content.kind === "daily_result"}
                    <DailyResultBoard {content} />
                {/if}
            {/snippet}
            <!-- the moderation channel's report cards, a bot's price chart and its game, which the
                 library leaves to the app (MessageGroup's customContent; L6c, #10806) -->
            {#snippet customCard(_: number)}
                {#if content.kind === "moderation_report_content"}
                    <ModerationReportCard {content} onOpenDialog={(d) => screen.dialogs.open(d)} />
                {:else if content.kind === "reported_message_content"}
                    <ReportedMessageCard {content} />
                {:else if content.kind === "price_chart_content"}
                    <PriceChartCard {content} />
                {:else if content.kind === "mini_app_content"}
                    <!-- its game is fixed for the card's life -->
                    {#key msg.messageId}
                        <MiniAppCard
                            {content}
                            messageContext={where}
                            messageId={msg.messageId}
                            senderId={msg.sender}
                            blockLevelMarkdown={msg.blockLevelMarkdown} />
                    {/key}
                {/if}
            {/snippet}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                class="row"
                class:starts={item.first}
                ondblclick={(e) => doubleClick(where, e, evt, failed, offered)}
                data-index={failed ? "" : msg.messageIndex}
                data-id={failed ? "" : msg.messageId}
                use:observeRead={{
                    observer: args.messageObserver,
                    read: readByMe(evt, args),
                }}
            >
                {#if firstUnread === msg.messageIndex && msg.sender !== me}
                    <div class="unread" class:fading={dividerFading}>
                        <div class="unread-inner">
                            <div class="unread-pad"><UnreadDivider /></div>
                        </div>
                    </div>
                {/if}
                <MessageGroup
                    describeReaction={(emoji) => reactedWith($_, emoji)}
                    side={row.side}
                    senderName={row.senderName}
                    color={row.color}
                    avatarUrl={row.avatarUrl}
                    avatarBadge={row.avatarBadge}
                    showAvatar={item.first}
                    showName={showsSenderName(item.first, chat.kind === "direct_chat")}
                    senderBadges={showsSenderName(item.first, chat.kind === "direct_chat")
                        ? senderBadges(ctx.relayed(msg.senderContext)?.userId ?? msg.sender)
                        : null}
                    senderBadgesMine={row.side === "sent"}
                    roleMarks={showsSenderName(item.first, chat.kind === "direct_chat")
                        ? roleMarks(msg.sender)
                        : undefined}
                    botBadge={sentByBot(msg) ? $_("bots.badge") : undefined}
                    avatarSpace
                    endsRun={item.last}
                    onSenderClick={(el) =>
                        el.dispatchEvent(
                            profileClickedEvent(
                                ctx.relayed(msg.senderContext)?.userId ?? msg.sender,
                            ),
                        )}
                    marked={(args.focusIndex === msg.messageIndex && !failed) ||
                    menu?.evt.event.messageId === msg.messageId ||
                    composingId === msg.messageId
                        ? 0
                        : -1}
                    activeMenu={menu !== undefined && menu.evt.event.messageId === msg.messageId
                        ? 0
                        : -1}
                    recentReactions={$quickReactions}
                    onMessageMenu={offered.menu
                        ? (_, pos) => openMenu(chat, evt, failed, confirmed, pos, false)
                        : undefined}
                    onReact={offered.react ? (_, emoji) => react(where, evt, emoji) : undefined}
                    onReactPicker={offered.react && offered.menu
                        ? (_, pos) => openMenu(chat, evt, failed, confirmed, pos, true)
                        : undefined}
                    onReply={actions.has("reply")
                        ? () => run(where, "reply", evt, failed)
                        : undefined}
                    onEdit={actions.has("edit") ? () => run(where, "edit", evt, failed) : undefined}
                    onSwipeLeft={swipeLeft === undefined
                        ? undefined
                        : () => run(where, swipeLeft, evt, failed)}
                    onTip={actions.has("tip")
                        ? (_, ledger) => openTip(where, evt, ledger)
                        : undefined}
                    messages={messagesFor(row, body, markdown !== undefined, evt, offers, preview, caption, removed === undefined ? undefined : removal)}
                    customContent={row.message.kind === "custom"
                        ? {
                              moderation_report_content: customCard,
                              reported_message_content: customCard,
                              price_chart_content: customCard,
                              mini_app_content: customCard,
                          }
                        : undefined}
                />
            </div>
        {:else if evt.event.kind === "aggregate_common_events"}
            {@const text = aggregateEventTextNewUi(evt.event, eventCtx)}
            {@const deleted = evt.event.messagesDeleted}
            {#if text.joined !== undefined || text.deleted !== undefined || text.rolesChanged.length > 0}
                <!-- TODO(design): no event line in the design; the old UI's -->
                <div
                    class="event"
                    data-index={deleted.length > 0 ? deleted.join(" ") : undefined}
                    use:observeRead={{
                        observer: args.messageObserver,
                        read: deleted.length === 0 || readByMe(evt, args),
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
                                class="expand"
                                title={$_("expandDeletedMessages")}
                                onclick={() => client.expandDeletedMessages(new Set(deleted))}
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
                <!-- TODO(design): no event line in the design or web/05; the old UI's, with its
                     date and time under it -->
                <div class="event">
                    <p class="event-line">
                        <Markdown suppressLinks {text} />
                    </p>
                    <p class="event-time">
                        {toLongDatetimeString(new Date(Number(evt.timestamp)), $locale ?? "en")}
                    </p>
                </div>
            {/if}
        {/if}
    {/if}
{/snippet}

{#snippet messageComposer()}
    {#if composerShown}
        <!-- the chat's own composer, or a thread's in the right column: what the toasts and the
             achievement toast play above (bottomAnchors) -->
        <div
            class="composer"
            {@attach bottomAnchorFor(thread === undefined ? "composer" : "rightComposer")}>
            <!-- one composer per chat or thread: it starts from that one's draft (again once
                 a share writes its text: composerGeneration) -->
            {#key `${contextKey}#${composerGeneration}`}
                <Composer
                    {block}
                    onSignIn={() => askToSignIn(client)}
                    onSuspension={() => screen.dialogs.open({ kind: "suspended" })}
                    preview={preview === undefined
                        ? undefined
                        : {
                              ...preview.props,
                              busy: isJoining(preview.bar.target),
                              onJoin: () => joinPreviewed(preview.bar),
                              // the bar shows Back whenever there's an onBack
                              onBack: preview.props.showBack
                                  ? () => leavePreview(preview.bar.target)
                                  : undefined,
                          }}
                    draft={composerStartText(draft)}
                    restore={composerRestore($draftRestoredStore, context)}
                    typingNames={typingAt === "strip" ? typingNames : []}
                    {notice}
                    ephemeral={ephemeralView}
                    onCloseEphemeral={() => ephemeral.close()}
                    {placeholder}
                    {textDisabled}
                    enterSends={$enterSend}
                    convertEmoticons={$convertEmoticons}
                    autofocus={focusEntryOnOpen($screenWidth, isTouchOnlyDevice)}
                    onDraft={(text) => localUpdates.draftMessages.setTextContent(context, text)}
                    onStartTyping={() => client.startTyping(chat.id, me, rootIndex)}
                    onStopTyping={() => client.stopTyping(chat.id, me, rootIndex)}
                    onSend={(text) => send(context, text)}
                    context={composing}
                    onCancelContext={() => cancelComposing(context, draft)}
                    onSubmitEdit={(text) => saveEdit(context, text)}
                    onJumpContext={composingIndex === undefined
                        ? undefined
                        : () => jumpToComposing(context, composingIndex)}
                    attachment={staged}
                    {attachKinds}
                    onFile={attachable ? (file) => attachFile(context, file) : undefined}
                    onBuild={(builder) => build(context, builder)}
                    onEditAttachment={() => editStaged(context)}
                    onRemoveAttachment={() =>
                        localUpdates.draftMessages.setAttachment(context, undefined)}
                    onVoice={canRecord && voiceMimeType !== undefined
                        ? (recording) => sendVoice(context, recording, voiceMimeType)
                        : undefined}
                    {voiceMimeType}
                    {voiceMaxBytes}
                    onMentionQuery={mentionQueried}
                    onVoiceActive={(active) => (voiceActive = active)}
                    {mentions}
                    resolveMention={(mention) => pickedMention(mentionCandidates, mention)}
                    onGif={gifsAllowed ? (content) => pickGif(context, content) : undefined}
                    onCommandQuery={commandQueried}
                    {commands}
                    onPickCommand={(command) => pickCommand(context, command)}
                    userId={me}
                    premiumItems={$premiumItemsStore}
                    chitBalance={$chitStateStore.chitBalance}
                    layout={thread === undefined ? "inline" : "auto"}
                />
            {/key}
        </div>
    {:else}
        <!-- a thread with no composer (a preview, a guest's included, or read only): the room
             under its last reply that the composer leaves above it (ComposerBar's padding) -->
        <div class="no-composer"></div>
    {/if}
{/snippet}

{#if menu !== undefined}
    {@const pos = menu.pos}
    <MessageActions
        open
        items={messageItems}
        point={pos.point ?? null}
        anchor={pos.anchor ?? null}
        align={pos.align ?? "end"}
        focus={pos.touch ?? false}
        focusRect={pos.rect}
        focusEl={pos.el ?? null}
        focusFirst={pos.keyboard ?? false}
        reactions={menu.offered.react && !pos.fromBar}
        pickerOnly={menu.pickerOnly}
        recent={$quickReactions}
        selected={menuSelected}
        onReact={(emoji) => menu !== undefined && react(menu.context, menu.evt, emoji)}
        emojiSource={reactionEmoji}
        onPickEmoji={reactionPicked}
        onClose={() => (menu = undefined)} />
{/if}
{#if buyingReaction !== undefined}
    <PremiumItemDialog
        item={buyingReaction.item}
        balance={$chitStateStore.chitBalance}
        onUse={boughtReaction}
        onClose={() => (buyingReaction = undefined)} />
{/if}
{#if commandForm !== undefined}
    <BotCommandDialog
        picker={commandPicker}
        command={commandForm.command}
        context={commandForm.context}
        {me}
        userName={(userId) => ctx.userName(userId)}
        onSent={(result) => void reportCommand(result)} />
{/if}

{#if deleting !== undefined}
    <!-- TODO(design): no delete confirm in the design; the old one's words -->
    <ConfirmDialog
        title={$_("deleteMessageConfirm")}
        confirmLabel={$_("deleteMessage")}
        onConfirm={confirmDelete}
        onClose={() => (deleting = undefined)}>
        <Toggle
            label={$_("install.dontShow")}
            on={!$confirmMessageDeletion}
            onChange={(on) => confirmMessageDeletion.set(!on)} />
    </ConfirmDialog>
{/if}
{#if proposalProblem !== undefined}
    <ProposalVoteDialog problem={proposalProblem} onClose={() => (proposalProblem = undefined)} />
{/if}
{#if proposalSummary !== undefined}
    <ProposalSummaryDialog
        content={proposalSummary}
        onClose={() => (proposalSummary = undefined)} />
{/if}
{#if removingPreview !== undefined}
    <ConfirmDialog
        title={$_("removePreviewQuestion")}
        confirmLabel={$_("remove")}
        onConfirm={removePreview}
        onClose={() => (removingPreview = undefined)}
    />
{/if}
{#if swapQuestion !== undefined}
    <ConfirmDialog
        title={interpolateNewUi($_, swapQuestion.title)}
        message={interpolateNewUi($_, swapQuestion.message)}
        confirmLabel={interpolateNewUi($_, swapQuestion.confirm)}
        cancelLabel={swapQuestion.dismiss && interpolateNewUi($_, swapQuestion.dismiss)}
        disabled={!swapQuestion.canConfirm}
        onConfirm={settleSwap}
        onClose={() => swapFlow.close()}
    />
{/if}
{#if viewing !== undefined}
    <MediaViewer
        {events}
        {ctx}
        opened={viewing}
        actions={viewerActions}
        onClose={() => (viewing = undefined)}
    />
{/if}
{#if pollVotes !== undefined}
    <PollVotesDialog votes={pollVotes} onClose={() => (votesOf = undefined)} />
{/if}
{#if swapDetails !== undefined}
    {@const details = swapDetailsText(swapDetails)}
    <SwapDetailsDialog
        title={details.title}
        steps={details.steps}
        onClose={() => (swapDetails = undefined)} />
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .area {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    // a file held over the messages
    .drop {
        position: absolute;
        inset: 0;
        z-index: 10;
        display: grid;
        place-items: center;
        pointer-events: none;
        background: var(--scrim);
        border: 2px dashed var(--accent);
        border-radius: var(--radius-lg);
        font: var(--weight-semibold) var(--text-lg) / 1.4 var(--font-sans);
        color: var(--ink);
    }

    .state {
        flex: 1;
        display: grid;
        place-items: center;
        min-height: 0;
    }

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

    // the message skeleton over a chat's list while its first messages load
    .skeleton-over {
        position: absolute;
        z-index: 2;
        inset: 0;
        display: flex;
        flex-direction: column;
        pointer-events: none;
    }

    .messages {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }

    // a DM's typing bubble (the library's, with the typer's avatar): a run of its own after the
    // newest message, standing apart from it as a new sender's run does (.row.starts)
    .typing-bubble {
        padding-block-start: var(--space-16);
    }

    // the typing strip's rise above the composer (ComposerBar's `.typing`: 24px tall, 6px of it
    // over the bar's own padding)
    .typing-room {
        height: var(--space-18);
    }

    .composer {
        flex: none;
    }

    .no-composer {
        flex: none;
        height: var(--space-12);
    }

    :global(.vcl-viewport.message-list) {
        flex: auto;
        padding: 0 var(--message-list-gutter, var(--space-24));
        overflow-x: hidden;
        overscroll-behavior-y: contain;
    }

    /* a message continuing its sender's run sits close under the one before it; a new run, a
       date or an event line stands apart */
    .row {
        padding-block-start: var(--space-6);
    }

    .row.starts,
    .event,
    .call,
    .date {
        padding-block-start: var(--space-16);
    }

    .date.pinned {
        visibility: hidden;
    }

    .referral {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-12);
        margin-block: var(--space-12) var(--space-4);
    }

    .referral-qr {
        width: 180px;
        height: 180px;
        padding: var(--space-8);
        border-radius: var(--radius-md);
        background: white;

        :global(img) {
            display: block;
            width: 100%;
            height: 100%;
        }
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

    // fades and folds away once it has been read past (UNREAD_DIVIDER_FADE_MS)
    .unread {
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

    .event-line {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    /* when it happened, smaller under it (the old UI's NonMessageEvent) */
    .event-time {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-xs) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    /* the deleted messages' line, which shows them */
    .expand {
        all: unset;
        cursor: pointer;
    }

    .expand:hover {
        text-decoration: underline;
    }

    /* go to the first unread mention, over go to the latest message */
    .fabs {
        position: absolute;
        inset-block-end: var(--space-16);
        inset-inline-end: var(--message-list-gutter, var(--space-24));
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    /* the day of the messages at the top of the list, over them, where a day's own pill sits in
       its row (16px down); none while that pill is below it (the list hands over to it) */
    .sticky-date {
        position: absolute;
        /* over a hovered group (MessageGroup's raised `z-index: 1`), so a hover can't bring lines
           over the pill; a group with an open popover (3) still goes over it */
        z-index: 2;
        inset-block-start: var(--space-16);
        inset-inline: 0;
        padding-inline: var(--message-list-gutter, var(--space-24));
        pointer-events: none;
    }
</style>
