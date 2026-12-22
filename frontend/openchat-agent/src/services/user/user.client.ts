import type { HttpAgent, Identity } from "@icp-sdk/core/agent";
import {
    encodeIcrcAccount,
    getContentAsText,
    MAX_EVENTS,
    MAX_MESSAGES,
    offline,
    random32,
    Stream,
    toBigInt32,
    userCanisterId,
    type AcceptP2PSwapResponse,
    type AddRemoveReactionResponse,
    type ArchiveChatResponse,
    type BlobReference,
    type BlockUserResponse,
    type CancelP2PSwapResponse,
    type CheckPinNumberResponse,
    type CandidateGroupChat,
    type ChatEvent,
    type ChatIdentifier,
    type ChitEventsRequest,
    type ChitEventsResponse,
    type ClaimDailyChitResponse,
    type CommunityIdentifier,
    type CommunitySummary,
    type CreateCommunityResponse,
    type CreateGroupResponse,
    type CryptocurrencyDetails,
    type DeleteCommunityResponse,
    type DeleteCryptoAccountResponse,
    type DeletedDirectMessageResponse,
    type DeleteGroupResponse,
    type DeleteMessageResponse,
    type DirectChatIdentifier,
    type EditMessageResponse,
    type EventsResponse,
    type EventWrapper,
    type ExchangeTokenSwapArgs,
    type GrantedBotPermissions,
    type InitialStateResponse,
    type JoinVideoCallResponse,
    type LeaveCommunityResponse,
    type LeaveGroupResponse,
    type ManageFavouritesResponse,
    type MarkReadRequest,
    type MarkReadResponse,
    type Message,
    type MessageContent,
    type MessageActivityFeedResponse,
    type MessageContext,
    type NamedAccount,
    type OCError,
    type OptionUpdate,
    type PayForStreakInsuranceResponse,
    type PendingCryptocurrencyTransfer,
    type PinChatResponse,
    type PublicProfile,
    type Rules,
    type SaveCryptoAccountResponse,
    type SearchDirectChatResponse,
    type SendMessageResponse,
    type SetBioResponse,
    type SetMessageReminderResponse,
    type SetPinNumberResponse,
    type Success,
    type ThreadRead,
    type TipMessageResponse,
    type ToggleMuteNotificationResponse,
    type UnblockUserResponse,
    type UndeleteMessageResponse,
    type RecordedTokenSwap,
    type UnpinChatResponse,
    type UpdatesResponse,
    type Verification,
    type WalletConfig,
    type ReportReason,
} from "@shared";
import type { AgentConfig } from "../../config";
import {
    SuccessOnly,
    Empty as TEmpty,
    TokenInfo,
    UnitResult,
    UserAcceptP2pSwapArgs,
    UserAcceptP2pSwapResponse,
    UserAddHotGroupExclusionsArgs,
    UserAddReactionArgs,
    UserArchiveUnarchiveChatsArgs,
    UserArchiveUnarchiveChatsResponse,
    UserBioArgs,
    UserBioResponse,
    UserBlockUserArgs,
    UserCancelMessageReminderArgs,
    UserCancelP2pSwapArgs,
    UserChatInList,
    UserCheckPinNumberArgs,
    UserMarkTokenSwapCompletedArgs,
    UserMarkTokenSwapStartedArgs,
    UserChitEventsArgs,
    UserChitEventsResponse,
    UserClaimDailyChitArgs,
    UserClaimDailyChitResponse,
    UserConfigureWalletArgs,
    UserCreateCommunityArgs,
    UserCreateCommunityResponse,
    UserCreateGroupArgs,
    UserCreateGroupResponse,
    UserDeleteCommunityArgs,
    UserDeleteDirectChatArgs,
    UserDeletedMessageArgs,
    UserDeletedMessageResponse,
    UserDeleteGroupArgs,
    UserDeleteMessagesArgs,
    UserDeleteSavedCryptoAccountArgs,
    UserEditMessageTextArgs,
    UserEventsArgs,
    UserEventsByIndexArgs,
    UserEventsResponse,
    UserEventsWindowArgs,
    UserGenerateBtcAddressResponse,
    UserGenerateOneSecAddressResponse,
    UserGenerateSolAddressResponse,
    UserInitialStateResponse,
    UserJoinVideoCallArgs,
    UserLeaveCommunityArgs,
    UserLeaveGroupArgs,
    UserLocalUserIndexResponse,
    UserManageFavouriteChatsArgs,
    UserMarkAchievementsSeenArgs,
    UserMarkMessageActivityFeedReadArgs,
    UserMarkReadArgs,
    UserMarkReadChannelMessagesRead,
    UserMarkReadChatMessagesRead,
    UserMessageActivityFeedArgs,
    UserMessageActivityFeedResponse,
    UserMessagesByMessageIndexArgs,
    UserMessagesByMessageIndexResponse,
    UserMuteNotificationsArgs,
    UserNamedAccount,
    UserPayForStreakInsuranceArgs,
    UserPinChatArgs,
    UserPublicProfileArgs,
    UserPublicProfileResponse,
    UserRemoveReactionArgs,
    UserReportMessageArgs,
    UserSavedCryptoAccountsResponse,
    UserSearchMessagesArgs,
    UserSearchMessagesResponse,
    UserSendMessageArgs,
    UserSendMessageResponse,
    UserSetAvatarArgs,
    UserSetBioArgs,
    UserSetCommunityIndexesArgs,
    UserSetMessageReminderArgs,
    UserSetMessageReminderResponse,
    UserSetPinNumberArgs,
    UserSetProfileBackgroundArgs,
    UserTipMessageArgs,
    UserTipMessageResponse,
    UserTokenSwapsArgs,
    UserTokenSwapsResponse,
    UserUnfinishedTokenSwapsResponse,
    UserUnblockUserArgs,
    UserUndeleteMessagesArgs,
    UserUndeleteMessagesResponse,
    UserUnpinChatArgs,
    UserUpdateBotArgs,
    UserUpdateBtcBalanceArgs,
    UserUpdateChatSettingsArgs,
    UserUpdateSolBalanceArgs,
    UserUpdatesArgs,
    UserUpdatesResponse,
} from "../../typebox";
import type { ChatsDb } from "../../utils/chatsDb";
import {
    apiOptionUpdateV2,
    identity,
    mapOptional,
    principalBytesToString,
    principalStringToBytes,
    toVoid,
} from "../../utils/mapping";
import type { UserDb } from "../../utils/userCache";
import { SingleCanisterMsgpackAgent } from "../canisterAgent/msgpack";
import type { IChatEventsReader } from "../common/chatEvents";
import {
    acceptP2PSwapSuccess,
    addressToIcrcAccount,
    apiChatIdentifier,
    apiCommunityPermissions,
    apiExternalBotPermissions,
    apiGroupPermissions,
    apiMaybeAccessGateConfig,
    apiMessageContent,
    apiReplyContextArgs,
    createGroupSuccess,
    deletedMessageSuccess,
    getEventsSuccess,
    getMessagesSuccess,
    isSuccess,
    mapResult,
    throwIfReplicaNotUpToDate,
    transferFrom,
    undeleteMessageSuccess,
    unitResult,
    apiOgPreview,
    apiReportReason,
} from "../common/chatMappersV2";
import { DataClient } from "../data/data.client";
import {
    apiExchangeArgs,
    apiVerification,
    apiWalletConfig,
    archiveChatResponse,
    chitEventsResponse,
    claimDailyChitResponse,
    createCommunitySuccess,
    getUpdatesResponse,
    initialStateResponse,
    messageActivityFeedResponse,
    publicProfileResponse,
    savedCryptoAccountsResponse,
    searchDirectChatSuccess,
    sendMessageResponse,
    tipMessageResponse,
    tokenSwapsResponse,
    unfinishedTokenSwapsResponse,
} from "./mappersV2";

