import { dequal } from "dequal";
import {
    chatIdentifierToString,
    ChatMap,
    CommunityMap,
    emptyChatMetrics,
    MessageContextMap,
    MessageMap,
    nullMembership,
    ONE_MINUTE_MILLIS,
    ROLE_OWNER,
    SafeMap,
    type AccessGateConfig,
    type ChatIdentifier,
    type ChatListScope,
    type ChatSummary,
    type CommunityIdentifier,
    type CommunitySummary,
    type DirectChatIdentifier,
    type DirectChatSummary,
    type EventWrapper,
    type GrantedBotPermissions,
    type LocalPollVote,
    type LocalReaction,
    type Member,
    type Message,
    type MessageContent,
    type MessageContext,
    type MessageReminderCreatedContent,
    type MultiUserChat,
    type OgPreview,
    type OptionalChatPermissions,
    type OptionUpdate,
    type P2PSwapStatus,
    type QueuedSendExtras,
    type RehydratedMessagePreview,
    type SenderContext,
    type StoredFailedMessage,
    type StreakInsurance,
    type Tally,
    type ThreadSummary,
    type UnconfirmedMessageEvent,
    type UnconfirmedState,
    type UserGroupDetails,
    type VersionedRules,
    type WalletConfig,
    type WebhookDetails,
} from "@shared";
import { closeGap, type RemovedPlace } from "../utils/localMessageIndexes";
import { withPausedStores, writable } from "../utils/stores";
import { revokeObjectUrls } from "../utils/url";
import { chatDetailsLocalUpdates } from "./chat/detailsUpdates";
import {
    chatSummaryLocalUpdates,
    ChatSummaryUpdates,
    type ThreadFollow,
} from "./chat/summaryUpdates";
import { communityLocalUpdates } from "./community/detailUpdates";
import { communitySummaryLocalUpdates, CommunitySummaryUpdates } from "./community/summaryUpdates";
import { createDraftMessagesStore } from "./draft";
import { LocalChatMap, LocalCommunityMap, LocalMap } from "./map";
import {
    MessageLocalUpdates,
    messageLocalUpdates,
    type MessageDeleted,
} from "./message/localUpdates";
import { ChatLocalSet, LocalSet } from "./set";
import { scheduleUndo, type UndoLocalUpdate } from "./undo";
import {
    addToWritableLocalMap,
    addToWritableLocalSet,
    addToWritableMap,
    modifyWritable,
    modifyWritableMap,
    notEq,
    removeFromWritableLocalMap,
    removeFromWritableLocalSet,
    removeFromWritableMap,
} from "./utils";

function emptyUnconfirmed(): UnconfirmedState {
    return new Map<bigint, UnconfirmedMessageEvent>();
}

type FailedMessageState = Map<bigint, EventWrapper<Message>>;
type EphemeralState = Map<bigint, EventWrapper<Message>>;

