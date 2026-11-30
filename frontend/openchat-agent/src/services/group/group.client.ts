import type { HttpAgent, Identity } from "@icp-sdk/core/agent";
import type {
    AcceptP2PSwapResponse,
    AccessGateConfig,
    AddRemoveReactionResponse,
    BlockUserResponse,
    CancelP2PSwapResponse,
    ChangeRoleResponse,
    ChatEvent,
    ConvertToCommunityResponse,
    DeclineInvitationResponse,
    DeletedGroupMessageResponse,
    DeleteMessageResponse,
    DisableInviteCodeResponse,
    EditMessageResponse,
    EnableInviteCodeResponse,
    EventsResponse,
    EventWrapper,
    FollowThreadResponse,
    FullWebhookDetails,
    GrantedBotPermissions,
    GroupChatDetailsResponse,
    GroupChatIdentifier,
    InviteCodeResponse,
    JoinVideoCallResponse,
    MemberRole,
    Message,
    OCError,
    OptionalChatPermissions,
    OptionUpdate,
    PinMessageResponse,
    PublicGroupSummaryResponse,
    RegisterPollVoteResponse,
    RegisterProposalVoteResponse,
    ReportReason,
    RemoveMemberResponse,
    ResetInviteCodeResponse,
    RulesBeforeJoiningResponse,
    Rules,
    SearchGroupChatResponse,
    PendingCryptocurrencyTransfer,
    SendMessageResponse,
    SetVideoCallPresenceResponse,
    Tally,
    ThreadPreviewsResponse,
    TipMessageResponse,
    ToggleMuteNotificationResponse,
    UnblockUserResponse,
    UndeleteMessageResponse,
    UnpinMessageResponse,
    UpdatedRules,
    UpdateGroupResponse,
    User,
    VideoCallParticipantsResponse,
    VideoCallPresence,
    LookupMembersResponse,
} from "@shared";
import { getContentAsText, MAX_EVENTS, MAX_MESSAGES, MEMBERS_PAGE_SIZE, random32 } from "@shared";
import type { AgentConfig } from "../../config";
import {
    ActiveProposalTalliesResponse,
    GroupAcceptP2pSwapArgs,
    GroupAcceptP2pSwapResponse,
    GroupActiveProposalTalliesArgs,
    GroupAddReactionArgs,
    GroupBlockUserArgs,
    GroupCancelInvitesArgs,
    GroupCancelP2pSwapArgs,
    GroupChangeRoleArgs,
    GroupConvertIntoCommunityArgs,
    GroupConvertIntoCommunityResponse,
    GroupDeletedMessageArgs,
    GroupDeletedMessageResponse,
    GroupDeleteMessagesArgs,
    GroupDeleteWebhookArgs,
    GroupEditMessageTextArgs,
    GroupEnableInviteCodeResponse,
    GroupEventsArgs,
    GroupEventsByIndexArgs,
    GroupEventsResponse,
    GroupEventsWindowArgs,
    GroupFollowThreadArgs,
    GroupInviteCodeResponse,
    GroupJoinVideoCallArgs,
    GroupLocalUserIndexResponse,
    GroupMessagesByMessageIndexArgs,
    GroupMessagesByMessageIndexResponse,
    GroupPinMessageArgs,
    GroupPinMessageResponse,
    GroupPublicSummaryArgs,
    GroupRulesArgs,
    GroupRulesResponse,
    GroupPublicSummaryResponse,
    GroupRegenerateWebhookArgs,
    GroupRegenerateWebhookResponse,
    GroupRegisterPollVoteArgs,
    GroupRegisterPollVoteResponse,
    GroupRegisterProposalVoteV2Args,
    GroupRegisterWebhookArgs,
    GroupRegisterWebhookResponse,
    GroupRemoveParticipantArgs,
    GroupRemoveReactionArgs,
    GroupReportMessageArgs,
    GroupSearchMessagesArgs,
    GroupSearchMessagesResponse,
    GroupSelectedInitialArgs,
    GroupSelectedInitialResponse,
    GroupSelectedUpdatesArgs,
    GroupSelectedUpdatesResponse,
    GroupSendMessageArgs,
    GroupSendMessageResponse,
    GroupSetVideoCallPresenceArgs,
    GroupThreadPreviewsArgs,
    GroupThreadPreviewsResponse,
    GroupTipMessageArgs,
    GroupToggleMuteNotificationsArgs,
    GroupUnblockUserArgs,
    GroupUndeleteMessagesArgs,
    GroupUndeleteMessagesResponse,
    GroupUnpinMessageArgs,
    GroupUnpinMessageResponse,
    GroupUpdateBotArgs,
    GroupUpdateGroupArgs,
    GroupUpdateGroupResponse,
    GroupUpdateWebhookArgs,
    GroupVideoCallParticipantsArgs,
    GroupVideoCallParticipantsResponse,
    GroupWebhookArgs,
    GroupWebhookResponse,
    Empty as TEmpty,
    UnitResult,
    GroupLookupMembersArgs,
    GroupLookupMembersResponse,
} from "../../typebox";
import { type ChatsDb } from "../../utils/chatsDb";
import { addMembersToCachedGroupDetails, loadGroupDetails } from "../../utils/details";
import {
    apiOptionUpdateV2,
    identity,
    mapOptional,
    principalBytesToString,
    principalStringToBytes,
} from "../../utils/mapping";
import { MultiCanisterMsgpackAgent } from "../canisterAgent/msgpack";
import type { IChatEventsReader } from "../common/chatEvents";
import {
    acceptP2PSwapSuccess,
    addressToIcrcAccount,
    apiAccessGateConfig,
    apiExternalBotPermissions,
    apiMessageContent,
    apiPendingTransaction,
    apiUser as apiUserV2,
    apiVideoCallPresence,
    changeRoleResult,
    deletedMessageSuccess,
    enableOrResetInviteCodeSuccess,
    getEventsSuccess,
    getMessagesSuccess,
    groupDetailsSuccess,
    groupDetailsUpdatesResponse,
    lookupGroupMembersSuccess,
    inviteCodeSuccess,
    isSuccess,
    mapResult,
    throwIfReplicaNotUpToDate,
    proposalTallies,
    pushEventSuccess,
    searchGroupChatResponse,
    sendMessageSuccess,
    transferFrom,
    transferRecipient,
    threadPreviewsSuccess,
    undeleteMessageSuccess,
    unitResult,
    updateGroupSuccess,
    videoCallParticipantsSuccess,
    webhookDetails,
    apiOgPreview,
    apiReportReason,
} from "../common/chatMappersV2";
import { publicSummarySuccess } from "../common/publicSummaryMapperV2";
import { DataClient } from "../data/data.client";
import {
    apiOptionalGroupPermissions,
    apiRole,
    apiUpdatedRules,
    convertToCommunitySuccess,
} from "./mappersV2";