export class UserClient
    extends SingleCanisterMsgpackAgent
    implements IChatEventsReader<DirectChatIdentifier>
{
    userId: string;

    constructor(
        userId: string,
        identity: Identity,
        agent: HttpAgent,
        private config: AgentConfig,
        private readonly chatsDb: ChatsDb,
        private readonly userDb: UserDb,
    ) {
        // A MultiUser canister holds many users, so the canister is not the user id
        super(identity, agent, userCanisterId(userId).toText(), "User");
        this.userId = userId;
    }

    manageFavouriteChats(
        toAdd: ChatIdentifier[],
        toRemove: ChatIdentifier[],
    ): Promise<ManageFavouritesResponse> {
        return this.update(
            "manage_favourite_chats",
            {
                to_add: toAdd.map(apiChatIdentifier),
                to_remove: toRemove.map(apiChatIdentifier),
            },
            unitResult,
            UserManageFavouriteChatsArgs,
            UnitResult,
        );
    }

    getInitialState(): Promise<InitialStateResponse> {
        return this.query(
            "initial_state",
            {},
            initialStateResponse,
            TEmpty,
            UserInitialStateResponse,
        );
    }

    getUpdates(updatesSince: bigint): Promise<UpdatesResponse> {
        const args = {
            updates_since: updatesSince,
        };
        return this.query(
            "updates",
            args,
            getUpdatesResponse,
            UserUpdatesArgs,
            UserUpdatesResponse,
        );
    }

    createCommunity(
        community: CommunitySummary,
        rules: Rules,
        defaultChannels: string[],
        defaultChannelRules: Rules,
    ): Promise<CreateCommunityResponse> {
        return this.update(
            "create_community",
            {
                is_public: community.public,
                name: community.name,
                description: community.description,
                history_visible_to_new_joiners: community.historyVisible,
                avatar: mapOptional(community.avatar?.blobData, (data) => {
                    return {
                        id: BigInt(random32()),
                        data,
                        mime_type: "image/jpg",
                    };
                }),
                banner: mapOptional(community.banner?.blobData, (data) => {
                    return {
                        id: BigInt(random32()),
                        data,
                        mime_type: "image/jpg",
                    };
                }),
                permissions: apiCommunityPermissions(community.permissions),
                rules,
                gate_config: apiMaybeAccessGateConfig(community.gateConfig),
                default_channels: defaultChannels,
                default_channel_rules: defaultChannelRules,
                primary_language: community.primaryLanguage,
            },
            (resp) => {
                return mapResult(resp, createCommunitySuccess);
            },
            UserCreateCommunityArgs,
            UserCreateCommunityResponse,
        );
    }

    createGroup(group: CandidateGroupChat): Promise<CreateGroupResponse> {
        return this.update(
            "create_group",
            {
                is_public: group.public,
                name: group.name,
                description: group.description,
                history_visible_to_new_joiners: group.historyVisible,
                avatar: mapOptional(group.avatar?.blobData, (data) => {
                    return {
                        id: BigInt(random32()),
                        data,
                        mime_type: "image/jpg",
                    };
                }),
                permissions_v2: apiGroupPermissions(group.permissions),
                rules: group.rules,
                gate_config: apiMaybeAccessGateConfig(group.gateConfig),
                events_ttl: group.eventsTTL,
                messages_visible_to_non_members: group.messagesVisibleToNonMembers,
            },
            (resp) => mapResult(resp, createGroupSuccess),
            UserCreateGroupArgs,
            UserCreateGroupResponse,
        );
    }

    deleteGroup(chatId: string): Promise<DeleteGroupResponse> {
        return this.update(
            "delete_group",
            {
                chat_id: principalStringToBytes(chatId),
            },
            unitResult,
            UserDeleteGroupArgs,
            UnitResult,
        );
    }

    deleteCommunity(id: CommunityIdentifier): Promise<DeleteCommunityResponse> {
        return this.update(
            "delete_community",
            {
                community_id: principalStringToBytes(id.communityId),
            },
            unitResult,
            UserDeleteCommunityArgs,
            UnitResult,
        );
    }

    chatEventsByIndex(
        chatId: DirectChatIdentifier,
        eventIndexes: number[],
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            user_id: principalStringToBytes(this.userId),
            them: principalStringToBytes(chatId.userId),
            events: eventIndexes,
            latest_known_update: latestKnownUpdate,
            latest_client_event_index: undefined,
        };
        return this.query(
            "events_by_index",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            UserEventsByIndexArgs,
            UserEventsResponse,
        );
    }

    async chatEventsWindow(
        chatId: DirectChatIdentifier,
        messageIndex: number,
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
        maxEvents: number = MAX_EVENTS,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            user_id: principalStringToBytes(this.userId),
            them: principalStringToBytes(chatId.userId),
            max_messages: MAX_MESSAGES,
            max_events: maxEvents,
            mid_point: messageIndex,
            latest_known_update: latestKnownUpdate,
        };
        return this.query(
            "events_window",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            UserEventsWindowArgs,
            UserEventsResponse,
        );
    }

    async chatEvents(
        chatId: DirectChatIdentifier,
        startIndex: number,
        ascending: boolean,
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
        maxEvents: number = MAX_EVENTS,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            user_id: principalStringToBytes(this.userId),
            them: principalStringToBytes(chatId.userId),
            max_messages: MAX_MESSAGES,
            max_events: maxEvents,
            start_index: startIndex,
            ascending: ascending,
            latest_known_update: latestKnownUpdate,
            latest_client_event_index: undefined,
        };

        return this.query(
            "events",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            UserEventsArgs,
            UserEventsResponse,
        );
    }

    async messagesByMessageIndex(
        chatId: DirectChatIdentifier,
        threadRootMessageIndex: number | undefined,
        messageIndexes: number[],
        latestKnownUpdate: bigint | undefined,
    ): Promise<EventsResponse<Message>> {
        const args = {
            user_id: principalStringToBytes(chatId.userId),
            thread_root_message_index: threadRootMessageIndex,
            messages: messageIndexes,
            latest_known_update: latestKnownUpdate,
        };
        return this.query(
            "messages_by_message_index",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getMessagesSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            UserMessagesByMessageIndexArgs,
            UserMessagesByMessageIndexResponse,
        );
    }

    setAvatar(bytes: Uint8Array): Promise<BlobReference> {
        const blobId = BigInt(random32());
        return this.update(
            "set_avatar",
            {
                avatar: {
                    id: blobId,
                    data: bytes,
                    mime_type: "image/jpg",
                },
            },
            isSuccess,
            UserSetAvatarArgs,
            UnitResult,
        ).then((success) => {
            if (success) {
                return {
                    blobId,
                    canisterId: this.userId,
                };
            }
            throw new Error("Unable to set avatar");
        });
    }

    setProfileBackground(bytes: Uint8Array): Promise<BlobReference> {
        const blobId = BigInt(random32());
        return this.update(
            "set_profile_background",
            {
                profile_background: {
                    id: blobId,
                    data: bytes,
                    mime_type: "image/jpg",
                },
            },
            isSuccess,
            UserSetProfileBackgroundArgs,
            UnitResult,
        ).then((success) => {
            if (success) {
                return {
                    blobId,
                    canisterId: this.userId,
                };
            }
            throw new Error("Unable to set profile background");
        });
    }

    editMessage(
        recipientId: string,
        message: Message,
        threadRootMessageIndex?: number,
        blockLevelMarkdown?: boolean,
    ): Promise<EditMessageResponse> {
        return this.update(
            "edit_message_text",
            {
                user_id: principalStringToBytes(recipientId),
                thread_root_message_index: threadRootMessageIndex,
                message_id: message.messageId,
                text: getContentAsText(message.content),
                block_level_markdown: blockLevelMarkdown,
                og_previews: message.ogPreviews.map(apiOgPreview),
            },
            unitResult,
            UserEditMessageTextArgs,
            UnitResult,
        );
    }

    sendMessage(
        chatId: DirectChatIdentifier,
        event: EventWrapper<Message>,
        messageFilterFailed: bigint | undefined,
        threadRootMessageIndex: number | undefined,
        pin: string | undefined,
        onRequestAccepted: () => void,
    ): Promise<[SendMessageResponse, Message]> {
        // A failed (or queued) message sent again stays on the device until it has gone
        // (setCachedMessageFromSendResponse): removed before the send, as it was, a reload or the
        // app closing while it was on its way lost it (#10591)
        const dataClient = new DataClient(this.identity, this.agent, this.config);
        const uploadContentPromise = event.event.forwarded
            ? dataClient.forwardData(
                  event.event.content,
                  accessorCanisterIds(this.userId, chatId.userId),
              )
            : dataClient.uploadData(
                  event.event.content,
                  accessorCanisterIds(this.userId, chatId.userId),
              );

        return uploadContentPromise.then((content) => {
            const newEvent =
                content !== undefined ? { ...event, event: { ...event.event, content } } : event;
            const req = {
                content: apiMessageContent(this.transferFromWallet(newEvent.event.content)),
                recipient: principalStringToBytes(chatId.userId),
                message_id: newEvent.event.messageId,
                replies_to: mapOptional(newEvent.event.repliesTo, (replyContext) =>
                    apiReplyContextArgs(chatId, replyContext),
                ),
                forwarding: newEvent.event.forwarded,
                thread_root_message_index: threadRootMessageIndex,
                message_filter_failed: messageFilterFailed,
                pin,
                block_level_markdown: newEvent.event.blockLevelMarkdown,
                og_previews: newEvent.event.ogPreviews.map(apiOgPreview),
            };
            return this.update(
                "send_message_v2",
                req,
                (resp) => sendMessageResponse(resp, newEvent.event.sender, chatId.userId),
                UserSendMessageArgs,
                UserSendMessageResponse,
                onRequestAccepted,
            )
                .then((resp) =>
                    this.chatsDb.setCachedMessageFromSendResponse(
                        chatId,
                        newEvent,
                        threadRootMessageIndex,
                    )([resp, newEvent.event]),
                )
                .catch((err) => {
                    this.chatsDb.recordFailedMessage(chatId, newEvent, threadRootMessageIndex);
                    throw err;
                });
        });
    }

    // A MultiUser canister can't make a transfer for its user, who holds their own funds, only pull
    // it from an account which has approved the canister to. So the crypto its user sends comes
    // from their wallet, the account of the principal they sign in with, unless they chose another
    // account to send it from.
    private transferFromWallet(content: MessageContent): MessageContent {
        return transferFrom(content, encodeIcrcAccount({ owner: this.principal }));
    }

    loadSavedCryptoAccounts(): Promise<NamedAccount[]> {
        return this.query(
            "saved_crypto_accounts",
            {},
            savedCryptoAccountsResponse,
            TEmpty,
            UserSavedCryptoAccountsResponse,
        );
    }

    saveCryptoAccount({ name, account }: NamedAccount): Promise<SaveCryptoAccountResponse> {
        return this.update(
            "save_crypto_account",
            {
                name,
                account,
            },
            unitResult,
            UserNamedAccount,
            UnitResult,
        );
    }

    deleteCryptoAccount(name: string): Promise<DeleteCryptoAccountResponse> {
        return this.update(
            "delete_saved_crypto_account",
            { name },
            unitResult,
            UserDeleteSavedCryptoAccountArgs,
            UnitResult,
        );
    }

    blockUser(userId: string): Promise<BlockUserResponse> {
        return this.update(
            "block_user",
            {
                user_id: principalStringToBytes(userId),
            },
            unitResult,
            UserBlockUserArgs,
            UnitResult,
        );
    }

    unblockUser(userId: string): Promise<UnblockUserResponse> {
        return this.update(
            "unblock_user",
            {
                user_id: principalStringToBytes(userId),
            },
            unitResult,
            UserUnblockUserArgs,
            UnitResult,
        );
    }

    leaveGroup(chatId: string): Promise<LeaveGroupResponse> {
        return this.update(
            "leave_group",
            {
                chat_id: principalStringToBytes(chatId),
            },
            unitResult,
            UserLeaveGroupArgs,
            UnitResult,
        );
    }

    leaveCommunity(id: CommunityIdentifier): Promise<LeaveCommunityResponse> {
        return this.update(
            "leave_community",
            {
                community_id: principalStringToBytes(id.communityId),
            },
            unitResult,
            UserLeaveCommunityArgs,
            UnitResult,
        );
    }

    private markMessageArg(
        chatId: string,
        readUpTo: number | undefined,
        threads: ThreadRead[],
        dateReadPinned: bigint | undefined,
    ) {
        return {
            chat_id: principalStringToBytes(chatId),
            read_up_to: readUpTo,
            threads: threads.map((t) => ({
                root_message_index: t.threadRootMessageIndex,
                read_up_to: t.readUpTo,
            })),
            date_read_pinned: dateReadPinned,
        };
    }

    private markChannelMessageArg(
        channelId: number,
        readUpTo: number | undefined,
        threads: ThreadRead[],
        dateReadPinned: bigint | undefined,
    ) {
        return {
            channel_id: toBigInt32(channelId),
            read_up_to: readUpTo,
            threads: threads.map((t) => ({
                root_message_index: t.threadRootMessageIndex,
                read_up_to: t.readUpTo,
            })),
            date_read_pinned: dateReadPinned,
        };
    }

    private markMessageArgs(req: MarkReadRequest): UserMarkReadArgs {
        const community: Record<string, UserMarkReadChannelMessagesRead[]> = {};
        const chat: UserMarkReadChatMessagesRead[] = [];

        req.forEach(({ chatId, readUpTo, threads, dateReadPinned }) => {
            if (chatId.kind === "direct_chat") {
                chat.push(this.markMessageArg(chatId.userId, readUpTo, threads, dateReadPinned));
            }
            if (chatId.kind === "group_chat") {
                chat.push(this.markMessageArg(chatId.groupId, readUpTo, threads, dateReadPinned));
            }
            if (chatId.kind === "channel") {
                if (community[chatId.communityId] === undefined) {
                    community[chatId.communityId] = [];
                }
                community[chatId.communityId].push(
                    this.markChannelMessageArg(chatId.channelId, readUpTo, threads, dateReadPinned),
                );
            }
        });

        return {
            messages_read: chat,
            community_messages_read: Object.entries(community).map(([communityId, read]) => ({
                community_id: principalStringToBytes(communityId),
                channels_read: read,
            })),
        };
    }

    markMessagesRead(request: MarkReadRequest): Promise<MarkReadResponse> {
        return this.update(
            "mark_read",
            this.markMessageArgs(request),
            (_) => "success",
            UserMarkReadArgs,
            SuccessOnly,
        );
    }

    tipMessage(
        messageContext: MessageContext,
        messageId: bigint,
        transfer: PendingCryptocurrencyTransfer,
        decimals: number,
        pin: string | undefined,
    ): Promise<TipMessageResponse> {
        return this.update(
            "tip_message",
            {
                chat: apiChatIdentifier(messageContext.chatId),
                message_id: messageId,
                fee: transfer.feeE8s ?? 0n,
                decimals,
                token_symbol: transfer.token,
                recipient: principalStringToBytes(transfer.recipient),
                ledger: principalStringToBytes(transfer.ledger),
                amount: transfer.amountE8s,
                thread_root_message_index: messageContext.threadRootMessageIndex,
                from_account: mapOptional(transfer.fromAccount, addressToIcrcAccount),
                pin,
            },
            tipMessageResponse,
            UserTipMessageArgs,
            UserTipMessageResponse,
        );
    }

    addReaction(
        otherUserId: string,
        messageId: bigint,
        reaction: string,
        threadRootMessageIndex: number | undefined,
    ): Promise<AddRemoveReactionResponse> {
        return this.update(
            "add_reaction",
            {
                user_id: principalStringToBytes(otherUserId),
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                reaction,
            },
            unitResult,
            UserAddReactionArgs,
            UnitResult,
        );
    }

    removeReaction(
        otherUserId: string,
        messageId: bigint,
        reaction: string,
        threadRootMessageIndex?: number,
    ): Promise<AddRemoveReactionResponse> {
        return this.update(
            "remove_reaction",
            {
                user_id: principalStringToBytes(otherUserId),
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                reaction,
            },
            unitResult,
            UserRemoveReactionArgs,
            UnitResult,
        );
    }

    deleteMessage(
        otherUserId: string,
        messageId: bigint,
        threadRootMessageIndex?: number,
    ): Promise<DeleteMessageResponse> {
        return this.update(
            "delete_messages",
            {
                user_id: principalStringToBytes(otherUserId),
                thread_root_message_index: threadRootMessageIndex,
                message_ids: [messageId],
            },
            unitResult,
            UserDeleteMessagesArgs,
            UnitResult,
        );
    }

    undeleteMessage(
        otherUserId: string,
        messageId: bigint,
        threadRootMessageIndex?: number,
    ): Promise<UndeleteMessageResponse> {
        return this.update(
            "undelete_messages",
            {
                user_id: principalStringToBytes(otherUserId),
                thread_root_message_index: threadRootMessageIndex,
                message_ids: [messageId],
            },
            (resp) => mapResult(resp, undeleteMessageSuccess),
            UserUndeleteMessagesArgs,
            UserUndeleteMessagesResponse,
        );
    }

    searchDirectChat(
        chatId: DirectChatIdentifier,
        searchTerm: string,
        maxResults: number,
    ): Promise<SearchDirectChatResponse> {
        const args = {
            user_id: principalStringToBytes(chatId.userId),
            search_term: searchTerm,
            max_results: maxResults,
        };
        return this.query(
            "search_messages",
            args,
            (resp) => mapResult(resp, (value) => searchDirectChatSuccess(value, chatId)),
            UserSearchMessagesArgs,
            UserSearchMessagesResponse,
        );
    }

    toggleMuteNotifications(
        chatId: string,
        mute: boolean,
    ): Promise<ToggleMuteNotificationResponse> {
        const args = {
            chat_id: principalStringToBytes(chatId),
        };
        return this.update(
            mute ? "mute_notifications" : "unmute_notifications",
            args,
            unitResult,
            UserMuteNotificationsArgs,
            UnitResult,
        );
    }

    dismissRecommendation(chatId: string): Promise<void> {
        return this.update(
            "add_hot_group_exclusions",
            {
                duration: undefined,
                groups: [principalStringToBytes(chatId)],
            },
            toVoid,
            UserAddHotGroupExclusionsArgs,
            SuccessOnly,
        );
    }

    getBio(): Promise<string> {
        return this.query(
            "bio",
            { user_id: principalStringToBytes(this.userId) },
            (value) => value.Success,
            UserBioArgs,
            UserBioResponse,
        );
    }

    getPublicProfile(): Stream<PublicProfile> {
        return Stream.fromAsync(async (resolve, reject) => {
            try {
                const cachedProfile = await this.chatsDb.getCachedPublicProfile(this.userId);

                const isOffline = offline();

                if (cachedProfile !== undefined) {
                    resolve(cachedProfile, isOffline);
                }

                if (!isOffline) {
                    const liveProfile = await this.query(
                        "public_profile",
                        { user_id: principalStringToBytes(this.userId) },
                        publicProfileResponse,
                        UserPublicProfileArgs,
                        UserPublicProfileResponse,
                    );
                    this.chatsDb.setCachedPublicProfile(this.userId, liveProfile);
                    resolve(liveProfile, true);
                }
            } catch (err) {
                reject(err);
            }
        });
    }

    setBio(bio: string): Promise<SetBioResponse> {
        return this.update("set_bio", { text: bio }, unitResult, UserSetBioArgs, UnitResult);
    }

    private toChatInList(chatId: ChatIdentifier, favourite: boolean): UserChatInList {
        if (favourite) {
            return {
                Favourite: apiChatIdentifier(chatId),
            };
        } else {
            switch (chatId.kind) {
                case "group_chat":
                    return { Group: principalStringToBytes(chatId.groupId) };
                case "direct_chat":
                    return { Direct: principalStringToBytes(chatId.userId) };
                case "channel":
                    return {
                        Community: [
                            principalStringToBytes(chatId.communityId),
                            toBigInt32(chatId.channelId),
                        ],
                    };
            }
        }
    }

    pinChat(chatId: ChatIdentifier, favourite: boolean): Promise<PinChatResponse> {
        return this.update(
            "pin_chat_v2",
            {
                chat: this.toChatInList(chatId, favourite),
            },
            unitResult,
            UserPinChatArgs,
            UnitResult,
        );
    }

    unpinChat(chatId: ChatIdentifier, favourite: boolean): Promise<UnpinChatResponse> {
        return this.update(
            "unpin_chat_v2",
            {
                chat: this.toChatInList(chatId, favourite),
            },
            unitResult,
            UserUnpinChatArgs,
            UnitResult,
        );
    }

    archiveChat(chatId: ChatIdentifier): Promise<ArchiveChatResponse> {
        return this.update(
            "archive_unarchive_chats",
            {
                to_archive: [apiChatIdentifier(chatId)],
                to_unarchive: [],
            },
            archiveChatResponse,
            UserArchiveUnarchiveChatsArgs,
            UserArchiveUnarchiveChatsResponse,
        );
    }

    unarchiveChats(chatIds: ChatIdentifier[]): Promise<ArchiveChatResponse> {
        return this.update(
            "archive_unarchive_chats",
            {
                to_archive: [],
                to_unarchive: chatIds.map(apiChatIdentifier),
            },
            archiveChatResponse,
            UserArchiveUnarchiveChatsArgs,
            UserArchiveUnarchiveChatsResponse,
        );
    }

    getDeletedMessage(userId: string, messageId: bigint): Promise<DeletedDirectMessageResponse> {
        return this.query(
            "deleted_message",
            {
                user_id: principalStringToBytes(userId),
                message_id: messageId,
            },
            (resp) => mapResult(resp, deletedMessageSuccess),
            UserDeletedMessageArgs,
            UserDeletedMessageResponse,
        );
    }

    setMessageReminder(
        chatId: ChatIdentifier,
        eventIndex: number,
        remindAt: number,
        notes?: string,
        threadRootMessageIndex?: number,
    ): Promise<SetMessageReminderResponse> {
        return this.update(
            "set_message_reminder_v2",
            {
                chat: apiChatIdentifier(chatId),
                notes,
                remind_at: BigInt(remindAt),
                thread_root_message_index: threadRootMessageIndex,
                event_index: eventIndex,
            },
            unitResult,
            UserSetMessageReminderArgs,
            UserSetMessageReminderResponse,
        );
    }

    cancelMessageReminder(reminderId: bigint): Promise<boolean> {
        return this.update(
            "cancel_message_reminder",
            {
                reminder_id: reminderId,
            },
            (_) => true,
            UserCancelMessageReminderArgs,
            SuccessOnly,
        );
    }

    setCommunityIndexes(communityIndexes: Record<string, number>): Promise<boolean> {
        const indexes: [Uint8Array, number][] = Object.entries(communityIndexes).map(
            ([id, idx]) => [principalStringToBytes(id), idx],
        );
        return this.update(
            "set_community_indexes",
            { indexes },
            (_) => true,
            UserSetCommunityIndexesArgs,
            SuccessOnly,
        );
    }

    reportMessage(
        chatId: DirectChatIdentifier,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
        deleteMessage: boolean,
        csam: boolean,
        reason: ReportReason,
    ): Promise<boolean> {
        return this.update(
            "report_message",
            {
                them: principalStringToBytes(chatId.userId),
                message_id: messageId,
                delete: deleteMessage,
                csam,
                reason: apiReportReason(reason),
                thread_root_message_index: threadRootMessageIndex,
            },
            isSuccess,
            UserReportMessageArgs,
            UnitResult,
        );
    }

    // Records a swap the user is about to make straight from their own wallet, so that it can be found
    // again if it doesn't finish (see `unfinishedTokenSwaps`), checking their PIN first
    markTokenSwapStarted(
        swapId: bigint,
        inputToken: CryptocurrencyDetails,
        outputToken: CryptocurrencyDetails,
        amountIn: bigint,
        minAmountOut: bigint,
        exchangeArgs: ExchangeTokenSwapArgs,
        pin: string | undefined,
    ): Promise<Success | OCError> {
        return this.update(
            "mark_token_swap_started",
            {
                swap_id: swapId,
                input_token: apiTokenInfo(inputToken),
                output_token: apiTokenInfo(outputToken),
                input_amount: amountIn,
                exchange_args: apiExchangeArgs(exchangeArgs),
                min_output_amount: minAmountOut,
                pin,
            },
            unitResult,
            UserMarkTokenSwapStartedArgs,
            UnitResult,
        );
    }

    // Records how a swap recorded by `markTokenSwapStarted` ended: the amount received if it went
    // ahead, else why it didn't
    markTokenSwapCompleted(
        swapId: bigint,
        result: { kind: "swapped"; amountOut: bigint } | { kind: "failed"; reason: string },
    ): Promise<Success | OCError> {
        return this.update(
            "mark_token_swap_completed",
            {
                swap_id: swapId,
                result:
                    result.kind === "swapped" ? { Ok: result.amountOut } : { Err: result.reason },
            },
            unitResult,
            UserMarkTokenSwapCompletedArgs,
            UnitResult,
        );
    }

    unfinishedTokenSwaps(): Promise<RecordedTokenSwap[]> {
        return this.query(
            "unfinished_token_swaps",
            {},
            unfinishedTokenSwapsResponse,
            TEmpty,
            UserUnfinishedTokenSwapsResponse,
        );
    }

    // A page of every swap the user's canister has recorded, which are in no particular order, along
    // with how many there are in all
    tokenSwaps(
        start: number,
        maxResults: number,
    ): Promise<{ total: number; swaps: RecordedTokenSwap[] }> {
        return this.query(
            "token_swaps",
            { start, max_results: maxResults },
            tokenSwapsResponse,
            UserTokenSwapsArgs,
            UserTokenSwapsResponse,
        );
    }

    deleteDirectChat(userId: string, blockUser: boolean): Promise<boolean> {
        return this.update(
            "delete_direct_chat",
            {
                user_id: principalStringToBytes(userId),
                block_user: blockUser,
            },
            (resp) => resp === "Success",
            UserDeleteDirectChatArgs,
            UnitResult,
        );
    }

    acceptP2PSwap(
        userId: string,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
        pin: string | undefined,
        fromAccount: string | undefined,
    ): Promise<AcceptP2PSwapResponse> {
        return this.update(
            "accept_p2p_swap",
            {
                user_id: principalStringToBytes(userId),
                message_id: messageId,
                thread_root_message_index: threadRootMessageIndex,
                from_account: mapOptional(fromAccount, addressToIcrcAccount),
                pin,
            },
            (resp) => mapResult(resp, acceptP2PSwapSuccess),
            UserAcceptP2pSwapArgs,
            UserAcceptP2pSwapResponse,
        );
    }

    cancelP2PSwap(userId: string, messageId: bigint): Promise<CancelP2PSwapResponse> {
        return this.update(
            "cancel_p2p_swap",
            {
                user_id: principalStringToBytes(userId),
                message_id: messageId,
            },
            unitResult,
            UserCancelP2pSwapArgs,
            UnitResult,
        );
    }

    joinVideoCall(userId: string, messageId: bigint): Promise<JoinVideoCallResponse> {
        return this.update(
            "join_video_call",
            {
                user_id: principalStringToBytes(userId),
                message_id: messageId,
            },
            unitResult,
            UserJoinVideoCallArgs,
            UnitResult,
        );
    }

    localUserIndex(): Promise<string> {
        return this.query(
            "local_user_index",
            {},
            (resp) => principalBytesToString(resp.Success),
            TEmpty,
            UserLocalUserIndexResponse,
        );
    }

    setPinNumber(
        verification: Verification,
        newPin: string | undefined,
    ): Promise<SetPinNumberResponse> {
        return this.update(
            "set_pin_number",
            {
                verification: apiVerification(verification),
                new: newPin,
            },
            unitResult,
            UserSetPinNumberArgs,
            UnitResult,
        );
    }

    // Checks a PIN on its own, ahead of each payment the user approves or sends from their wallet, so
    // that none is approved or sent with the wrong PIN
    checkPinNumber(pin: string): Promise<CheckPinNumberResponse> {
        return this.update(
            "check_pin_number",
            { pin },
            unitResult,
            UserCheckPinNumberArgs,
            UnitResult,
        );
    }

    chitEvents({ from, to, max, ascending, skip }: ChitEventsRequest): Promise<ChitEventsResponse> {
        return this.query(
            "chit_events",
            {
                from,
                to,
                max,
                ascending,
                skip,
            },
            chitEventsResponse,
            UserChitEventsArgs,
            UserChitEventsResponse,
        );
    }

    markAchievementsSeen(lastSeen: bigint): Promise<void> {
        return this.update(
            "mark_achievements_seen",
            {
                last_seen: lastSeen,
            },
            (res) => {
                console.log("Set Achievements Last seen", lastSeen, res);
            },
            UserMarkAchievementsSeenArgs,
            SuccessOnly,
        );
    }

    claimDailyChit(utcOffsetMins: number | undefined): Promise<ClaimDailyChitResponse> {
        return this.update(
            "claim_daily_chit",
            {
                utc_offset_mins: mapOptional(utcOffsetMins, identity),
            },
            claimDailyChitResponse,
            UserClaimDailyChitArgs,
            UserClaimDailyChitResponse,
        ).then((res) => {
            if (res.kind === "success") {
                // Note this only updates the users db, the chats db will be updated by the updates loop
                this.userDb.setChitInfoInCache(this.userId, res.chitBalance, res.streak);
            }
            return res;
        });
    }

    configureWallet(walletConfig: WalletConfig): Promise<void> {
        return this.update(
            "configure_wallet",
            {
                config: apiWalletConfig(walletConfig),
            },
            toVoid,
            UserConfigureWalletArgs,
            SuccessOnly,
        );
    }

    markActivityFeedRead(readUpTo: bigint): Promise<void> {
        return this.update(
            "mark_message_activity_feed_read",
            { read_up_to: readUpTo },
            toVoid,
            UserMarkMessageActivityFeedReadArgs,
            SuccessOnly,
        );
    }

    messageActivityFeed(since: bigint): Promise<MessageActivityFeedResponse> {
        return this.query(
            "message_activity_feed",
            { since },
            messageActivityFeedResponse,
            UserMessageActivityFeedArgs,
            UserMessageActivityFeedResponse,
        );
    }

    updateInstalledBot(botId: string, grantedPermissions: GrantedBotPermissions): Promise<boolean> {
        return this.update(
            "update_bot",
            {
                bot_id: principalStringToBytes(botId),
                granted_permissions: apiExternalBotPermissions(grantedPermissions.command),
                granted_autonomous_permissions: mapOptional(
                    grantedPermissions.autonomous,
                    apiExternalBotPermissions,
                ),
            },
            isSuccess,
            UserUpdateBotArgs,
            UnitResult,
        );
    }

    generateBtcAddress(): Promise<string> {
        return this.update(
            "generate_btc_address",
            {},
            (resp) => {
                if ("Success" in resp) {
                    return resp.Success;
                } else {
                    throw new Error(`Failed to generate btc address: ${resp}`);
                }
            },
            TEmpty,
            UserGenerateBtcAddressResponse,
        );
    }

    generateOneSecAddress(): Promise<string> {
        return this.update(
            "generate_one_sec_address",
            {},
            (resp) => {
                if ("Success" in resp) {
                    return resp.Success;
                } else {
                    throw new Error(`Failed to generate OneSec address: ${resp}`);
                }
            },
            TEmpty,
            UserGenerateOneSecAddressResponse,
        );
    }

    generateSolAddress(): Promise<string> {
        return this.update(
            "generate_sol_address",
            {},
            (resp) => {
                if ("Success" in resp) {
                    return resp.Success;
                } else {
                    throw new Error(`Failed to generate SOL address: ${resp}`);
                }
            },
            TEmpty,
            UserGenerateSolAddressResponse,
        );
    }

    updateBtcBalance(): Promise<boolean> {
        return this.update(
            "update_btc_balance",
            { user_id: principalStringToBytes(this.userId) },
            isSuccess,
            UserUpdateBtcBalanceArgs,
            UnitResult,
        );
    }

    updateSolBalance(): Promise<boolean> {
        return this.update(
            "update_sol_balance",
            { user_id: principalStringToBytes(this.userId) },
            isSuccess,
            UserUpdateSolBalanceArgs,
            UnitResult,
        );
    }

    payForStreakInsurance(
        additionalDays: number,
        expectedPrice: bigint,
        pin: string | undefined,
    ): Promise<PayForStreakInsuranceResponse> {
        return this.update(
            "pay_for_streak_insurance",
            {
                additional_days: additionalDays,
                expected_price: expectedPrice,
                pin,
            },
            unitResult,
            UserPayForStreakInsuranceArgs,
            UnitResult,
        );
    }

    updateChatSettings(userId: string, eventsTtl: OptionUpdate<bigint>): Promise<boolean> {
        return this.update(
            "update_chat_settings",
            {
                user_id: principalStringToBytes(userId),
                events_ttl: apiOptionUpdateV2(identity, eventsTtl),
            },
            isSuccess,
            UserUpdateChatSettingsArgs,
            UnitResult,
        );
    }
}

// The canisters which may access the files in a direct message: those holding the two users, which
// for a user in a MultiUser canister isn't their user id. They delete the files when the message
// is deleted or expires.
function accessorCanisterIds(...userIds: string[]): string[] {
    return userIds.map((userId) => userCanisterId(userId).toText());
}

function apiTokenInfo(token: CryptocurrencyDetails): TokenInfo {
    return {
        symbol: token.symbol,
        ledger: principalStringToBytes(token.ledger),
        decimals: token.decimals,
        fee: token.transferFee,
    };
}