// global local updates don't need the manager because they are not specific to a keyed entity (community, chat, message etc)
export class GlobalLocalState {
    #blockedDirectUsers = writable<LocalSet<string>>(new LocalSet(), undefined, notEq);
    #recentlySentMessages = writable<SafeMap<bigint, bigint>>(new SafeMap(), undefined, notEq);
    #ephemeral = writable<MessageContextMap<EphemeralState>>(
        new MessageContextMap(),
        undefined,
        notEq,
    );
    #unconfirmed = writable<MessageContextMap<UnconfirmedState>>(
        new MessageContextMap(),
        undefined,
        notEq,
    );
    #failedMessages = writable<MessageContextMap<FailedMessageState>>(
        new MessageContextMap(),
        undefined,
        notEq,
    );
    // The failed messages which are queued rather than failed: sent without a connection, they're
    // sent again once the app is back online (`OfflineSendQueue`), and show as sending meanwhile
    #queuedMessages = writable<MessageContextMap<Set<bigint>>>(
        new MessageContextMap(),
        undefined,
        notEq,
    );
    // What each queued message goes with, by its id, kept on the device with it (#10811)
    #queuedSendExtras = new Map<bigint, QueuedSendExtras>();
    readonly draftMessages = createDraftMessagesStore();
    readonly chats = writable<LocalChatMap<ChatSummary>>(new LocalChatMap(), undefined, notEq);
    readonly communities = writable<LocalCommunityMap<CommunitySummary>>(
        new LocalCommunityMap(),
        undefined,
        notEq,
    );
    readonly previewCommunities = writable<CommunityMap<CommunitySummary>>(
        new CommunityMap(),
        undefined,
        notEq,
    );
    readonly directChatBots = writable<LocalMap<string, GrantedBotPermissions>>(
        new LocalMap(),
        undefined,
        notEq,
    );
    #walletConfig = writable<WalletConfig | undefined>(undefined);
    #streakInsurance = writable<StreakInsurance | undefined>(undefined);
    #messageActivityFeedReadUpTo = writable<bigint | undefined>(undefined);
    readonly favourites = writable<ChatLocalSet>(new ChatLocalSet(), undefined, notEq);
    #uninitialisedDirectChats = writable<ChatMap<DirectChatSummary>>(
        new ChatMap(),
        undefined,
        notEq,
    );
    #groupChatPreviews = writable<ChatMap<MultiUserChat>>(new ChatMap(), undefined, notEq);

    // only used for testing
    clearAll() {
        this.#blockedDirectUsers.set(new LocalSet());
        this.#failedMessages.set(new MessageContextMap());
        this.#queuedMessages.set(new MessageContextMap());
        this.#queuedSendExtras.clear();
        this.#recentlySentMessages.set(new SafeMap());
        this.#ephemeral.set(new MessageContextMap());
        this.#unconfirmed.set(new MessageContextMap());
        this.chats.set(new LocalChatMap());
        this.communities.set(new LocalCommunityMap());
        this.previewCommunities.set(new CommunityMap());
        this.directChatBots.set(new LocalMap());
        this.#walletConfig.set(undefined);
        this.#streakInsurance.set(undefined);
        this.#messageActivityFeedReadUpTo.set(undefined);
        this.favourites.set(new ChatLocalSet());
        this.#uninitialisedDirectChats.set(new ChatMap());
        this.#groupChatPreviews.set(new ChatMap());
        messageLocalUpdates.set(new MessageMap());
        chatDetailsLocalUpdates.clearAll();
        chatSummaryLocalUpdates.set(new ChatMap());
        communityLocalUpdates.clear();
        communitySummaryLocalUpdates.set(new CommunityMap());
    }

    blockDirectUser(userId: string) {
        return addToWritableLocalSet(userId, this.#blockedDirectUsers);
    }

    unblockDirectUser(userId: string) {
        return removeFromWritableLocalSet(userId, this.#blockedDirectUsers);
    }

    get blockedDirectUsers() {
        return this.#blockedDirectUsers;
    }

    get unconfirmed() {
        return this.#unconfirmed;
    }

    /**
     * The failed messages kept on the device, as the session starts. With `queueing` (the new UIs)
     * the queued ones are queued again, with what they go with; the old UIs show them failed, with
     * Retry, as they always have.
     */
    initialiseFailedMessages(
        stored: MessageContextMap<Record<string, StoredFailedMessage>>,
        queueing: boolean,
    ) {
        const queued = new MessageContextMap<Set<bigint>>();
        const extras = new Map<bigint, QueuedSendExtras>();
        const failed = stored.map((context, rec) => {
            const messages = new Map<bigint, EventWrapper<Message>>();
            for (const [k, { queued: storedQueued, ...event }] of Object.entries(rec)) {
                const messageId = BigInt(k);
                messages.set(messageId, event);
                if (queueing && storedQueued !== undefined) {
                    const ids = queued.get(context) ?? new Set<bigint>();
                    ids.add(messageId);
                    queued.set(context, ids);
                    // kept by a version that didn't keep them: without mentions, nor rules
                    extras.set(
                        messageId,
                        storedQueued === true
                            ? { mentioned: [], acceptedRules: undefined }
                            : storedQueued,
                    );
                }
            }
            return messages;
        });
        this.#failedMessages.set(failed);
        this.#queuedMessages.set(queued);
        this.#queuedSendExtras = extras;
    }

    /**
     * A message sent without a connection: kept with the failed ones, but queued, not failed, with
     * what it goes with. It leaves the unconfirmed ones, keeping its pictures' object URLs, which it
     * goes on showing.
     */
    addQueuedMessage(
        key: MessageContext,
        message: EventWrapper<Message>,
        extras: QueuedSendExtras,
    ) {
        const messageId = message.event.messageId;
        this.#queuedSendExtras.set(messageId, extras);
        withPausedStores(() => {
            if (this.isUnconfirmed(key, messageId)) {
                this.#unconfirmed.update((map) => {
                    map.get(key)?.delete(messageId);
                    return map;
                });
            }
            this.addFailedMessage(key, message);
            this.#queuedMessages.update((map) => {
                const ids = map.get(key) ?? new Set<bigint>();
                ids.add(messageId);
                map.set(key, ids);
                return map;
            });
        });
    }

    isQueued(key: MessageContext, messageId: bigint): boolean {
        return this.#queuedMessages.value.get(key)?.has(messageId) ?? false;
    }

    get queuedMessages() {
        return this.#queuedMessages;
    }

    /** What a queued message goes with; undefined if it isn't queued. */
    queuedSendExtras(key: MessageContext, messageId: bigint): QueuedSendExtras | undefined {
        return this.isQueued(key, messageId) ? this.#queuedSendExtras.get(messageId) : undefined;
    }

    /** The queued messages, each with where it is. */
    allQueuedMessages(): { context: MessageContext; event: EventWrapper<Message> }[] {
        const queued: { context: MessageContext; event: EventWrapper<Message> }[] = [];
        for (const [context, ids] of this.#queuedMessages.value.entries()) {
            const failed = this.#failedMessages.value.get(context);
            for (const id of ids) {
                const event = failed?.get(id);
                if (event !== undefined) queued.push({ context, event });
            }
        }
        return queued;
    }

    /** A queued message which is to show as failed instead, with Retry. */
    unqueue(key: MessageContext, messageId: bigint) {
        if (!this.isQueued(key, messageId)) return;
        this.#queuedSendExtras.delete(messageId);
        this.#queuedMessages.update((map) => {
            const ids = map.get(key);
            ids?.delete(messageId);
            if (ids !== undefined && ids.size === 0) map.delete(key);
            return map;
        });
    }

    addFailedMessage(key: MessageContext, message: EventWrapper<Message>) {
        this.#failedMessages.update((map) => {
            const state = map.get(key) ?? new Map<bigint, EventWrapper<Message>>();
            state.set(message.event.messageId, message);
            map.set(key, state);
            return map;
        });
    }

    anyFailed(key: MessageContext): boolean {
        return (this.#failedMessages.value.get(key)?.size ?? 0) > 0;
    }

    isFailed(key: MessageContext, messageId: bigint): boolean {
        return this.#failedMessages.value.get(key)?.has(messageId) ?? false;
    }

    get failedMessages() {
        return this.#failedMessages;
    }

    failedMessagesForContext(key: MessageContext): EventWrapper<Message>[] {
        const state = this.#failedMessages.value.get(key);
        return state ? [...state.values()] : [];
    }

    /**
     * Moves the local messages (failed, queued and unconfirmed) after a deleted one down into its
     * place (`closeGap`), so that they go on showing. Returns the failed ones that moved, to be
     * kept on the device where they are now.
     */
    /**
     * Puts these failed (or queued) messages in place of the copies held, where they're held. A
     * recently sent one's local time, which orders it against messages still on their way, moves
     * with it.
     */
    replaceFailedMessages(key: MessageContext, messages: EventWrapper<Message>[]) {
        if (messages.length === 0) return;
        withPausedStores(() => {
            this.#failedMessages.update((map) => {
                const state = map.get(key);
                for (const m of messages) {
                    if (state?.has(m.event.messageId)) state.set(m.event.messageId, m);
                }
                return map;
            });
            this.#recentlySentMessages.update((map) => {
                for (const m of messages) {
                    if (map.has(m.event.messageId)) map.set(m.event.messageId, m.timestamp);
                }
                return map;
            });
        });
    }

    closeLocalGap(key: MessageContext, removed: RemovedPlace): EventWrapper<Message>[] {
        const moved: EventWrapper<Message>[] = [];
        withPausedStores(() => {
            this.#failedMessages.update((map) => {
                const state = map.get(key);
                for (const [id, msg] of state ?? []) {
                    const now = closeGap(msg, removed);
                    if (now !== msg) {
                        state!.set(id, now);
                        moved.push(now);
                    }
                }
                return map;
            });
            this.#unconfirmed.update((map) => {
                const state = map.get(key);
                for (const [id, msg] of state ?? []) {
                    const now = closeGap(msg, removed);
                    if (now !== msg) state!.set(id, now);
                }
                return map;
            });
        });
        return moved;
    }

    /**
     * `objectUrls`: "keep" when the message is being sent again, its copy on its way showing the
     * same pictures, which are revoked once that copy goes (#10811)
     */
    deleteFailedMessage(
        key: MessageContext,
        messageId: bigint,
        objectUrls: "revoke" | "keep" = "revoke",
    ) {
        this.unqueue(key, messageId);
        let deleted = false;
        this.#failedMessages.update((map) => {
            const state = map.get(key);
            if (state !== undefined) {
                deleted = this.#deleteLocalMessage(state, messageId, objectUrls);
            }
            return map;
        });
        return deleted;
    }

    addEphemeral(key: MessageContext, message: EventWrapper<Message>) {
        this.#ephemeral.update((map) => {
            const s = map.get(key) ?? new Map<bigint, EventWrapper<Message>>();
            s.set(message.event.messageId, message);
            map.set(key, s);
            return map;
        });
        // TODO - I don't think that we want ephemeral messages to automatically disappear
        // but we also don't want them to stay here forever do we?
        // return scheduleUndo(() => {
        //     this.#deleteLocalMessage(this.#ephemeral, key, message.event.messageId);
        // });
    }

    isEphemeral(key: MessageContext, messageId: bigint): boolean {
        return this.#ephemeral.value.get(key)?.has(messageId) ?? false;
    }

    get ephemeral() {
        return this.#ephemeral;
    }

    ephemeralMessages(key: MessageContext): EventWrapper<Message>[] {
        const state = this.#ephemeral.value.get(key);
        return state ? [...state.values()] : [];
    }

    #deleteLocalMessage<T extends EventWrapper<Message>>(
        state: Map<bigint, T>,
        messageId: bigint,
        objectUrls: "revoke" | "keep" = "revoke",
    ) {
        const msg = state.get(messageId);
        if (msg !== undefined) {
            if (objectUrls === "revoke") revokeObjectUrls(msg);
            state.delete(messageId);
            return true;
        }
        return false;
    }

    unconfirmedMessages(key: MessageContext): EventWrapper<Message>[] {
        const state = this.#unconfirmed.value.get(key);
        return state ? [...state.values()] : [];
    }

    addUnconfirmed(key: MessageContext, message: EventWrapper<Message>): UndoLocalUpdate {
        const messageId = message.event.messageId;
        return modifyWritableMap(
            key,
            (state) => {
                if (!state.has(messageId)) {
                    state.set(messageId, { ...message, accepted: false });
                    this.#recentlySentMessages.update((map) => {
                        map.set(messageId, message.timestamp);
                        return map;
                    });
                    return (state) => {
                        this.#deleteLocalMessage(state, messageId);
                        this.#recentlySentMessages.update((map) => {
                            map.delete(messageId);
                            return map;
                        });
                        return state;
                    };
                }
                return (state) => state;
            },
            this.#unconfirmed,
            emptyUnconfirmed,
            undefined,
            90_000,
        );
    }

    get recentlySentMessages() {
        return this.#recentlySentMessages;
    }

    overwriteUnconfirmedContent(
        key: MessageContext,
        messageId: bigint,
        content: MessageContent,
        senderContext?: SenderContext,
        blockLevelMarkdown?: boolean,
    ) {
        this.#unconfirmed.update((map) => {
            const state = map.get(key);
            if (state) {
                const msg = state.get(messageId);
                if (msg) {
                    state.set(messageId, {
                        ...msg,
                        event: {
                            ...msg.event,
                            content,
                            senderContext,
                            blockLevelMarkdown: blockLevelMarkdown ?? false,
                        },
                    });
                    map.set(key, state);
                }
            }
            return map;
        });
    }

    deleteUnconfirmed(key: MessageContext, messageId: bigint) {
        let deleted = false;
        if (this.#unconfirmed.value.get(key)?.has(messageId)) {
            this.#unconfirmed.update((map) => {
                const state = map.get(key);
                if (state !== undefined) {
                    deleted = this.#deleteLocalMessage(state, messageId);
                }
                return map;
            });
        }
        return deleted;
    }

    isUnconfirmed(key: MessageContext, messageId: bigint): boolean {
        return this.#unconfirmed.value.get(key)?.has(messageId) ?? false;
    }

    isPendingAcceptance(key: MessageContext, messageId: bigint): boolean {
        return this.#unconfirmed.value.get(key)?.get(messageId)?.accepted === false;
    }

    markUnconfirmedAccepted(key: MessageContext, messageId: bigint) {
        this.#unconfirmed.update((map) => {
            const state = map.get(key);
            if (state !== undefined) {
                const msg = state?.get(messageId);
                if (msg) {
                    msg.accepted = true;
                    map.set(key, state);
                }
            }
            return map;
        });
    }

    // only used for testing
    clearUnconfirmed() {
        this.#unconfirmed.set(new MessageContextMap());
    }

    get groupChatPreviews() {
        return this.#groupChatPreviews;
    }

    get uninitialisedDirectChats() {
        return this.#uninitialisedDirectChats;
    }

    addGroupPreview(chat: MultiUserChat) {
        // if we recently left the chat it *might* still be in the removed chats local updates
        // so we should remove it from there if it is in there
        this.undoRemoveChat(chat.id);
        return addToWritableMap(chat.id, chat, this.#groupChatPreviews, "never");
    }

    // Updates the preview wherever it's held, its own or among its previewed community's channels.
    // One that's no longer held (joined or closed, say) isn't brought back
    updateGroupPreview(chat: MultiUserChat): void {
        if (this.#groupChatPreviews.value.has(chat.id)) this.addGroupPreview(chat);
        if (chat.kind !== "channel") return;
        const community = this.getPreviewingCommunity({
            kind: "community",
            communityId: chat.id.communityId,
        });
        if (community === undefined) return;
        this.addCommunityPreview({
            ...community,
            channels: community.channels.map((c) =>
                c.id.channelId === chat.id.channelId ? chat : c,
            ),
        });
    }

    removeGroupPreview(chatId: ChatIdentifier) {
        removeFromWritableMap(chatId, this.#groupChatPreviews, "never");
    }

    addUninitialisedDirectChat(chatId: DirectChatIdentifier) {
        // opened again soon after it was removed, its removal mustn't hide it
        this.undoRemoveChat(chatId);
        this.#uninitialisedDirectChats.update((data) => {
            return data.set(chatId, {
                kind: "direct_chat",
                id: chatId,
                them: chatId,
                readByThemUpTo: undefined,
                latestMessage: undefined,
                latestEventIndex: 0,
                latestMessageIndex: undefined,
                lastUpdated: BigInt(Date.now()),
                dateCreated: BigInt(Date.now()),
                metrics: emptyChatMetrics(),
                eventsTTL: undefined,
                eventsTtlLastUpdated: BigInt(0),
                membership: {
                    ...nullMembership(),
                    role: ROLE_OWNER,
                },
            });
        });
        return () => {
            this.#uninitialisedDirectChats.update((data) => {
                data.delete(chatId);
                return data;
            });
        };
    }

    anyUninitialisedDirectChats(): boolean {
        return this.#uninitialisedDirectChats.value.size > 0;
    }

    removeUninitialisedDirectChat(chatId: ChatIdentifier): boolean {
        if (this.#uninitialisedDirectChats.value.has(chatId)) {
            this.#uninitialisedDirectChats.update((data) => {
                data.delete(chatId);
                return data;
            });
            return true;
        }
        return false;
    }

    anyCommunityPreviews(): boolean {
        return this.previewCommunities.value.size > 0;
    }

    isPreviewingCommunity(id: CommunityIdentifier) {
        return this.previewCommunities.value.has(id);
    }

    getPreviewingCommunity(id: CommunityIdentifier) {
        return this.previewCommunities.value.get(id);
    }

    addCommunityPreview(val: CommunitySummary) {
        return addToWritableMap(val.id, val, this.previewCommunities, "never");
    }

    removeChat(chatId: ChatIdentifier, timeout?: "never") {
        return removeFromWritableLocalMap(chatId, this.chats, timeout);
    }

    undoRemoveChat(chatId: ChatIdentifier): void {
        modifyWritable((d) => d.undoRemove(chatId), this.chats, "never");
    }

    addChat(chat: ChatSummary) {
        this.removeGroupPreview(chat.id);
        return addToWritableLocalMap(chat.id, chat, this.chats);
    }

    removeCommunityPreview(id: CommunityIdentifier) {
        return removeFromWritableMap(id, this.previewCommunities, "never");
    }

    addCommunity(val: CommunitySummary) {
        this.removeCommunityPreview(val.id);
        addToWritableLocalMap(val.id, val, this.communities);
        // undone in time, as the community is: a channel left would be back once its removal is
        modifyWritable((map) => {
            const undos = val.channels.map((c) => map.addOrUpdate(c.id, c));
            return () => undos.forEach((undo) => undo());
        }, this.chats);
    }

    // The user has been removed from a community: one they joined a moment ago is still held here
    undoAddCommunity({ communityId }: CommunityIdentifier): void {
        modifyWritable(
            (map) => map.undoAdds((id) => id.communityId === communityId),
            this.communities,
            undefined,
            "never",
        );
        modifyWritable(
            (map) => map.undoAdds((id) => id.kind === "channel" && id.communityId === communityId),
            this.chats,
            undefined,
            "never",
        );
    }

    get messageActivityFeedReadUpTo() {
        return this.#messageActivityFeedReadUpTo;
    }

    setMessageActivityFeedReadUpTo(val: bigint) {
        const prev = this.#messageActivityFeedReadUpTo.value;
        this.#messageActivityFeedReadUpTo.set(val);
        return scheduleUndo(() => {
            this.#messageActivityFeedReadUpTo.set(prev);
        });
    }

    get walletConfig() {
        return this.#walletConfig;
    }

    updateWalletConfig(val: WalletConfig) {
        const prev = this.#walletConfig.value;
        this.#walletConfig.set(val);
        return scheduleUndo(() => {
            this.#walletConfig.set(prev);
        });
    }

    get streakInsurance() {
        return this.#streakInsurance;
    }

    updateStreakInsurance(val: StreakInsurance) {
        const prev = this.#streakInsurance.value;
        this.#streakInsurance.set(val);
        return scheduleUndo(() => {
            this.#streakInsurance.set(prev);
        });
    }

    updateCommunityDisplayName(id: CommunityIdentifier, name?: string) {
        return this.#modifyCommunitySummaryUpdates(
            id,
            (upd) => {
                upd.displayName = name !== undefined ? { value: name } : "set_to_none";
                return (upd) => {
                    upd.displayName = undefined;
                    return upd;
                };
            },
            "updateCommunityDisplayName",
        );
    }

    updateCommunityMember(id: CommunityIdentifier, userId: string, member: Member) {
        return communityLocalUpdates.updateMember(id, userId, member);
    }

    blockCommunityUser(id: CommunityIdentifier, userId: string): UndoLocalUpdate {
        return communityLocalUpdates.blockUser(id, userId);
    }

    unblockCommunityUser(id: CommunityIdentifier, userId: string): UndoLocalUpdate {
        return communityLocalUpdates.unblockUser(id, userId);
    }

    removeCommunityMember(id: CommunityIdentifier, userId: string): UndoLocalUpdate {
        return communityLocalUpdates.removeMember(id, userId);
    }

    inviteCommunityUsers(id: CommunityIdentifier, userIds: string[]): UndoLocalUpdate {
        return communityLocalUpdates.inviteUsers(id, userIds);
    }

    uninviteCommunityUsers(id: CommunityIdentifier, userIds: string[]): UndoLocalUpdate {
        return communityLocalUpdates.uninviteUsers(id, userIds);
    }

    updateCommunityRules(id: CommunityIdentifier, rules: VersionedRules): UndoLocalUpdate {
        return communityLocalUpdates.updateRules(id, rules);
    }

    updateCommunityRulesAccepted(id: CommunityIdentifier, accepted: boolean): UndoLocalUpdate {
        return this.#modifyCommunitySummaryUpdates(
            id,
            (upd) => {
                upd.rulesAccepted = accepted;
                return (upd) => {
                    upd.rulesAccepted = undefined;
                    return upd;
                };
            },
            "updateCommunityRulesAccepted",
        );
    }

    deleteUserGroup(id: CommunityIdentifier, userGroupId: number): UndoLocalUpdate {
        return communityLocalUpdates.deleteUserGroup(id, userGroupId);
    }

    addOrUpdateUserGroup(id: CommunityIdentifier, userGroup: UserGroupDetails): UndoLocalUpdate {
        return communityLocalUpdates.addOrUpdateUserGroup(id, userGroup);
    }

    removeBotFromCommunity(id: CommunityIdentifier, botId: string): UndoLocalUpdate {
        return communityLocalUpdates.removeBot(id, botId);
    }

    favourite(id: ChatIdentifier): UndoLocalUpdate {
        return addToWritableLocalSet(id, this.favourites);
    }

    unfavourite(id: ChatIdentifier): UndoLocalUpdate {
        return removeFromWritableLocalSet(id, this.favourites);
    }

    installBotInCommunity(
        id: CommunityIdentifier,
        botId: string,
        perm: GrantedBotPermissions,
    ): UndoLocalUpdate {
        return communityLocalUpdates.installBot(id, botId, perm);
    }
    removeCommunity(id: CommunityIdentifier) {
        if (this.previewCommunities.value.get(id)) {
            return this.removeCommunityPreview(id);
        } else {
            return removeFromWritableLocalMap(id, this.communities);
        }
    }

    updateCommunityFrozen(id: CommunityIdentifier, frozen: boolean): UndoLocalUpdate {
        return this.#modifyCommunitySummaryUpdates(
            id,
            (upd) => {
                upd.frozen = frozen;
                return (upd) => {
                    upd.frozen = undefined;
                    return upd;
                };
            },
            "updateCommunityFrozen",
        );
    }

    updateCommunityIndex(id: CommunityIdentifier, index: number): UndoLocalUpdate {
        return this.#modifyCommunitySummaryUpdates(
            id,
            (upd) => {
                upd.index = index;
                return (upd) => {
                    upd.index = undefined;
                    return upd;
                };
            },
            "updateCommunityIndex",
            "never", // only we can set this so we never need to undo it
        );
    }

    // Chat stuff
    updateChatMember(
        id: ChatIdentifier,
        userId: string,
        existing: Member | undefined,
        updater: (m: Member) => Member,
    ) {
        return chatDetailsLocalUpdates.updateMember(id, userId, existing, updater);
    }

    blockChatUser(id: ChatIdentifier, userId: string): UndoLocalUpdate {
        return chatDetailsLocalUpdates.blockUser(id, userId);
    }

    unblockChatUser(id: ChatIdentifier, userId: string): UndoLocalUpdate {
        return chatDetailsLocalUpdates.unblockUser(id, userId);
    }

    removeChatMember(id: ChatIdentifier, userId: string): UndoLocalUpdate {
        return chatDetailsLocalUpdates.removeMember(id, userId);
    }

    addChatMember(id: ChatIdentifier, member: Member): UndoLocalUpdate {
        return chatDetailsLocalUpdates.addMember(id, member);
    }

    pinMessage(id: ChatIdentifier, messageIndex: number): UndoLocalUpdate {
        return chatDetailsLocalUpdates.pinMessage(id, messageIndex);
    }

    unpinMessage(id: ChatIdentifier, messageIndex: number): UndoLocalUpdate {
        return chatDetailsLocalUpdates.unpinMessage(id, messageIndex);
    }

    inviteChatUsers(id: ChatIdentifier, userIds: string[]): UndoLocalUpdate {
        return chatDetailsLocalUpdates.inviteUsers(id, userIds);
    }

    uninviteChatUsers(id: ChatIdentifier, userIds: string[]): UndoLocalUpdate {
        return chatDetailsLocalUpdates.uninviteUsers(id, userIds);
    }

    updateChatRules(id: ChatIdentifier, rules: VersionedRules): UndoLocalUpdate {
        return chatDetailsLocalUpdates.updateRules(id, rules);
    }

    removeBotFromChat(id: ChatIdentifier, botId: string): UndoLocalUpdate {
        return chatDetailsLocalUpdates.removeBot(id, botId);
    }

    installBotInChat(
        id: ChatIdentifier,
        botId: string,
        perm: GrantedBotPermissions,
    ): UndoLocalUpdate {
        return chatDetailsLocalUpdates.installBot(id, botId, perm);
    }

    addWebhookToChat(id: ChatIdentifier, webhook: WebhookDetails): UndoLocalUpdate {
        return chatDetailsLocalUpdates.addWebhook(id, webhook);
    }

    updateWebhook(id: ChatIdentifier, webhook: WebhookDetails): UndoLocalUpdate {
        return chatDetailsLocalUpdates.updateWebhook(id, webhook);
    }

    removeWebhookFromChat(id: ChatIdentifier, webhookId: string): UndoLocalUpdate {
        return chatDetailsLocalUpdates.removeWebhook(id, webhookId);
    }

    pinToScope(id: ChatIdentifier, scope: ChatListScope["kind"]): UndoLocalUpdate {
        return chatDetailsLocalUpdates.pinToScope(id, scope);
    }

    unpinFromScope(id: ChatIdentifier, scope: ChatListScope["kind"]): UndoLocalUpdate {
        return chatDetailsLocalUpdates.unpinFromScope(id, scope);
    }

    removeDirectChatBot(botId: string): UndoLocalUpdate {
        const undo1 = this.removeChat({ kind: "direct_chat", userId: botId });
        const undo2 = removeFromWritableLocalMap(botId, this.directChatBots);
        return () => {
            undo1();
            undo2();
        };
    }

    installDirectChatBot(botId: string, perm: GrantedBotPermissions): UndoLocalUpdate {
        return addToWritableLocalMap(botId, perm, this.directChatBots);
    }

    #modifyMessageUpdates(
        messageId: bigint,
        fn: (val: MessageLocalUpdates) => (v: MessageLocalUpdates) => MessageLocalUpdates,
        functionName: string | undefined,
        timeout?: number,
    ): UndoLocalUpdate {
        return modifyWritableMap(
            messageId,
            fn,
            messageLocalUpdates,
            () => new MessageLocalUpdates(),
            functionName && `${functionName}_${messageId}`,
            timeout,
            (upd) => upd.isEmpty(),
        );
    }

    #modifyCommunitySummaryUpdates(
        id: CommunityIdentifier,
        fn: (
            val: CommunitySummaryUpdates,
        ) => (v: CommunitySummaryUpdates) => CommunitySummaryUpdates,
        functionName: string,
        timeout?: number | "never",
    ): UndoLocalUpdate {
        return modifyWritableMap(
            id,
            fn,
            communitySummaryLocalUpdates,
            () => new CommunitySummaryUpdates(),
            `${functionName}_${id.communityId}`,
            timeout,
            (upd) => upd.isEmpty(),
        );
    }

    #modifyChatSummaryUpdates(
        id: ChatIdentifier,
        fn: (val: ChatSummaryUpdates) => (v: ChatSummaryUpdates) => ChatSummaryUpdates,
        functionName: string | undefined,
    ): UndoLocalUpdate {
        return modifyWritableMap(
            id,
            fn,
            chatSummaryLocalUpdates,
            () => new ChatSummaryUpdates(),
            functionName && `${functionName}_${chatIdentifierToString(id)}`,
            undefined,
            (upd) => upd.isEmpty(),
        );
    }

    /**
     * A field passed as `undefined` is left as it is. Each field is written, deduped and undone
     * on its own, so a mute of a chat and one of its @everyone can be pending together.
     */
    updateNotificationsMuted(
        id: ChatIdentifier,
        muted: boolean | undefined,
        atEveryoneMuted: boolean | undefined,
    ): UndoLocalUpdate {
        const set = (
            field: "notificationsMuted" | "atEveryoneMuted",
            value: boolean,
        ): UndoLocalUpdate =>
            this.#modifyChatSummaryUpdates(
                id,
                (upd) => {
                    upd[field] = value;
                    return (upd) => {
                        upd[field] = undefined;
                        return upd;
                    };
                },
                `updateNotificationsMuted_${field}`,
            );
        const undos: UndoLocalUpdate[] = [];
        if (muted !== undefined) undos.push(set("notificationsMuted", muted));
        if (atEveryoneMuted !== undefined) undos.push(set("atEveryoneMuted", atEveryoneMuted));
        return () => undos.forEach((undo) => undo());
    }

    updateArchived(id: ChatIdentifier, archived: boolean): UndoLocalUpdate {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                upd.archived = archived;
                return (upd) => {
                    upd.archived = undefined;
                    return upd;
                };
            },
            "updateArchived",
        );
    }

    updateLatestMessage(id: ChatIdentifier, message: EventWrapper<Message>): UndoLocalUpdate {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                if (!dequal(upd.latestMessage, message)) {
                    upd.latestMessage = message;
                    return (upd) => {
                        if (upd.latestMessage !== undefined) {
                            revokeObjectUrls(upd.latestMessage);
                        }
                        upd.latestMessage = undefined;
                        return upd;
                    };
                }
                return (upd) => upd;
            },
            "updateLatestMessage",
        );
    }

    updateChatRulesAccepted(id: ChatIdentifier, rulesAccepted: boolean): UndoLocalUpdate {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                upd.rulesAccepted = rulesAccepted;
                return (upd) => {
                    upd.rulesAccepted = undefined;
                    return upd;
                };
            },
            "updateChatRulesAccepted",
        );
    }

    updateDirectChatProperties(id: DirectChatIdentifier, eventsTTL?: OptionUpdate<bigint>) {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                upd.eventsTTL = eventsTTL;
                return (upd) => {
                    upd.eventsTTL = undefined;
                    return upd;
                };
            },
            "updateDirectChatProperties",
        );
    }

    updateChatProperties(
        id: ChatIdentifier,
        name?: string,
        description?: string,
        permissions?: OptionalChatPermissions,
        gateConfig?: AccessGateConfig,
        eventsTTL?: OptionUpdate<bigint>,
        isPublic?: boolean,
    ) {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                upd.name = name;
                upd.description = description;
                upd.permissions = permissions;
                upd.gateConfig = gateConfig;
                upd.eventsTTL = eventsTTL;
                upd.isPublic = isPublic;
                return (upd) => {
                    upd.name = undefined;
                    upd.description = undefined;
                    upd.permissions = undefined;
                    upd.gateConfig = undefined;
                    upd.eventsTTL = undefined;
                    upd.isPublic = undefined;
                    return upd;
                };
            },
            "updateChatProperties",
        );
    }

    updateChatFrozen(id: ChatIdentifier, frozen: boolean): UndoLocalUpdate {
        return this.#modifyChatSummaryUpdates(
            id,
            (upd) => {
                upd.frozen = frozen;
                return (upd) => {
                    upd.frozen = undefined;
                    return upd;
                };
            },
            "updateChatFrozen",
        );
    }

    // message updates
    markMessageContentEdited(msg: Message, blockLevelMarkdown?: boolean): UndoLocalUpdate {
        return this.#modifyMessageUpdates(
            msg.messageId,
            (upd) => {
                upd.editedContent = msg.content;
                upd.blockLevelMarkdown = blockLevelMarkdown;
                return (upd) => {
                    upd.editedContent = undefined;
                    upd.blockLevelMarkdown = undefined;
                    return upd;
                };
            },
            "markMessageContentEdited",
        );
    }

    markCancelledReminder(messageId: bigint, content: MessageReminderCreatedContent) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.cancelledReminder = content;
                return (upd) => {
                    upd.cancelledReminder = undefined;
                    return upd;
                };
            },
            "markCancelledReminder",
        );
    }

    markMessageDeleted(messageId: bigint, userId: string) {
        return this.#markMessageDeletedUndeleted(
            messageId,
            { deletedBy: userId, timestamp: BigInt(Date.now()) },
            undefined,
            undefined,
        );
    }

    markMessageUndeleted(messageId: bigint, content?: MessageContent) {
        return this.#markMessageDeletedUndeleted(messageId, undefined, content, undefined);
    }

    markMessageContentRevealed(messageId: bigint, content: MessageContent) {
        return this.#markMessageDeletedUndeleted(messageId, undefined, undefined, content);
    }

    /**
     * A revealed deleted message hidden again (the new UIs' Hide): the revealed content dropped,
     * and the message shown deleted (`deleted`, who deleted it and when) until the server says so.
     */
    markMessageContentHidden(messageId: bigint, deleted: MessageDeleted | undefined) {
        return this.#markMessageDeletedUndeleted(messageId, deleted, undefined, undefined);
    }

    markBlockedMessageRevealed(messageId: bigint) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.hiddenMessageRevealed = true;
                return (upd) => {
                    upd.hiddenMessageRevealed = undefined;
                    return upd;
                };
            },
            "markBlockedMessageRevealed",
        );
    }

    markLinkRemoved(messageId: bigint, ogPreviews?: OgPreview[]) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.ogPreviews = ogPreviews;
                return (upd) => {
                    upd.ogPreviews = undefined;
                    return upd;
                };
            },
            "markLinkRemoved",
        );
    }

    setEditedOgPreviews(messageId: bigint, ogPreviews: OgPreview[]): UndoLocalUpdate {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.ogPreviews = ogPreviews;
                return (upd) => {
                    upd.ogPreviews = undefined;
                    return upd;
                };
            },
            "setEditedOgPreviews",
        );
    }

    // The content of an edit to the message that hasn't yet been refused or expired
    editedContent(messageId: bigint): MessageContent | undefined {
        return messageLocalUpdates.value.get(messageId)?.editedContent;
    }

    setEditedMessagePreviews(
        messageId: bigint,
        messagePreviews: RehydratedMessagePreview[],
    ): UndoLocalUpdate {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.messagePreviews = messagePreviews;
                return (upd) => {
                    upd.messagePreviews = undefined;
                    return upd;
                };
            },
            "setEditedMessagePreviews",
        );
    }

    // The og previews and the message previews are each looked up when a message is sent, and
    // arrive separately
    setUnconfirmedPreviews(
        key: MessageContext,
        messageId: bigint,
        previews: { ogPreviews: OgPreview[] } | { messagePreviews: RehydratedMessagePreview[] },
    ) {
        this.#unconfirmed.update((map) => {
            const state = map.get(key);
            if (state) {
                const msg = state.get(messageId);
                if (msg) {
                    state.set(messageId, {
                        ...msg,
                        event: { ...msg.event, ...previews },
                    });
                    map.set(key, state);
                }
            }
            return map;
        });
    }

    markReaction(messageId: bigint, reaction: LocalReaction) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.reactions.push(reaction);
                return (upd) => {
                    upd.reactions = [];
                    return upd;
                };
            },
            "markReaction",
        );
    }

    markTip(messageId: bigint, ledger: string, userId: string, amount: bigint) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                let map = upd.tips.get(ledger);
                if (map === undefined) {
                    map = new Map();
                    upd.tips.set(ledger, map);
                }

                const currentAmount = map.get(userId);
                if (currentAmount === undefined) {
                    map.set(userId, amount);
                } else {
                    map.set(userId, currentAmount + amount);
                }

                if ((map.get(userId) ?? 0) <= 0n) {
                    map.delete(userId);
                }

                if (map.size === 0) {
                    upd.tips.delete(ledger);
                }
                return (upd) => {
                    upd.tips = new Map();
                    return upd;
                };
            },
            "markTip",
        );
    }

    markPrizeClaimed(messageId: bigint) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.prizeClaimed = true;
                return (upd) => {
                    upd.prizeClaimed = undefined;
                    return upd;
                };
            },
            "markPrizeClaimed",
        );
    }

    markProposalTallyUpdated(messageId: bigint, tally: Tally) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.proposalTally = tally;
                return (upd) => {
                    upd.proposalTally = undefined;
                    return upd;
                };
            },
            "markProposalTallyUpdated",
            5 * ONE_MINUTE_MILLIS,
        );
    }

    setP2PSwapStatus(messageId: bigint, status: P2PSwapStatus) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.p2pSwapStatus = status;
                return (upd) => {
                    upd.p2pSwapStatus = undefined;
                    return upd;
                };
            },
            "setP2PSwapStatus",
        );
    }

    markPollVote(messageId: bigint, vote: LocalPollVote) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.pollVotes.push(vote);
                return (upd) => {
                    upd.pollVotes = [];
                    return upd;
                };
            },
            "markPollVote",
        );
    }

    markThreadSummaryUpdated(messageId: bigint, summaryUpdates: Partial<ThreadSummary>) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.threadSummary = { ...upd.threadSummary, ...summaryUpdates };
                return (upd) => {
                    upd.threadSummary = undefined;
                    return upd;
                };
            },
            "markThreadSummaryUpdated",
        );
    }

    /**
     * A thread followed or unfollowed: its root says so, and one that's unfollowed leaves its
     * chat's followed threads. One that's followed joins them with the next sync.
     */
    updateThreadFollowed(
        id: ChatIdentifier,
        { messageId, messageIndex }: Pick<Message, "messageId" | "messageIndex">,
        followed: boolean,
    ): UndoLocalUpdate {
        const change: ThreadFollow = { messageIndex, followed };
        const add = <T extends { threadFollows: ThreadFollow[] }>(upd: T) => {
            upd.threadFollows = [...upd.threadFollows, change];
            return (upd: T) => {
                upd.threadFollows = upd.threadFollows.filter((f) => f !== change);
                return upd;
            };
        };
        // each is undone on its own, whatever came after it, so they aren't deduped
        const undoRoot = this.#modifyMessageUpdates(messageId, add, undefined);
        const undoChat = this.#modifyChatSummaryUpdates(id, add, undefined);
        return () => {
            undoRoot();
            undoChat();
        };
    }

    /**
     * A sync brought the chat: the unfollowed threads it no longer lists needn't be hidden any
     * more, so that one followed again (by a mention, or a reply) shows.
     */
    unfollowedThreadsSynced(chat: ChatSummary) {
        const follows = chatSummaryLocalUpdates.value.get(chat.id)?.threadFollows ?? [];
        if (follows.length === 0) return;
        const listed = new Set(chat.membership.latestThreads.map((t) => t.threadRootMessageIndex));
        const left = follows.filter((f) => f.followed || listed.has(f.messageIndex));
        if (left.length === follows.length) return;
        chatSummaryLocalUpdates.update((map) => {
            const upd = map.get(chat.id);
            // left there even if it's empty now: the undo still to come drops it
            if (upd !== undefined) upd.threadFollows = left;
            return map;
        });
    }

    #markMessageDeletedUndeleted(
        messageId: bigint,
        deleted: MessageDeleted | undefined,
        undeletedContent: MessageContent | undefined,
        revealedContent: MessageContent | undefined,
    ) {
        return this.#modifyMessageUpdates(
            messageId,
            (upd) => {
                upd.deleted = deleted;
                upd.undeletedContent = undeletedContent;
                upd.revealedContent = revealedContent;
                return (upd) => {
                    upd.deleted = undefined;
                    upd.undeletedContent = undefined;
                    upd.revealedContent = undefined;
                    return upd;
                };
            },
            "markMessageDeletedUndeleted",
        );
    }
}

export const localUpdates = new GlobalLocalState();