export class GroupClient
    extends MultiCanisterMsgpackAgent
    implements IChatEventsReader<GroupChatIdentifier>
{
    private readonly _inviteCodes: Map<string, bigint> = new Map();

    constructor(
        identity: Identity,
        agent: HttpAgent,
        private config: AgentConfig,
        private readonly chatsDb: ChatsDb,
    ) {
        super(identity, agent, "Group");
    }

    setInviteCode(groupId: string, inviteCode: bigint) {
        this._inviteCodes.set(groupId, inviteCode);
    }

    inviteCode(groupId: string): bigint | undefined {
        return this._inviteCodes.get(groupId);
    }

    getCachedEventsByIndex(
        groupId: string,
        eventIndexes: number[],
        threadRootMessageIndex: number | undefined,
    ) {
        return this.chatsDb.getCachedEventsByIndex(eventIndexes, {
            chatId: this.groupIdToChatId(groupId),
            threadRootMessageIndex,
        });
    }

    chatEventsByIndex(
        chatId: GroupChatIdentifier,
        eventIndexes: number[],
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            events: eventIndexes,
            latest_known_update: latestKnownUpdate,
            latest_client_event_index: undefined,
        };
        return this.query(
            chatId.groupId,
            "events_by_index",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            GroupEventsByIndexArgs,
            GroupEventsResponse,
        );
    }

    async chatEventsWindow(
        chatId: GroupChatIdentifier,
        messageIndex: number,
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
        maxEvents: number = MAX_EVENTS,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            max_messages: MAX_MESSAGES,
            max_events: maxEvents,
            mid_point: messageIndex,
            latest_known_update: latestKnownUpdate,
            latest_client_event_index: undefined,
        };
        return this.query(
            chatId.groupId,
            "events_window",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            GroupEventsWindowArgs,
            GroupEventsResponse,
        );
    }

    async chatEvents(
        chatId: GroupChatIdentifier,
        startIndex: number,
        ascending: boolean,
        threadRootMessageIndex: number | undefined,
        latestKnownUpdate: bigint | undefined,
        maxEvents: number = MAX_EVENTS,
    ): Promise<EventsResponse<ChatEvent>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            max_messages: MAX_MESSAGES,
            max_events: maxEvents,
            ascending,
            start_index: startIndex,
            latest_known_update: latestKnownUpdate,
            latest_client_event_index: undefined,
        };
        return this.query(
            chatId.groupId,
            "events",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getEventsSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            GroupEventsArgs,
            GroupEventsResponse,
        );
    }

    changeRole(groupId: string, userId: string, newRole: MemberRole): Promise<ChangeRoleResponse> {
        const new_role = apiRole(newRole);
        if (new_role === undefined) {
            throw new Error(`Cannot change user's role to: ${newRole}`);
        }
        const user_id = principalStringToBytes(userId);
        return this.update(
            groupId,
            "change_role",
            {
                user_id,
                user_ids: [user_id],
                new_role,
            },
            changeRoleResult,
            GroupChangeRoleArgs,
            UnitResult,
        );
    }

    removeMember(groupId: string, userId: string): Promise<RemoveMemberResponse> {
        return this.update(
            groupId,
            "remove_participant",
            {
                user_id: principalStringToBytes(userId),
            },
            unitResult,
            GroupRemoveParticipantArgs,
            UnitResult,
        );
    }

    editMessage(
        groupId: string,
        message: Message,
        threadRootMessageIndex: number | undefined,
        blockLevelMarkdown: boolean | undefined,
        newAchievement: boolean,
    ): Promise<EditMessageResponse> {
        return this.update(
            groupId,
            "edit_message_text",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: message.messageId,
                text: getContentAsText(message.content),
                block_level_markdown: blockLevelMarkdown,
                new_achievement: newAchievement,
                og_previews: message.ogPreviews.map(apiOgPreview),
            },
            unitResult,
            GroupEditMessageTextArgs,
            UnitResult,
        );
    }

    sendMessage(
        groupId: string,
        senderName: string,
        senderDisplayName: string | undefined,
        senderAvatarId: bigint | undefined,
        mentioned: User[],
        event: EventWrapper<Message>,
        threadRootMessageIndex: number | undefined,
        rulesAccepted: number | undefined,
        messageFilterFailed: bigint | undefined,
        newAchievement: boolean,
        onRequestAccepted: () => void,
        // The account the group pulls the message's transfer from, if it holds one
        fromAccount?: string,
    ): Promise<[SendMessageResponse, Message]> {
        const chatId = this.groupIdToChatId(groupId);

        // A failed (or queued) message sent again stays on the device until it has gone
        // (setCachedMessageFromSendResponse): removed before the send, as it was, a reload or the
        // app closing while it was on its way lost it (#10591)

        const dataClient = new DataClient(this.identity, this.agent, this.config);
        const uploadContentPromise = event.event.forwarded
            ? dataClient.forwardData(event.event.content, [groupId])
            : dataClient.uploadData(event.event.content, [groupId]);

        return uploadContentPromise.then((content) => {
            const newEvent =
                content !== undefined ? { ...event, event: { ...event.event, content } } : event;
            const toSend =
                fromAccount === undefined
                    ? newEvent.event.content
                    : transferFrom(newEvent.event.content, fromAccount);
            const args = {
                content: apiMessageContent(toSend),
                message_id: newEvent.event.messageId,
                sender_name: senderName,
                sender_display_name: senderDisplayName,
                sender_avatar_id: senderAvatarId,
                rules_accepted: rulesAccepted,
                replies_to: mapOptional(newEvent.event.repliesTo, (replyContext) => ({
                    event_index: replyContext.eventIndex,
                })),
                mentioned: mentioned.map(apiUserV2),
                forwarding: newEvent.event.forwarded,
                thread_root_message_index: threadRootMessageIndex,
                message_filter_failed: messageFilterFailed,
                block_level_markdown: newEvent.event.blockLevelMarkdown,
                new_achievement: newAchievement,
                og_previews: newEvent.event.ogPreviews.map(apiOgPreview),
            };

            return this.update(
                groupId,
                "send_message_v2",
                args,
                (resp) =>
                    mapResult(resp, (value) =>
                        sendMessageSuccess(
                            value,
                            newEvent.event.sender,
                            transferRecipient(newEvent.event.content),
                        ),
                    ),
                GroupSendMessageArgs,
                GroupSendMessageResponse,
                onRequestAccepted,
            )
                .then((resp) =>
                    // Returns the message as it was sent, a prize or swap offer in place of the
                    // content it was made from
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

    updateGroup(
        groupId: string,
        name?: string,
        description?: string,
        rules?: UpdatedRules,
        permissions?: OptionalChatPermissions,
        avatar?: Uint8Array,
        eventsTimeToLiveMs?: OptionUpdate<bigint>,
        gateConfig?: AccessGateConfig,
        isPublic?: boolean,
        messagesVisibleToNonMembers?: boolean,
    ): Promise<UpdateGroupResponse> {
        return this.update(
            groupId,
            "update_group_v2",
            {
                name,
                description,
                public: isPublic,
                avatar:
                    avatar === undefined
                        ? "NoChange"
                        : {
                              SetToSome: {
                                  id: BigInt(random32()),
                                  mime_type: "image/jpg",
                                  data: avatar,
                              },
                          },
                permissions_v2: mapOptional(permissions, apiOptionalGroupPermissions),
                rules: mapOptional(rules, apiUpdatedRules),
                events_ttl: apiOptionUpdateV2(identity, eventsTimeToLiveMs),
                gate_config:
                    gateConfig === undefined
                        ? "NoChange"
                        : gateConfig.gate.kind === "no_gate"
                          ? "SetToNone"
                          : { SetToSome: apiAccessGateConfig(gateConfig) },
                messages_visible_to_non_members: messagesVisibleToNonMembers,
            },
            (resp) => mapResult(resp, updateGroupSuccess),
            GroupUpdateGroupArgs,
            GroupUpdateGroupResponse,
        );
    }

    addReaction(
        groupId: string,
        messageId: bigint,
        reaction: string,
        username: string,
        displayName: string | undefined,
        threadRootMessageIndex: number | undefined,
        newAchievement: boolean,
    ): Promise<AddRemoveReactionResponse> {
        return this.update(
            groupId,
            "add_reaction",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                reaction,
                username,
                display_name: displayName,
                new_achievement: newAchievement,
            },
            unitResult,
            GroupAddReactionArgs,
            UnitResult,
        );
    }

    removeReaction(
        groupId: string,
        messageId: bigint,
        reaction: string,
        threadRootMessageIndex?: number,
    ): Promise<AddRemoveReactionResponse> {
        return this.update(
            groupId,
            "remove_reaction",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                reaction,
            },
            unitResult,
            GroupRemoveReactionArgs,
            UnitResult,
        );
    }

    deleteMessage(
        groupId: string,
        messageId: bigint,
        threadRootMessageIndex: number | undefined,
        asPlatformModerator: boolean | undefined,
        newAchievement: boolean,
    ): Promise<DeleteMessageResponse> {
        return this.update(
            groupId,
            "delete_messages",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_ids: [messageId],
                as_platform_moderator: asPlatformModerator,
                new_achievement: newAchievement,
            },
            unitResult,
            GroupDeleteMessagesArgs,
            UnitResult,
        );
    }

    undeleteMessage(
        groupId: string,
        messageId: bigint,
        threadRootMessageIndex?: number,
    ): Promise<UndeleteMessageResponse> {
        return this.update(
            groupId,
            "undelete_messages",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_ids: [messageId],
            },
            (resp) => mapResult(resp, undeleteMessageSuccess),
            GroupUndeleteMessagesArgs,
            GroupUndeleteMessagesResponse,
        );
    }

    blockUser(groupId: string, userId: string): Promise<BlockUserResponse> {
        return this.update(
            groupId,
            "block_user",
            {
                user_id: principalStringToBytes(userId),
            },
            unitResult,
            GroupBlockUserArgs,
            UnitResult,
        );
    }

    unblockUser(groupId: string, userId: string): Promise<UnblockUserResponse> {
        return this.update(
            groupId,
            "unblock_user",
            {
                user_id: principalStringToBytes(userId),
            },
            unitResult,
            GroupUnblockUserArgs,
            UnitResult,
        );
    }

    // A caller which already holds the details passes the time up to which they are known to be up
    // to date as `detailsSyncedUpTo`, and is told only that they still are, unless they have changed.
    // `fromCanister`: see `loadGroupDetails`
    getGroupDetails(
        groupId: string,
        detailsLastUpdated: bigint,
        detailsSyncedUpTo?: bigint,
        fromCanister = false,
    ): Promise<GroupChatDetailsResponse> {
        return loadGroupDetails(
            this.chatsDb,
            groupId,
            detailsLastUpdated,
            detailsSyncedUpTo,
            () =>
                this.query(
                    groupId,
                    "selected_initial",
                    // The rest of the members are only loaded when they are needed
                    { max_members: MEMBERS_PAGE_SIZE },
                    (resp) =>
                        mapResult(resp, (value) =>
                            groupDetailsSuccess(value, this.config.blobUrlPattern, groupId),
                        ),
                    GroupSelectedInitialArgs,
                    GroupSelectedInitialResponse,
                ),
            (since) =>
                this.query(
                    groupId,
                    "selected_updates_v2",
                    // The details are returned in full if some of the updates are too old to have
                    // been kept, in which case only the first page of members is wanted
                    { updates_since: since, max_members: MEMBERS_PAGE_SIZE },
                    (value) =>
                        groupDetailsUpdatesResponse(value, this.config.blobUrlPattern, groupId),
                    GroupSelectedUpdatesArgs,
                    GroupSelectedUpdatesResponse,
                ),
            fromCanister,
        );
    }

    // Those of the users who are members, who are added to the cached details.
    // `latestKnownUpdate` is the time up to which the details held are known to be up to date.
    async lookupMembers(
        groupId: string,
        userIds: string[],
        latestKnownUpdate: bigint,
    ): Promise<LookupMembersResponse> {
        const response = await this.query(
            groupId,
            "lookup_members",
            {
                user_ids: userIds.map(principalStringToBytes),
                latest_known_update: latestKnownUpdate,
            },
            (resp) => mapResult(resp, lookupGroupMembersSuccess),
            GroupLookupMembersArgs,
            GroupLookupMembersResponse,
        );
        if (response.kind === "success") {
            await addMembersToCachedGroupDetails(
                this.chatsDb,
                groupId,
                response.members,
                latestKnownUpdate,
            );
        }
        return response;
    }

    getPublicSummary(groupId: string): Promise<PublicGroupSummaryResponse> {
        const args = { invite_code: this.inviteCode(groupId) };
        return this.query(
            groupId,
            "public_summary",
            args,
            (resp) => mapResult(resp, publicSummarySuccess),
            GroupPublicSummaryArgs,
            GroupPublicSummaryResponse,
        );
    }

    async messagesByMessageIndex(
        chatId: GroupChatIdentifier,
        threadRootMessageIndex: number | undefined,
        messageIndexes: number[],
        latestKnownUpdate: bigint | undefined,
    ): Promise<EventsResponse<Message>> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            messages: messageIndexes,
            latest_known_update: latestKnownUpdate,
        };
        return this.query(
            chatId.groupId,
            "messages_by_message_index",
            args,
            (resp) =>
                throwIfReplicaNotUpToDate(
                    mapResult(resp, (value) => getMessagesSuccess(value, chatId, this.chatsDb)),
                    latestKnownUpdate,
                ),
            GroupMessagesByMessageIndexArgs,
            GroupMessagesByMessageIndexResponse,
        );
    }

    getDeletedMessage(
        groupId: string,
        messageId: bigint,
        threadRootMessageIndex?: number,
    ): Promise<DeletedGroupMessageResponse> {
        return this.update(
            groupId,
            "deleted_message",
            {
                message_id: messageId,
                thread_root_message_index: threadRootMessageIndex,
            },
            (resp) => mapResult(resp, deletedMessageSuccess),
            GroupDeletedMessageArgs,
            GroupDeletedMessageResponse,
        );
    }

    pinMessage(groupId: string, messageIndex: number): Promise<PinMessageResponse> {
        return this.update(
            groupId,
            "pin_message_v2",
            {
                message_index: messageIndex,
            },
            (resp) => mapResult(resp, pushEventSuccess),
            GroupPinMessageArgs,
            GroupPinMessageResponse,
        );
    }

    unpinMessage(groupId: string, messageIndex: number): Promise<UnpinMessageResponse> {
        return this.update(
            groupId,
            "unpin_message",
            {
                message_index: messageIndex,
            },
            (resp) => mapResult(resp, pushEventSuccess),
            GroupUnpinMessageArgs,
            GroupUnpinMessageResponse,
        );
    }

    registerPollVote(
        groupId: string,
        messageIdx: number,
        answerIdx: number,
        voteType: "register" | "delete",
        threadRootMessageIndex: number | undefined,
        newAchievement: boolean,
    ): Promise<RegisterPollVoteResponse> {
        return this.update(
            groupId,
            "register_poll_vote",
            {
                thread_root_message_index: threadRootMessageIndex,
                poll_option: answerIdx,
                operation: voteType === "register" ? "RegisterVote" : "DeleteVote",
                message_index: messageIdx,
                new_achievement: newAchievement,
            },
            unitResult,
            GroupRegisterPollVoteArgs,
            GroupRegisterPollVoteResponse,
        );
    }

    searchGroupChat(
        groupId: string,
        searchTerm: string,
        userIds: string[],
        maxResults: number,
    ): Promise<SearchGroupChatResponse> {
        const args = {
            search_term: searchTerm,
            max_results: maxResults,
            users: userIds.map(principalStringToBytes),
        };
        return this.query(
            groupId,
            "search_messages",
            args,
            (res) => searchGroupChatResponse(res, this.groupIdToChatId(groupId)),
            GroupSearchMessagesArgs,
            GroupSearchMessagesResponse,
        );
    }

    // `rules`, unlike the group's other details, answers anyone who can see the group, a member or
    // not (with the invite code for a private group): the text if the rules are enabled
    getRulesBeforeJoining(groupId: string): Promise<RulesBeforeJoiningResponse> {
        return this.query(
            groupId,
            "rules",
            { invite_code: this.inviteCode(groupId) },
            (resp) => mapResult(resp, (value) => ({ kind: "success" as const, text: value.rules })),
            GroupRulesArgs,
            GroupRulesResponse,
        );
    }

    getInviteCode(groupId: string): Promise<InviteCodeResponse> {
        return this.query(
            groupId,
            "invite_code",
            {},
            (resp) => mapResult(resp, inviteCodeSuccess),
            TEmpty,
            GroupInviteCodeResponse,
        );
    }

    enableInviteCode(groupId: string): Promise<EnableInviteCodeResponse> {
        return this.update(
            groupId,
            "enable_invite_code",
            {},
            (resp) => mapResult(resp, enableOrResetInviteCodeSuccess),
            TEmpty,
            GroupEnableInviteCodeResponse,
        );
    }

    disableInviteCode(groupId: string): Promise<DisableInviteCodeResponse> {
        return this.update(groupId, "disable_invite_code", {}, unitResult, TEmpty, UnitResult);
    }

    resetInviteCode(groupId: string): Promise<ResetInviteCodeResponse> {
        return this.update(
            groupId,
            "reset_invite_code",
            {},
            (resp) => mapResult(resp, enableOrResetInviteCodeSuccess),
            TEmpty,
            GroupEnableInviteCodeResponse,
        );
    }

    threadPreviews(
        groupId: string,
        threadRootMessageIndexes: number[],
        latestClientThreadUpdate: bigint | undefined,
    ): Promise<ThreadPreviewsResponse> {
        return this.query(
            groupId,
            "thread_previews",
            {
                threads: threadRootMessageIndexes,
                latest_client_thread_update: latestClientThreadUpdate,
            },
            (resp) =>
                mapResult(resp, (value) =>
                    threadPreviewsSuccess(value, this.groupIdToChatId(groupId)),
                ),
            GroupThreadPreviewsArgs,
            GroupThreadPreviewsResponse,
        );
    }

    registerProposalVoteV2(
        groupId: string,
        messageIdx: number,
        adopt: boolean,
    ): Promise<RegisterProposalVoteResponse> {
        return this.update(
            groupId,
            "register_proposal_vote_v2",
            {
                adopt,
                message_index: messageIdx,
            },
            unitResult,
            GroupRegisterProposalVoteV2Args,
            UnitResult,
        );
    }

    localUserIndex(groupId: string): Promise<string> {
        return this.query(
            groupId,
            "local_user_index",
            {},
            (resp) => principalBytesToString(resp.Success),
            TEmpty,
            GroupLocalUserIndexResponse,
        );
    }

    declineInvitation(groupId: string): Promise<DeclineInvitationResponse> {
        return this.update(groupId, "decline_invitation", {}, unitResult, TEmpty, UnitResult);
    }

    toggleMuteNotifications(
        groupId: string,
        mute: boolean | undefined,
        muteAtEveryone: boolean | undefined,
    ): Promise<ToggleMuteNotificationResponse> {
        return this.update(
            groupId,
            "toggle_mute_notifications",
            { mute, mute_at_everyone: muteAtEveryone },
            unitResult,
            GroupToggleMuteNotificationsArgs,
            UnitResult,
        );
    }

    convertToCommunity(
        groupId: string,
        historyVisible: boolean,
        rules: Rules,
    ): Promise<ConvertToCommunityResponse> {
        return this.update(
            groupId,
            "convert_into_community",
            {
                history_visible_to_new_joiners: historyVisible,
                primary_language: undefined,
                permissions: undefined,
                rules,
            },
            (resp) => mapResult(resp, convertToCommunitySuccess),
            GroupConvertIntoCommunityArgs,
            GroupConvertIntoCommunityResponse,
        );
    }

    followThread(
        groupId: string,
        threadRootMessageIndex: number,
        follow: boolean,
        newAchievement: boolean,
    ): Promise<FollowThreadResponse> {
        const args = {
            thread_root_message_index: threadRootMessageIndex,
            new_achievement: newAchievement,
        };
        return this.update(
            groupId,
            follow ? "follow_thread" : "unfollow_thread",
            args,
            unitResult,
            GroupFollowThreadArgs,
            UnitResult,
        );
    }

    reportMessage(
        groupId: string,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
        deleteMessage: boolean,
        csam: boolean,
        reason: ReportReason,
    ): Promise<boolean> {
        return this.update(
            groupId,
            "report_message",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                delete: deleteMessage,
                csam,
                reason: apiReportReason(reason),
            },
            isSuccess,
            GroupReportMessageArgs,
            UnitResult,
        );
    }

    // Tips a message with a transfer the group pulls from the account `transfer` names, which
    // must have approved the group to, into the wallet of the message's sender, or for a relayed
    // message, of whoever linked the account it came from
    tipMessage(
        groupId: string,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
        transfer: PendingCryptocurrencyTransfer,
        decimals: number,
        username: string,
        displayName: string | undefined,
        newAchievement: boolean,
    ): Promise<TipMessageResponse> {
        return this.update(
            groupId,
            "tip_message",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                transfer: apiPendingTransaction(transfer),
                decimals,
                username,
                display_name: displayName,
                new_achievement: newAchievement,
            },
            unitResult,
            GroupTipMessageArgs,
            UnitResult,
        );
    }

    acceptP2PSwap(
        groupId: string,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
        pin: string | undefined,
        newAchievement: boolean,
        fromAccount: string | undefined,
    ): Promise<AcceptP2PSwapResponse> {
        return this.update(
            groupId,
            "accept_p2p_swap",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
                from_account: mapOptional(fromAccount, addressToIcrcAccount),
                pin,
                new_achievement: newAchievement,
            },
            (resp) => mapResult(resp, acceptP2PSwapSuccess),
            GroupAcceptP2pSwapArgs,
            GroupAcceptP2pSwapResponse,
        );
    }

    cancelP2PSwap(
        groupId: string,
        threadRootMessageIndex: number | undefined,
        messageId: bigint,
    ): Promise<CancelP2PSwapResponse> {
        return this.update(
            groupId,
            "cancel_p2p_swap",
            {
                thread_root_message_index: threadRootMessageIndex,
                message_id: messageId,
            },
            unitResult,
            GroupCancelP2pSwapArgs,
            UnitResult,
        );
    }

    joinVideoCall(
        groupId: string,
        messageId: bigint,
        newAchievement: boolean,
    ): Promise<JoinVideoCallResponse> {
        return this.update(
            groupId,
            "join_video_call",
            {
                message_id: messageId,
                new_achievement: newAchievement,
            },
            unitResult,
            GroupJoinVideoCallArgs,
            UnitResult,
        );
    }

    setVideoCallPresence(
        groupId: string,
        messageId: bigint,
        presence: VideoCallPresence,
        newAchievement: boolean,
    ): Promise<SetVideoCallPresenceResponse> {
        return this.update(
            groupId,
            "set_video_call_presence",
            {
                message_id: messageId,
                presence: apiVideoCallPresence(presence),
                new_achievement: newAchievement,
            },
            unitResult,
            GroupSetVideoCallPresenceArgs,
            UnitResult,
        );
    }

    videoCallParticipants(
        groupId: string,
        messageId: bigint,
        updatesSince?: bigint,
    ): Promise<VideoCallParticipantsResponse> {
        return this.query(
            groupId,
            "video_call_participants",
            {
                message_id: messageId,
                updated_since: updatesSince,
            },
            (resp) => mapResult(resp, videoCallParticipantsSuccess),
            GroupVideoCallParticipantsArgs,
            GroupVideoCallParticipantsResponse,
        );
    }

    cancelInvites(groupId: string, userIds: string[]): Promise<boolean> {
        return this.update(
            groupId,
            "cancel_invites",
            {
                user_ids: userIds.map(principalStringToBytes),
            },
            isSuccess,
            GroupCancelInvitesArgs,
            UnitResult,
        );
    }

    updateInstalledBot(
        groupId: string,
        botId: string,
        grantedPermissions: GrantedBotPermissions,
    ): Promise<boolean> {
        return this.update(
            groupId,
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
            GroupUpdateBotArgs,
            UnitResult,
        );
    }

    registerWebhook(
        groupId: string,
        name: string,
        avatar: string | undefined,
    ): Promise<FullWebhookDetails | undefined> {
        return this.update(
            groupId,
            "register_webhook",
            {
                name,
                avatar,
            },
            (resp) => {
                if (typeof resp === "object" && "Success" in resp) {
                    const result = webhookDetails(
                        {
                            id: resp.Success.id,
                            name,
                            avatar_id: resp.Success.avatar_id,
                        },
                        this.config.blobUrlPattern,
                        groupId,
                    );

                    return {
                        ...result,
                        secret: resp.Success.secret,
                    };
                }
                return undefined;
            },
            GroupRegisterWebhookArgs,
            GroupRegisterWebhookResponse,
        );
    }

    updateWebhook(
        groupId: string,
        id: string,
        name: string | undefined,
        avatar: OptionUpdate<string>,
    ): Promise<boolean> {
        return this.update(
            groupId,
            "update_webhook",
            {
                id: principalStringToBytes(id),
                name,
                avatar: apiOptionUpdateV2(identity, avatar),
            },
            isSuccess,
            GroupUpdateWebhookArgs,
            UnitResult,
        );
    }

    regenerateWebhook(groupId: string, id: string): Promise<string | undefined> {
        return this.update(
            groupId,
            "regenerate_webhook",
            {
                id: principalStringToBytes(id),
            },
            (resp) => {
                return typeof resp === "object" && "Success" in resp
                    ? resp.Success.secret
                    : undefined;
            },
            GroupRegenerateWebhookArgs,
            GroupRegenerateWebhookResponse,
        );
    }

    deleteWebhook(groupId: string, id: string): Promise<boolean> {
        return this.update(
            groupId,
            "delete_webhook",
            {
                id: principalStringToBytes(id),
            },
            isSuccess,
            GroupDeleteWebhookArgs,
            UnitResult,
        );
    }

    getWebhook(groupId: string, id: string): Promise<string | undefined> {
        return this.query(
            groupId,
            "webhook",
            {
                id: principalStringToBytes(id),
            },
            (resp) => {
                if (typeof resp === "object" && "Success" in resp) {
                    return resp.Success.secret;
                }
                console.log("Failed to get group webhook: ", id, resp);
                return undefined;
            },
            GroupWebhookArgs,
            GroupWebhookResponse,
        );
    }

    activeProposalTallies(groupId: string): Promise<[number, Tally][] | OCError> {
        return this.query(
            groupId,
            "active_proposal_tallies",
            {
                invite_code: this.inviteCode(groupId),
            },
            (resp) => mapResult(resp, (value) => proposalTallies(value.tallies)),
            GroupActiveProposalTalliesArgs,
            ActiveProposalTalliesResponse,
        );
    }

    private groupIdToChatId(groupId: string): GroupChatIdentifier {
        return {
            kind: "group_chat",
            groupId,
        };
    }
}
