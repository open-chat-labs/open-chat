use crate::chat_events_list::Reader;
use crate::expiring_events::ExpiringEvents;
use crate::last_updated_timestamps::LastUpdatedTimestamps;
use crate::metrics::{ChatMetricsInternal, MetricKey};
use crate::per_user_metrics::PerUserMetrics;
use crate::search_index::SearchIndex;
use crate::*;
use candid::Principal;
use constants::{ONE_MB, OPENCHAT_BOT_USER_ID};
use event_store_types::EventBuilder;
use oc_error_codes::{OCError, OCErrorCode};
use search::simple::Document;
use serde::{Deserialize, Serialize};
use serde_bytes::ByteBuf;
use stable_memory_map::{
    BaseKeyPrefix, ChatEventKeyPrefix, EventLastUpdatedKeyPrefix, EventsByLastUpdatedKeyPrefix, ExpiringEventKeyPrefix,
    MessageEventIndexesKeyPrefix, MessageIdKeyPrefix, SearchSenderKeyPrefix, SearchTokenKeyPrefix, UserMetricsKeyPrefix,
};
use std::cmp::max;
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::ops::DerefMut;
use tracing::error;
use types::{
    AuthorityReportState, BlobReference, BotChatEvent, BotMessageTip, BotNotification, BridgedUserId, CallKind,
    CallParticipant, CanisterId, Chat, ChatEvent, ChatEventCategory, ChatEventType, ChatType, CompletedCryptoTransaction,
    DiamondMembershipStatus, DirectChatCreated, EventContext, EventIndex, EventMetaData, EventWrapper, EventWrapperInternal,
    EventsTimeToLiveUpdated, GroupCanisterThreadDetails, GroupCreated, GroupFrozen, GroupUnfrozen, HydratedMention, Mention,
    Message, MessageContentInitial, MessageEditedEventPayload, MessageEventPayload, MessageId, MessageIndex, MessageMatch,
    MessageTippedEventPayload, Milliseconds, MiniAppStatusUpdate, ModerationCategories, ModerationReportStatus, MultiUserChat,
    OCResult, OgPreview, OptionUpdate, P2PSwapAccepted, P2PSwapCompleted, P2PSwapCompletedEventPayload, P2PSwapContent,
    P2PSwapStatus, PendingCryptoTransaction, PollVotes, ProposalRewardStatus, ProposalUpdate, Reaction,
    ReactionAddedEventPayload, RegisterVoteResult, ReserveP2PSwapSuccess, SenderContext, Tally, TimestampMillis,
    TimestampNanos, Timestamped, Tips, UserId, UserIdAndPrincipal, UserType, VideoCall, VideoCallEndedEventPayload,
    VideoCallParticipants, VideoCallPresence, VoteOperation, is_default,
};

// The patchable fields of a moderation-report card; each is applied when present so that
// verdict-status, authority-report and quarantine-flip updates can be sent independently
pub struct ModerationReportUpdates {
    pub status: Option<ModerationReportStatus>,
    pub authority_report: Option<AuthorityReportState>,
    pub auto_sanctioned: Option<bool>,
    pub reporters: Option<Vec<UserId>>,
}

// See `ChatEvents::export_for_import_into_community`
#[derive(Default)]
pub struct ChatEventsExport {
    pub user_metrics: Vec<(UserId, ByteBuf)>,
    pub message_event_index_chunks: Vec<(Option<MessageIndex>, Vec<ByteBuf>)>,
}

#[derive(Serialize, Deserialize)]
pub struct ChatEvents {
    chat: Chat,
    main: ChatEventsList,
    threads: BTreeMap<MessageIndex, ChatEventsList>,
    metrics: ChatMetricsInternal,
    #[serde(skip)]
    per_user_metrics: PerUserMetrics,
    frozen: bool,
    events_ttl: Timestamped<Option<Milliseconds>>,
    expiring_events: ExpiringEvents,
    last_updated_timestamps: LastUpdatedTimestamps,
    video_call_in_progress: Timestamped<Option<VideoCallInternal>>,
    anonymized_id: String,
    search_index: SearchIndex,
    bot_subscriptions: BTreeMap<ChatEventType, HashSet<UserId>>,
    #[serde(rename = "pt", default, skip_serializing_if = "BTreeMap::is_empty")]
    active_proposal_tallies: BTreeMap<EventIndex, Tally>,
    // Whether to skip the other user's metrics in a direct chat (see `skip_their_metrics`)
    #[serde(rename = "stm", default, skip_serializing_if = "is_default")]
    skip_their_metrics: bool,
}

impl ChatEvents {
    pub fn import_events(chat: Chat, events: Vec<(EventContext, ByteBuf)>) {
        stable_memory::write_events_as_bytes(chat, events);
    }

    // The prefixes of all the stable memory entries belonging to a single events list (ie. the
    // main events list or a thread), so that they can all be garbage collected once it is deleted
    pub fn stable_memory_key_prefixes(events_prefix: ChatEventKeyPrefix) -> Vec<BaseKeyPrefix> {
        let message_ids_prefix = MessageIdKeyPrefix::from(&events_prefix);
        let message_event_indexes_prefix = MessageEventIndexesKeyPrefix::from(&events_prefix);
        // Only the main events list has expiring events, last updated timestamps, user metrics and a
        // search index (the last updated timestamps of events in threads are stored under the main
        // events list's prefixes)
        let expiring_events_prefix = ExpiringEventKeyPrefix::try_from(&events_prefix).ok();
        let last_updated_prefix = EventLastUpdatedKeyPrefix::try_from(&events_prefix).ok();
        let by_last_updated_prefix = EventsByLastUpdatedKeyPrefix::try_from(&events_prefix).ok();
        let user_metrics_prefix = UserMetricsKeyPrefix::try_from(&events_prefix).ok();
        let search_token_prefix = SearchTokenKeyPrefix::try_from(&events_prefix).ok();
        let search_sender_prefix = SearchSenderKeyPrefix::try_from(&events_prefix).ok();
        let mut prefixes = vec![
            events_prefix.into(),
            message_ids_prefix.into(),
            message_event_indexes_prefix.into(),
        ];
        prefixes.extend(expiring_events_prefix.map(BaseKeyPrefix::from));
        prefixes.extend(last_updated_prefix.map(BaseKeyPrefix::from));
        prefixes.extend(by_last_updated_prefix.map(BaseKeyPrefix::from));
        prefixes.extend(user_metrics_prefix.map(BaseKeyPrefix::from));
        prefixes.extend(search_token_prefix.map(BaseKeyPrefix::from));
        prefixes.extend(search_sender_prefix.map(BaseKeyPrefix::from));
        prefixes
    }

    pub fn new_direct_chat(
        my_user_id: UserId,
        them: UserId,
        key_id: u32,
        events_ttl: Option<Milliseconds>,
        anonymized_id: u128,
        now: TimestampMillis,
    ) -> ChatEvents {
        let mut events = ChatEvents {
            chat: Chat::Direct(them.into()),
            main: ChatEventsList::new(ChatEventKeyPrefix::new_from_direct_chat_key_id(key_id, None)),
            threads: BTreeMap::new(),
            metrics: ChatMetricsInternal::default(),
            per_user_metrics: PerUserMetrics,
            frozen: false,
            events_ttl: Timestamped::new(events_ttl, now),
            expiring_events: ExpiringEvents::default(),
            last_updated_timestamps: LastUpdatedTimestamps::default(),
            video_call_in_progress: Timestamped::default(),
            anonymized_id: hex::encode(anonymized_id.to_be_bytes()),
            search_index: SearchIndex::default(),
            bot_subscriptions: BTreeMap::new(),
            active_proposal_tallies: BTreeMap::new(),
            skip_their_metrics: false,
        };
        events.skip_their_metrics(my_user_id);
        events.push_event(None, ChatEventInternal::DirectChatCreated(DirectChatCreated {}), now);
        events
    }

    pub fn new_group_chat(
        chat: MultiUserChat,
        name: String,
        description: String,
        created_by: UserId,
        events_ttl: Option<Milliseconds>,
        anonymized_id: u128,
        now: TimestampMillis,
    ) -> ChatEvents {
        let chat = chat.into();
        let mut events = ChatEvents {
            chat,
            main: ChatEventsList::new(ChatEventKeyPrefix::new_from_chat(chat, None)),
            threads: BTreeMap::new(),
            metrics: ChatMetricsInternal::default(),
            per_user_metrics: PerUserMetrics,
            frozen: false,
            events_ttl: Timestamped::new(events_ttl, now),
            expiring_events: ExpiringEvents::default(),
            last_updated_timestamps: LastUpdatedTimestamps::default(),
            video_call_in_progress: Timestamped::default(),
            anonymized_id: hex::encode(anonymized_id.to_be_bytes()),
            search_index: SearchIndex::default(),
            bot_subscriptions: BTreeMap::new(),
            active_proposal_tallies: BTreeMap::new(),
            skip_their_metrics: false,
        };

        events.push_event(
            None,
            ChatEventInternal::GroupChatCreated(Box::new(GroupCreated {
                name,
                description,
                created_by,
            })),
            now,
        );

        events
    }

    pub fn chat(&self) -> Chat {
        self.chat
    }

    // The prefix of the stable memory keys of the main events list, from which the prefixes of every
    // other entry belonging to the chat are derived
    pub fn stable_memory_prefix(&self) -> &ChatEventKeyPrefix {
        self.main.stable_memory_prefix()
    }

    // The prefixes of all the stable memory entries belonging to the chat, so that they can all be
    // garbage collected once the chat is deleted
    pub fn all_stable_memory_key_prefixes(&self) -> Vec<BaseKeyPrefix> {
        let mut prefixes = Self::stable_memory_key_prefixes(self.main.stable_memory_prefix().clone());
        prefixes.extend(self.legacy_direct_chat_prefix(None).map(BaseKeyPrefix::from));
        for root_message_index in self.threads.keys() {
            prefixes.extend(self.thread_stable_memory_key_prefixes(*root_message_index));
        }
        prefixes
    }

    // The prefixes of the stable memory entries belonging to a thread, derived from the main events
    // list's prefix so that they can still be built after the thread has been removed (eg. when its
    // root message expires)
    pub fn thread_stable_memory_key_prefixes(&self, root_message_index: MessageIndex) -> Vec<BaseKeyPrefix> {
        let mut prefixes = Self::stable_memory_key_prefixes(self.main.stable_memory_prefix().for_thread(root_message_index));
        prefixes.extend(
            self.legacy_direct_chat_prefix(Some(root_message_index))
                .map(BaseKeyPrefix::from),
        );
        prefixes
    }

    // The prefix of the legacy keys of a direct chat created before `key_id`s were introduced, from
    // which its events were moved to its `key_id` based keys, other than those of a thread removed
    // before they were moved, which are garbage collected along with the chat. This can be removed
    // along with the legacy key types.
    fn legacy_direct_chat_prefix(&self, thread_root_message_index: Option<MessageIndex>) -> Option<ChatEventKeyPrefix> {
        if let Chat::Direct(them) = self.chat {
            Some(ChatEventKeyPrefix::new_from_direct_chat_legacy(
                them.into(),
                thread_root_message_index,
            ))
        } else {
            None
        }
    }

    pub fn set_chat(&mut self, chat: Chat) {
        self.chat = chat;
        let prefix = ChatEventKeyPrefix::new_from_chat(chat, None);
        for (message_index, events_list) in self.threads.iter_mut() {
            events_list.set_stable_memory_prefix(prefix.for_thread(*message_index));
        }
        self.expiring_events.refresh_next_expiry(&prefix);
        self.main.set_stable_memory_prefix(prefix);
    }

    pub fn read_events_as_bytes_from_stable_memory(&self, after: Option<EventContext>) -> Vec<(EventContext, ByteBuf)> {
        stable_memory::read_events_as_bytes(self.main.stable_memory_prefix(), after, ONE_MB as usize)
    }

    // The events which were last updated after `since`, most recently updated first
    pub fn recently_updated_events(
        &self,
        since: TimestampMillis,
        max_count: usize,
    ) -> Vec<(Option<MessageIndex>, EventIndex, TimestampMillis)> {
        self.last_updated_timestamps
            .recently_updated_events(self.main.stable_memory_prefix(), since, max_count)
    }

    // What the chat holds in stable memory which isn't carried over with its events when a group is
    // imported into a community (see `import_events`): each user's metrics, and the chunks of each
    // events list's message event indexes. The community writes them under the channel's prefixes
    // with `import_from_group`.
    pub fn export_for_import_into_community(&self) -> ChatEventsExport {
        ChatEventsExport {
            user_metrics: self.per_user_metrics.export(self.main.stable_memory_prefix()),
            message_event_index_chunks: std::iter::once((None, &self.main))
                .chain(self.threads.iter().map(|(root, thread)| (Some(*root), thread)))
                .map(|(root, list)| (root, list.export_message_event_index_chunks()))
                .filter(|(_, chunks)| !chunks.is_empty())
                .collect(),
        }
    }

    // Writes what a group exported (see `export_for_import_into_community`) under this chat's
    // prefixes. This chat must be the group's, deserialized from its export, with its chat set to
    // the channel.
    pub fn import_from_group(&mut self, export: ChatEventsExport) {
        self.per_user_metrics
            .import(self.main.stable_memory_prefix(), export.user_metrics);
        for (root, chunks) in export.message_event_index_chunks {
            let list = match root {
                None => Some(&self.main),
                Some(root) => self.threads.get(&root),
            };
            if let Some(list) = list {
                list.import_message_event_index_chunks(chunks);
            }
        }
    }

    // Called with the user whose copy of the direct chat this is, so that the other user's metrics
    // are no longer stored (and any already stored are deleted), since only that user's own metrics
    // are ever read. This has no effect on the user's chat with themselves.
    pub fn skip_their_metrics(&mut self, my_user_id: UserId) {
        if !self.skip_their_metrics {
            self.skip_their_metrics =
                self.per_user_metrics
                    .skip_their_metrics(self.main.stable_memory_prefix(), self.chat, my_user_id);
        }
    }

    pub fn thread_keys(&self) -> impl Iterator<Item = MessageIndex> + '_ {
        self.threads.keys().copied()
    }

    // The thread's details for the summary of `my_user_id`
    pub fn thread_details(
        &self,
        thread_root_message_index: &MessageIndex,
        my_user_id: UserId,
    ) -> Option<GroupCanisterThreadDetails> {
        self.threads
            .get(thread_root_message_index)
            .map(|t| GroupCanisterThreadDetails {
                root_message_index: *thread_root_message_index,
                latest_event: t.latest_event_index().unwrap_or_default(),
                latest_message: t.latest_message_index().unwrap_or_default(),
                last_updated: t.latest_event_timestamp().unwrap_or_default(),
                my_latest_replies: t.latest_messages_sent_by(my_user_id),
            })
    }

    pub fn push_message<P: EventPusher>(
        &mut self,
        args: PushMessageArgs,
        mut event_pusher: Option<P>,
    ) -> (EventWrapper<Message>, Option<BotNotification>) {
        let events_list = if let Some(root_message_index) = args.thread_root_message_index {
            self.threads
                .entry(root_message_index)
                .or_insert_with(|| ChatEventsList::new(self.main.stable_memory_prefix().for_thread(root_message_index)))
        } else {
            &mut self.main
        };

        let video_call_type = if let MessageContentInternal::VideoCall(vc) = &args.content { Some(vc.call_type) } else { None };

        if let Some(event_pusher) = event_pusher.as_mut() {
            let event_payload = MessageEventPayload {
                message_type: args.content.content_type().to_string(),
                chat_type: ChatType::from(&self.chat).to_string(),
                chat_id: self.anonymized_id.clone(),
                thread: args.thread_root_message_index.is_some(),
                sender_is_bot: args.sender_is_bot,
                content_specific_payload: args.content.event_payload(),
            };

            event_pusher.push(
                EventBuilder::new("message_sent", args.now)
                    .with_user(args.sender.to_string(), true)
                    .with_source(self.chat.canister_id().to_string(), true)
                    .with_json_payload(&event_payload)
                    .build(),
            );
        }

        let message_index = events_list.next_message_index();
        let message_internal = MessageInternal {
            message_index,
            message_id: args.message_id,
            sender: args.sender,
            content: args.content,
            sender_context: args.sender_context,
            replies_to: args.replies_to,
            reactions: Vec::new(),
            tips: Tips::default(),
            last_edited: None,
            deleted_by: None,
            thread_summary: None,
            forwarded: args.forwarded,
            block_level_markdown: args.block_level_markdown,
            og_previews: args.og_previews,
            moderation_flags: 0,
        };

        add_to_metrics(
            &mut self.metrics,
            &mut self.per_user_metrics,
            self.main.stable_memory_prefix(),
            self.chat,
            self.skip_their_metrics,
            args.sender,
            |m| message_internal.add_to_metrics(m),
            args.now,
        );

        // The sender's principal isn't known here, but nothing in a new message depends on it
        let sender = UserIdAndPrincipal::new(message_internal.sender, message_internal.sender.as_principal());
        let reply_recipient = message_internal.reply_recipient();
        let message = message_internal.clone().hydrate(Some(sender));

        let push_event_result = self.push_event(
            args.thread_root_message_index,
            ChatEventInternal::Message(Box::new(message_internal)),
            args.now,
        );

        if let Some(root_message_index) = args.thread_root_message_index {
            let _ = self.update_thread_summary(
                root_message_index,
                |thread_summary, root_message_recipient| {
                    thread_summary.mark_message_added(
                        args.sender,
                        &args.mentioned,
                        root_message_recipient,
                        push_event_result.index,
                        args.now,
                    );
                    // Whoever used the command a bot's message responds to follows the thread, as if
                    // they'd posted it, so replies to the response reach them
                    thread_summary.followers.insert(reply_recipient);
                    true
                },
                EventIndex::default(),
                true,
                args.now,
            );
        }

        if let Some(call_type) = video_call_type {
            if let Some(vc) = &self.video_call_in_progress.value {
                let _ = self.end_video_call(vc.message_index.into(), args.now, event_pusher);
            }

            self.video_call_in_progress = Timestamped::new(
                Some(VideoCallInternal {
                    message_index,
                    call_type,
                }),
                args.now,
            );
        }

        (
            EventWrapper {
                index: push_event_result.index,
                timestamp: args.now,
                expires_at: push_event_result.expires_at,
                event: message,
            },
            push_event_result.bot_notification,
        )
    }

    // An edit only changes the text: a text message's text, or the caption of an image, video, audio,
    // file or gif (see `MessageContentInternal::with_text`)
    pub fn edit_message<P: EventPusher>(
        &mut self,
        args: EditMessageArgs,
        event_pusher: Option<P>,
    ) -> OCResult<EditMessageSuccess> {
        let text = args.text;
        self.update_message_content(
            ContentUpdate {
                sender: args.sender,
                min_visible_event_index: args.min_visible_event_index,
                thread_root_message_index: args.thread_root_message_index,
                message_id: args.message_id,
                block_level_markdown: args.block_level_markdown,
                og_previews: args.og_previews,
                finalise_bot_message: false,
                now: args.now,
            },
            |message| message.content.with_text(text),
            event_pusher,
        )
    }

    // A bot replacing the content of a message it hasn't finished sending, eg. a "Thinking ..."
    // placeholder with the image it was making. Unlike an edit, this can change the message's type.
    pub fn update_unfinalised_bot_message<P: EventPusher>(
        &mut self,
        args: UpdateUnfinalisedBotMessageArgs,
        event_pusher: Option<P>,
    ) -> OCResult<EditMessageSuccess> {
        let content = args.content;
        self.update_message_content(
            ContentUpdate {
                sender: args.bot,
                min_visible_event_index: args.min_visible_event_index,
                thread_root_message_index: args.thread_root_message_index,
                message_id: args.message_id,
                block_level_markdown: Some(args.block_level_markdown),
                og_previews: args.og_previews,
                finalise_bot_message: args.finalise,
                now: args.now,
            },
            |message| {
                if message.bot_context().is_some_and(|b| !b.finalised) {
                    Ok(content)
                } else {
                    Err(OCErrorCode::MessageAlreadyFinalized.into())
                }
            },
            event_pusher,
        )
    }

    fn update_message_content<P: EventPusher>(
        &mut self,
        update: ContentUpdate,
        new_content: impl FnOnce(&MessageInternal) -> OCResult<MessageContentInternal>,
        event_pusher: Option<P>,
    ) -> OCResult<EditMessageSuccess> {
        let sender = update.sender;
        let thread_root_message_index = update.thread_root_message_index;
        let now = update.now;
        let chat = self.chat;
        let anonymized_id = self.anonymized_id.clone();

        match self.update_message(
            thread_root_message_index,
            update.message_id.into(),
            update.min_visible_event_index,
            now,
            true,
            ChatEventType::MessageEdited,
            |message, event| {
                Self::update_message_content_inner(message, event, update, new_content, chat, anonymized_id, event_pusher)
            },
        ) {
            Ok(result) => {
                let bot_notification = result.bot_notification;
                let (message_index, event, documents) = result.value;
                if thread_root_message_index.is_none()
                    && let Some((old_document, new_document)) = documents
                {
                    self.search_index
                        .update(self.main.stable_memory_prefix(), message_index, &old_document, &new_document);
                }

                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    sender,
                    |m| m.incr(MetricKey::Edits, 1),
                    now,
                );
                Ok(EditMessageSuccess {
                    message_index,
                    event,
                    bot_notification,
                })
            }
            Err(UpdateEventError::NoChange(Ok((message_index, event)))) => Ok(EditMessageSuccess {
                message_index,
                event,
                bot_notification: None,
            }),
            Err(UpdateEventError::NoChange(Err(e))) => Err(e),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    #[expect(clippy::type_complexity)]
    fn update_message_content_inner<P: EventPusher>(
        message: &mut MessageInternal,
        event: EventMetaData,
        args: ContentUpdate,
        new_content: impl FnOnce(&MessageInternal) -> OCResult<MessageContentInternal>,
        chat: Chat,
        anonymized_id: String,
        mut event_pusher: Option<P>,
    ) -> Result<
        (MessageIndex, EventMetaData, Option<(Document, Document)>),
        UpdateEventError<OCResult<(MessageIndex, EventMetaData)>>,
    > {
        if message.sender != args.sender || matches!(message.content, MessageContentInternal::Deleted(_)) {
            return Err(UpdateEventError::NoChange(Err(OCErrorCode::InitiatorNotAuthorized.into())));
        }

        let content = new_content(message).map_err(|e| UpdateEventError::NoChange(Err(e)))?;

        let existing_text = message.content.text();
        let new_text = content.text();
        let block_level_markdown_update = args.block_level_markdown.filter(|md| *md != message.block_level_markdown);

        if new_text != existing_text || block_level_markdown_update.is_some() || args.og_previews != message.og_previews {
            let edited = new_text.map(|t| t.replace("#LINK_REMOVED", ""))
                != existing_text.map(|t| t.replace("#LINK_REMOVED", ""))
                || block_level_markdown_update.is_some();

            let old_length = message.content.text_length();
            let old_document = Document::from(&message.content);
            message.content = content;
            message.og_previews = args.og_previews;

            // Deleted messages aren't in the search index, so there is nothing to update
            let documents = message
                .deleted_by
                .is_none()
                .then(|| (old_document, Document::from(&message.content)));

            if edited {
                if let Some(block_level_markdown) = block_level_markdown_update {
                    message.block_level_markdown = block_level_markdown;
                }

                let already_edited = message.last_edited.is_some();
                message.last_edited = Some(args.now);

                if args.finalise_bot_message
                    && let Some(bot_context) = message.bot_context_mut()
                {
                    bot_context.finalised = true;
                }

                if let Some(event_pusher) = event_pusher.as_mut() {
                    let new_length = message.content.text_length();
                    let payload = MessageEditedEventPayload {
                        message_type: message.content.content_type().to_string(),
                        chat_type: ChatType::from(&chat).to_string(),
                        chat_id: anonymized_id,
                        thread: args.thread_root_message_index.is_some(),
                        already_edited,
                        old_length,
                        new_length,
                    };

                    event_pusher.push(
                        EventBuilder::new("message_edited", args.now)
                            .with_user(args.sender.to_string(), true)
                            .with_source(chat.canister_id().to_string(), true)
                            .with_json_payload(&payload)
                            .build(),
                    );
                }
            }
            return Ok((message.message_index, event, documents));
        }

        Err(UpdateEventError::NoChange(Ok((message.message_index, event))))
    }

    pub fn last_updated(&self) -> Option<TimestampMillis> {
        max(
            self.main.latest_event_timestamp(),
            self.last_updated_timestamps.latest_update(),
        )
    }

    pub fn delete_messages(&mut self, args: DeleteUndeleteMessagesArgs) -> Vec<(MessageId, OCResult<DeleteMessageSuccess>)> {
        args.iter()
            .map(|delete_message_args| (delete_message_args.message_id, self.delete_message(delete_message_args)))
            .collect()
    }

    pub fn undelete_messages(&mut self, args: DeleteUndeleteMessagesArgs) -> Vec<(MessageId, OCResult<Vec<BotNotification>>)> {
        args.iter()
            .map(|undelete_message_args| (undelete_message_args.message_id, self.undelete_message(undelete_message_args)))
            .collect()
    }

    fn delete_message(&mut self, args: DeleteUndeleteMessageArgs) -> OCResult<DeleteMessageSuccess> {
        match self.update_message_notifying(
            args.thread_root_message_index,
            args.message_id.into(),
            args.min_visible_event_index,
            args.now,
            true,
            ChatEventType::MessageDeleted,
            |message, _| Self::delete_message_inner(message, &args),
            |d| d.bot,
        ) {
            Ok((result, sender_bot_notification)) => {
                let DeletedOrRestored {
                    sender,
                    message_index,
                    document,
                    reported,
                    ..
                } = result.value;

                if reported {
                    add_to_metrics(
                        &mut self.metrics,
                        &mut self.per_user_metrics,
                        self.main.stable_memory_prefix(),
                        self.chat,
                        self.skip_their_metrics,
                        sender,
                        |m| m.incr(MetricKey::ReportedMessages, 1),
                        args.now,
                    );
                }
                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    args.caller,
                    |m| m.incr(MetricKey::DeletedMessages, 1),
                    args.now,
                );
                if args.thread_root_message_index.is_none() {
                    self.search_index
                        .remove(self.main.stable_memory_prefix(), message_index, sender, &document);
                }
                Ok(DeleteMessageSuccess {
                    sender,
                    bot_notifications: result.bot_notification.into_iter().chain(sender_bot_notification).collect(),
                })
            }
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    // The deletion counts as reporting the message unless the caller is its sender or, for a bot's
    // response to a command, the user who used the command
    fn delete_message_inner(
        message: &mut MessageInternal,
        args: &DeleteUndeleteMessageArgs,
    ) -> Result<DeletedOrRestored, UpdateEventError<OCErrorCode>> {
        let own_message = message.deletable_as_own_by(args.caller);
        if own_message || args.is_admin {
            if message.is_deleted() {
                Err(UpdateEventError::NoChange(OCErrorCode::NoChange))
            } else if matches!(message.content, MessageContentInternal::VideoCall(ref c) if c.ended.is_none()) {
                Err(UpdateEventError::NoChange(OCErrorCode::InitiatorNotAuthorized))
            } else {
                let sender = message.sender;
                message.deleted_by = Some(DeletedByInternal {
                    deleted_by: args.caller,
                    timestamp: args.now,
                });
                Ok(DeletedOrRestored {
                    sender,
                    message_index: message.message_index,
                    document: Document::from(&message.content),
                    reported: !own_message,
                    bot: message.sent_by_bot().filter(|bot| *bot != args.caller),
                })
            }
        } else {
            Err(UpdateEventError::NoChange(OCErrorCode::InitiatorNotAuthorized))
        }
    }

    // Restores a message deleted by automated moderation, after a Dismissed verdict on the
    // report. Bypasses member permission checks (the caller is the user_index) by acting as
    // the original deleter.
    pub fn moderation_undelete(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> OCResult<Vec<BotNotification>> {
        let deleted_by = self
            .events_reader(EventIndex::default(), thread_root_message_index, None)
            .and_then(|reader| reader.message_internal(message_id.into()))
            .and_then(|message| message.deleted_by.as_ref().map(|db| db.deleted_by))
            .ok_or(OCErrorCode::MessageNotFound)?;

        // A moderation restore means the allegation was dismissed: clear the CSAM flag first,
        // since the flag alone is what locks quarantined content (making the read/undelete
        // gates unconditional closes the hole where a self-deleting sender was exempt)
        let _ = self.flag_message(
            thread_root_message_index,
            message_id,
            types::ModerationCategories::default(),
            now,
        );

        self.undelete_message(DeleteUndeleteMessageArgs {
            caller: deleted_by,
            is_admin: false,
            min_visible_event_index: EventIndex::default(),
            thread_root_message_index,
            message_id,
            now,
        })
    }

    fn undelete_message(&mut self, args: DeleteUndeleteMessageArgs) -> OCResult<Vec<BotNotification>> {
        match self.update_message_notifying(
            args.thread_root_message_index,
            args.message_id.into(),
            args.min_visible_event_index,
            args.now,
            true,
            ChatEventType::MessageDeleted,
            |message, _| Self::undelete_message_inner(message, &args),
            |d| d.bot,
        ) {
            Ok((result, sender_bot_notification)) => {
                let DeletedOrRestored {
                    sender,
                    message_index,
                    document,
                    reported,
                    ..
                } = result.value;
                if reported {
                    add_to_metrics(
                        &mut self.metrics,
                        &mut self.per_user_metrics,
                        self.main.stable_memory_prefix(),
                        self.chat,
                        self.skip_their_metrics,
                        sender,
                        |m| m.decr(MetricKey::ReportedMessages, 1),
                        args.now,
                    );
                }
                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    args.caller,
                    |m| m.decr(MetricKey::DeletedMessages, 1),
                    args.now,
                );
                if args.thread_root_message_index.is_none() {
                    self.search_index
                        .add(self.main.stable_memory_prefix(), message_index, sender, &document);
                }
                Ok(result.bot_notification.into_iter().chain(sender_bot_notification).collect())
            }
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn undelete_message_inner(
        message: &mut MessageInternal,
        args: &DeleteUndeleteMessageArgs,
    ) -> Result<DeletedOrRestored, UpdateEventError<OCErrorCode>> {
        let Some(deleted_by) = message.deleted_by.as_ref().map(|db| db.deleted_by) else {
            return Err(UpdateEventError::NoChange(OCErrorCode::NoChange));
        };

        // Quarantined messages (CSAM-flagged) cannot be restored by anyone - including a
        // sender who self-deleted before the detection. The moderation Dismissed-verdict path
        // clears the flag before restoring, so it alone passes this gate.
        if message.moderation_flags & types::ModerationCategories::SEXUAL_MINORS.bits() != 0 {
            return Err(UpdateEventError::NoChange(OCErrorCode::InitiatorNotAuthorized));
        }

        if deleted_by == args.caller || (args.is_admin && message.sender != deleted_by) {
            match message.content {
                MessageContentInternal::Deleted(_) => Err(UpdateEventError::NoChange(OCErrorCode::MessageHardDeleted)),
                MessageContentInternal::Crypto(_) => Err(UpdateEventError::NoChange(OCErrorCode::InvalidMessageType)),
                _ => {
                    let sender = message.sender;
                    let reported = !message.deletable_as_own_by(deleted_by);
                    message.deleted_by = None;
                    Ok(DeletedOrRestored {
                        sender,
                        message_index: message.message_index,
                        document: Document::from(&message.content),
                        reported,
                        bot: message.sent_by_bot().filter(|bot| *bot != args.caller),
                    })
                }
            }
        } else {
            Err(UpdateEventError::NoChange(OCErrorCode::InitiatorNotAuthorized))
        }
    }

    // The UserId returned is the message sender
    pub fn remove_deleted_message_content(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> Option<(MessageContentInternal, UserId)> {
        if let Ok((content, sender)) = self
            .update_message(
                thread_root_message_index,
                message_id.into(),
                EventIndex::default(),
                now,
                false,
                ChatEventType::MessageDeleted,
                |message, _| Self::remove_deleted_message_content_inner(message),
            )
            .map(|r| r.value)
        {
            Some((content, sender))
        } else {
            None
        }
    }

    fn remove_deleted_message_content_inner(
        message: &mut MessageInternal,
    ) -> Result<(MessageContentInternal, UserId), UpdateEventError> {
        let Some(deleted_by) = message.deleted_by.clone() else {
            return Err(UpdateEventError::NoChange(()));
        };

        let content = std::mem::replace(&mut message.content, MessageContentInternal::Deleted(deleted_by));
        let sender = message.sender;

        Ok((content, sender))
    }

    // The MiniApp service updating a card's status: the game starting with its players and settings,
    // then its finishing with its result and end state. The rest of the card never changes, and nor
    // does any of it once the game is finished. Unlike an edit, the message isn't marked as edited.
    pub fn update_mini_app(&mut self, args: UpdateMiniAppArgs) -> OCResult {
        // A retry of a write which went through, which the card already says, changes nothing, so the
        // message isn't marked updated for every member to sync again
        if let Some((message, _)) =
            self.message_internal(EventIndex::default(), args.thread_root_message_index, args.message_id.into())
            && message.deleted_by.is_none()
            && let MessageContentInternal::MiniApp(card) = &message.content
        {
            let mut updated = card.clone();
            updated.update(args.update.clone())?;
            if updated.status == card.status {
                return Ok(());
            }
        }
        match self.update_message(
            args.thread_root_message_index,
            args.message_id.into(),
            EventIndex::default(),
            args.now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::update_mini_app_inner(message, args.update),
        ) {
            Ok(_) => Ok(()),
            Err(UpdateEventError::NoChange(error)) => Err(error),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn update_mini_app_inner(
        message: &mut MessageInternal,
        update: MiniAppStatusUpdate,
    ) -> Result<(), UpdateEventError<OCError>> {
        if message.deleted_by.is_some() {
            return Err(UpdateEventError::NotFound);
        }
        let MessageContentInternal::MiniApp(card) = &mut message.content else {
            return Err(UpdateEventError::NoChange(OCErrorCode::InvalidMessageType.into()));
        };
        card.update(update).map_err(UpdateEventError::NoChange)
    }

    pub fn register_poll_vote(
        &mut self,
        args: RegisterPollVoteArgs,
    ) -> OCResult<UpdateMessageSuccess<RegisterPollVoteSuccess>> {
        match self.update_message(
            args.thread_root_message_index,
            args.message_index.into(),
            args.min_visible_event_index,
            args.now,
            true,
            ChatEventType::MessagePollVote,
            |message, _| Self::register_poll_vote_inner(message, &args),
        ) {
            Ok(result) => {
                if result.value.updated {
                    match args.operation {
                        VoteOperation::RegisterVote => {
                            if !result.value.existing_vote_removed {
                                add_to_metrics(
                                    &mut self.metrics,
                                    &mut self.per_user_metrics,
                                    self.main.stable_memory_prefix(),
                                    self.chat,
                                    self.skip_their_metrics,
                                    args.user_id,
                                    |m| m.incr(MetricKey::PollVotes, 1),
                                    args.now,
                                );
                            }
                        }
                        VoteOperation::DeleteVote => {
                            add_to_metrics(
                                &mut self.metrics,
                                &mut self.per_user_metrics,
                                self.main.stable_memory_prefix(),
                                self.chat,
                                self.skip_their_metrics,
                                args.user_id,
                                |m| m.decr(MetricKey::PollVotes, 1),
                                args.now,
                            );
                        }
                    }
                }
                Ok(result)
            }
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::PollNotFound.into()),
        }
    }

    fn register_poll_vote_inner(
        message: &mut MessageInternal,
        args: &RegisterPollVoteArgs,
    ) -> Result<RegisterPollVoteSuccess, UpdateEventError<OCErrorCode>> {
        let MessageContentInternal::Poll(p) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        let result = p.register_vote(args.user_id, args.option_index, args.operation);
        let poll_creator = message.sender;

        match result {
            RegisterVoteResult::Success(existing_vote_removed) => Ok(RegisterPollVoteSuccess {
                poll_creator,
                votes: p.votes(Some(args.user_id)),
                existing_vote_removed,
                updated: true,
            }),
            RegisterVoteResult::SuccessNoChange => Ok(RegisterPollVoteSuccess {
                poll_creator,
                votes: p.votes(Some(args.user_id)),
                existing_vote_removed: false,
                updated: false,
            }),
            RegisterVoteResult::PollEnded => Err(UpdateEventError::NoChange(OCErrorCode::PollEnded)),
            RegisterVoteResult::OptionIndexOutOfRange => Err(UpdateEventError::NoChange(OCErrorCode::PollOptionNotFound)),
            RegisterVoteResult::UserCannotChangeVote => Err(UpdateEventError::NoChange(OCErrorCode::CannotChangeVote)),
        }
    }

    pub fn end_poll(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_index: MessageIndex,
        now: TimestampMillis,
    ) -> EndPollResult {
        use EndPollResult::*;

        match self.update_message(
            thread_root_message_index,
            message_index.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessagePollEnded,
            |message, _| Self::end_poll_inner(message),
        ) {
            Ok(result) => Success(Box::new(result)),
            Err(UpdateEventError::NoChange(_)) => UnableToEndPoll,
            Err(UpdateEventError::NotFound) => PollNotFound,
        }
    }

    fn end_poll_inner(message: &mut MessageInternal) -> Result<(), UpdateEventError> {
        let MessageContentInternal::Poll(p) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if !p.ended && p.config.end_date.is_some() {
            p.ended = true;
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    pub fn final_payments(&mut self, message_index: MessageIndex, now_nanos: TimestampNanos) -> Vec<PendingCryptoTransaction> {
        self.update_message(
            None,
            message_index.into(),
            EventIndex::default(),
            now_nanos / 1_000_000,
            false,
            ChatEventType::MessageOther,
            |message, _| Self::final_payments_inner(message, now_nanos),
        )
        .ok()
        .map(|r| r.value)
        .unwrap_or_default()
    }

    fn final_payments_inner(
        message: &mut MessageInternal,
        now_nanos: TimestampNanos,
    ) -> Result<Vec<PendingCryptoTransaction>, UpdateEventError> {
        let MessageContentInternal::Prize(p) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        Ok(p.final_payments(message.sender, now_nanos))
    }

    pub fn record_proposal_vote(
        &mut self,
        user_id: UserId,
        min_visible_event_index: EventIndex,
        message_index: MessageIndex,
        adopt: bool,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess> {
        match self.update_message(
            None,
            message_index.into(),
            min_visible_event_index,
            now,
            false,
            ChatEventType::MessageOther,
            |message, _| Self::record_proposal_vote_inner(message, user_id, adopt),
        ) {
            Ok(success) => Ok(success),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::ProposalNotFound.into()),
        }
    }

    fn record_proposal_vote_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        adopt: bool,
    ) -> Result<(), UpdateEventError<bool>> {
        let MessageContentInternal::GovernanceProposal(proposal) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if let Some(vote) = proposal.vote(user_id) {
            return Err(UpdateEventError::NoChange(vote));
        }

        // We choose not to update the `last_updated` field on the message here because the update
        // is private, only visible to the current user, and updating the field would cause the
        // message to be returned to all users unnecessarily.
        proposal.votes.insert(user_id, adopt);
        Ok(())
    }

    pub fn update_proposals(&mut self, user_id: UserId, updates: Vec<ProposalUpdate>, now: TimestampMillis) -> bool {
        let mut mark_chat_updated = false;
        // The events updated are written back together once every update has been applied, so that
        // each node of the stable memory map is written once rather than once per proposal. An event
        // updated more than once is read from those already updated.
        let mut updated: BTreeMap<EventIndex, EventWrapperInternal<ChatEventInternal>> = BTreeMap::new();
        for update in updates {
            // If only the tally has been updated, skip marking the message as having been updated
            let should_mark_updated = update.deadline.is_some() || update.reward_status.is_some() || update.status.is_some();
            let tally_update = update.latest_tally.clone();

            let Some(event_index) = self.main.event_index(update.message_id.into()) else {
                continue;
            };
            let Some(mut event) = updated
                .get(&event_index)
                .cloned()
                .or_else(|| self.main.get_event(event_index.into(), EventIndex::default(), None))
            else {
                continue;
            };
            let Ok(reward_status) = Self::update_message_inner(&mut event, |message, _| {
                Self::update_proposal_inner(message, user_id, update, now)
            }) else {
                continue;
            };
            updated.insert(event_index, event);

            if !matches!(reward_status, ProposalRewardStatus::AcceptVotes) {
                self.active_proposal_tallies.remove(&event_index);
            } else if let Some(tally) = tally_update {
                self.active_proposal_tallies.insert(event_index, tally);
            }
            if should_mark_updated {
                self.last_updated_timestamps
                    .mark_updated(self.main.stable_memory_prefix(), None, event_index, now);
                mark_chat_updated = true;
            }
        }
        self.main.replace_events(updated.into_values().collect());
        mark_chat_updated
    }

    fn update_proposal_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        update: ProposalUpdate,
        now: TimestampMillis,
    ) -> Result<ProposalRewardStatus, UpdateEventError> {
        if message.sender == user_id
            && let MessageContentInternal::GovernanceProposal(p) = &mut message.content
        {
            p.proposal.update_status(update.into(), now);
            return Ok(p.proposal.reward_status());
        }
        Err(UpdateEventError::NotFound)
    }

    pub fn active_proposal_tallies(&self) -> Vec<(EventIndex, Tally)> {
        self.active_proposal_tallies
            .iter()
            .map(|(idx, tally)| (*idx, tally.clone()))
            .collect()
    }

    pub fn flag_message(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        categories: ModerationCategories,
        now: TimestampMillis,
    ) -> OCResult<EventIndex> {
        match self.update_event(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            Some(now),
            |event| {
                if let ChatEventInternal::Message(m) = &mut event.event {
                    if m.moderation_flags == categories.bits() {
                        Err(UpdateEventError::NoChange(()))
                    } else {
                        m.moderation_flags = categories.bits();
                        Ok(())
                    }
                } else {
                    Err(UpdateEventError::NotFound)
                }
            },
        ) {
            Ok(result) => Ok(result.event_index),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    pub fn update_moderation_report(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        updates: ModerationReportUpdates,
        now: TimestampMillis,
    ) -> OCResult<()> {
        let ModerationReportUpdates {
            status,
            authority_report,
            auto_sanctioned,
            reporters,
        } = updates;
        match self.update_event(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            Some(now),
            |event| {
                if let ChatEventInternal::Message(m) = &mut event.event
                    && let MessageContentInternal::ModerationReport(report) = &mut m.content
                {
                    let mut changed = false;
                    if let Some(status) = status
                        && report.status != status
                    {
                        report.status = status;
                        changed = true;
                    }
                    if let Some(authority_report) = authority_report
                        && report.authority_report.as_ref() != Some(&authority_report)
                    {
                        report.authority_report = Some(authority_report);
                        changed = true;
                    }
                    if let Some(auto_sanctioned) = auto_sanctioned
                        && report.auto_sanctioned != auto_sanctioned
                    {
                        report.auto_sanctioned = auto_sanctioned;
                        changed = true;
                    }
                    if let Some(reporters) = reporters
                        && report.reporters != reporters
                    {
                        report.reporters = reporters;
                        changed = true;
                    }
                    if changed { Ok(()) } else { Err(UpdateEventError::NoChange(())) }
                } else {
                    Err(UpdateEventError::NotFound)
                }
            },
        ) {
            Ok(_) => Ok(()),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    pub fn add_reaction<P: EventPusher>(
        &mut self,
        args: AddRemoveReactionArgs,
        event_pusher: Option<P>,
    ) -> OCResult<UpdateMessageSuccess<MessageInternal>> {
        if !args.reaction.is_valid() {
            return Err(OCErrorCode::InvalidReaction.with_message(format!("{:?}", args.reaction)));
        }

        let user_id = args.user_id;
        let now = args.now;
        let chat = self.chat;
        let anonymized_id = self.anonymized_id.clone();

        match self.update_message(
            args.thread_root_message_index,
            args.message_id.into(),
            args.min_visible_event_index,
            now,
            true,
            ChatEventType::MessageReaction,
            |message, _| Self::add_reaction_inner(message, args, chat, anonymized_id, event_pusher),
        ) {
            Ok(result) => {
                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    user_id,
                    |m| m.incr(MetricKey::Reactions, 1),
                    now,
                );
                Ok(result)
            }
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn add_reaction_inner<P: EventPusher>(
        message: &mut MessageInternal,
        args: AddRemoveReactionArgs,
        chat: Chat,
        anonymized_id: String,
        mut event_pusher: Option<P>,
    ) -> Result<MessageInternal, UpdateEventError> {
        let added = if let Some((_, users)) = message.reactions.iter_mut().find(|(r, _)| *r == args.reaction) {
            users.insert(args.user_id)
        } else {
            message
                .reactions
                .push((args.reaction, vec![args.user_id].into_iter().collect()));
            true
        };

        if !added {
            return Err(UpdateEventError::NoChange(()));
        }

        if let Some(event_pusher) = event_pusher.as_mut() {
            let payload = ReactionAddedEventPayload {
                message_type: message.content.content_type().to_string(),
                chat_type: ChatType::from(&chat).to_string(),
                chat_id: anonymized_id.clone(),
                thread: args.thread_root_message_index.is_some(),
            };

            event_pusher.push(
                EventBuilder::new("reaction_added", args.now)
                    .with_user(args.user_id.to_string(), true)
                    .with_source(chat.canister_id().to_string(), true)
                    .with_json_payload(&payload)
                    .build(),
            );
        }

        Ok(message.clone())
    }

    pub fn remove_reaction(&mut self, args: AddRemoveReactionArgs) -> OCResult<UpdateMessageSuccess> {
        match self.update_message(
            args.thread_root_message_index,
            args.message_id.into(),
            args.min_visible_event_index,
            args.now,
            true,
            ChatEventType::MessageReaction,
            |message, _| Self::remove_reaction_inner(message, &args),
        ) {
            Ok(result) => {
                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    args.user_id,
                    |m| m.decr(MetricKey::Reactions, 1),
                    args.now,
                );
                Ok(result)
            }
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn remove_reaction_inner(message: &mut MessageInternal, args: &AddRemoveReactionArgs) -> Result<(), UpdateEventError> {
        let (removed, is_empty) = message
            .reactions
            .iter_mut()
            .find(|(r, _)| *r == args.reaction)
            .map(|(_, u)| (u.remove(&args.user_id), u.is_empty()))
            .unwrap_or_default();

        if !removed {
            return Err(UpdateEventError::NoChange(()));
        }

        if is_empty {
            message.reactions.retain(|(_, u)| !u.is_empty());
        }

        Ok(())
    }

    pub fn tip_message<P: EventPusher>(
        &mut self,
        args: TipMessageArgs,
        min_visible_event_index: EventIndex,
        event_pusher: Option<P>,
    ) -> OCResult<UpdateMessageSuccess> {
        let chat = self.chat;
        let anonymized_id = self.anonymized_id.clone();

        match self.update_message(
            args.thread_root_message_index,
            args.message_id.into(),
            min_visible_event_index,
            args.now,
            true,
            ChatEventType::MessageTipped,
            |message, _| Self::tip_message_inner(message, &args, chat, anonymized_id, event_pusher),
        ) {
            Ok(mut result) => {
                add_to_metrics(
                    &mut self.metrics,
                    &mut self.per_user_metrics,
                    self.main.stable_memory_prefix(),
                    self.chat,
                    self.skip_their_metrics,
                    args.user_id,
                    |m| m.incr(MetricKey::Tips, 1),
                    args.now,
                );
                // Bots are told what was tipped, as the message only has each tipper's totals
                if let Some(BotNotification {
                    event: types::BotEvent::Chat(event),
                    ..
                }) = result.bot_notification.as_mut()
                {
                    event.tip = Some(Box::new(BotMessageTip {
                        tipped_by: args.user_id,
                        ledger: args.ledger,
                        token_symbol: args.token_symbol,
                        amount: args.amount,
                        held_for: result.value,
                    }));
                }
                Ok(result.drop_value())
            }
            Err(UpdateEventError::NoChange(result)) => Err(result),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    // Returns the account the message was relayed from if the tip is held for it, as no one had
    // linked it
    fn tip_message_inner<P: EventPusher>(
        message: &mut MessageInternal,
        args: &TipMessageArgs,
        chat: Chat,
        anonymized_id: String,
        mut event_pusher: Option<P>,
    ) -> Result<Option<BridgedUserId>, UpdateEventError<OCError>> {
        if message.sender == args.user_id || args.recipient == Some(args.user_id) {
            return Err(UpdateEventError::NoChange(OCErrorCode::CannotTipSelf.into()));
        }
        // A relayed message's tips go to whoever linked the account it was relayed from, as the
        // caller found, or are held for the account if no one has
        if message.bridged_from().is_none() && args.recipient != Some(message.sender) {
            error!(
                user = %args.user_id,
                recipient = ?args.recipient,
                sender = %message.sender,
                message_index = ?message.message_index,
                message_id = ?message.message_id,
                "Tip failed due to recipient mismatch"
            );
            return Err(UpdateEventError::NoChange(OCErrorCode::RecipientMismatch.into()));
        }

        message.tips.push(args.ledger, args.user_id, args.amount);

        if let Some(event_pusher) = event_pusher.as_mut() {
            let message_type = message.content.content_type().to_string();

            event_pusher.push(
                EventBuilder::new("message_tipped", args.now)
                    .with_user(args.user_id.to_string(), true)
                    .with_source(chat.canister_id().to_string(), true)
                    .with_json_payload(&MessageTippedEventPayload {
                        message_type,
                        chat_type: ChatType::from(&chat).to_string(),
                        chat_id: anonymized_id.clone(),
                        thread: args.thread_root_message_index.is_some(),
                        token: args.token_symbol.clone(),
                        amount: args.amount,
                    })
                    .build(),
            );
        }

        Ok(if args.recipient.is_none() { message.bridged_from() } else { None })
    }

    #[expect(clippy::too_many_arguments)]
    pub fn reserve_prize(
        &mut self,
        user_id: UserId,
        min_visible_event_index: EventIndex,
        message_id: MessageId,
        now: TimestampMillis,
        is_unique_person: bool,
        diamond_status: DiamondMembershipStatus,
        total_chit_earned: u32,
        streak: u16,
        streak_ends: TimestampMillis,
        account_created: Option<TimestampMillis>,
    ) -> OCResult<ReservePrizeSuccess> {
        match self.update_message(
            None,
            message_id.into(),
            min_visible_event_index,
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| {
                Self::reserve_prize_inner(
                    message,
                    user_id,
                    now,
                    is_unique_person,
                    diamond_status,
                    total_chit_earned,
                    streak,
                    streak_ends,
                    account_created,
                )
            },
        ) {
            Ok(result) => Ok(result.value),
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::PrizeNotFound.into()),
        }
    }

    #[expect(clippy::too_many_arguments)]
    fn reserve_prize_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        now: TimestampMillis,
        _is_unique_person: bool,
        diamond_status: DiamondMembershipStatus,
        total_chit_earned: u32,
        streak: u16,
        streak_ends: TimestampMillis,
        account_created: Option<TimestampMillis>,
    ) -> Result<ReservePrizeSuccess, UpdateEventError<OCErrorCode>> {
        let MessageContentInternal::Prize(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if content.streak_only > 0 && (streak < content.streak_only || streak_ends < now) {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        if content.diamond_only && diamond_status == DiamondMembershipStatus::Inactive {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        if content.lifetime_diamond_only && diamond_status != DiamondMembershipStatus::Lifetime {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        // Unique person verification (DecideAI) is suspended - every user is eligible.

        if content.min_chit_earned > total_chit_earned {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        // A claimer whose registration date didn't reach the chat can't show their account is old
        // enough, so is refused
        if content.min_account_age > 0
            && account_created.is_none_or(|created| now.saturating_sub(created) < content.min_account_age)
        {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        // Refused exactly as any other ineligible claimer is, so the claimer can't tell why
        if content.excluded_users.contains(&user_id) {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeUserNotElligible));
        }

        if content.end_date < now {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeEnded));
        }

        if content.prizes_remaining.is_empty() {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeFullyClaimed));
        }

        if content.winners.contains(&user_id) || content.reservations.contains(&user_id) {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeAlreadyClaimed));
        }

        if content.ledger_error {
            return Err(UpdateEventError::NoChange(OCErrorCode::PrizeLedgerError));
        }

        // Pop the last prize and reserve it
        let amount = content.prizes_remaining.pop().expect("some prizes_remaining");
        let ledger_canister_id = content.transaction.ledger_canister_id();
        let fee = content.transaction.fee();

        content.reservations.insert(user_id);

        Ok(ReservePrizeSuccess {
            token_symbol: content.transaction.token_symbol().to_string(),
            ledger_canister_id,
            amount,
            fee,
            message_index: message.message_index,
        })
    }

    pub fn claim_prize<P: EventPusher>(
        &mut self,
        message_id: MessageId,
        winner: UserId,
        transaction: CompletedCryptoTransaction,
        new_message_id: MessageId,
        event_pusher: P,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess<MessageIndex>> {
        let amount = transaction.units();

        match self.update_message(
            None,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessagePrizeClaim,
            |message, _| Self::claim_prize_inner(message, winner, amount),
        ) {
            Ok(result) => {
                let message_index = result.value;
                // Push a PrizeWinnerContent message to the group from the OpenChatBot
                self.push_message(
                    PushMessageArgs {
                        sender: OPENCHAT_BOT_USER_ID,
                        thread_root_message_index: Some(message_index),
                        message_id: new_message_id,
                        content: MessageContentInternal::PrizeWinner(PrizeWinnerContentInternal {
                            winner,
                            ledger: transaction.ledger_canister_id(),
                            token_symbol: transaction.token_symbol().to_string(),
                            amount,
                            fee: transaction.fee(),
                            block_index: transaction.index(),
                            prize_message: message_index,
                        }),
                        sender_context: None,
                        mentioned: Vec::new(),
                        replies_to: None,
                        forwarded: false,
                        sender_is_bot: true,
                        block_level_markdown: false,
                        og_previews: Vec::new(),
                        now,
                    },
                    Some(event_pusher),
                );
                Ok(result)
            }
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn claim_prize_inner(
        message: &mut MessageInternal,
        winner: UserId,
        amount: u128,
    ) -> Result<MessageIndex, UpdateEventError> {
        let MessageContentInternal::Prize(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        // Remove the reservation
        if content.reservations.remove(&winner) {
            // Add the user to winners list
            content.winners.insert(winner);
            content.prizes_paid += amount;
            Ok(message.message_index)
        } else {
            Err(UpdateEventError::NotFound)
        }
    }

    pub fn unreserve_prize(
        &mut self,
        message_id: MessageId,
        user_id: UserId,
        amount: u128,
        ledger_error: bool,
        now: TimestampMillis,
    ) -> OCResult {
        match self.update_message(
            None,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::unreserve_prize_inner(message, user_id, amount, ledger_error),
        ) {
            Ok(_) => Ok(()),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn unreserve_prize_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        amount: u128,
        ledger_error: bool,
    ) -> Result<(), UpdateEventError> {
        let MessageContentInternal::Prize(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if ledger_error {
            content.ledger_error = true;
        }

        // Remove the reservation
        if content.reservations.remove(&user_id) {
            // Put the prize back
            content.prizes_remaining.push(amount);
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    pub fn pending_prize_messages(&self, date_cutoff: TimestampMillis) -> Vec<(MessageId, PrizeContentInternal)> {
        self.main
            .iter(None, false, EventIndex::default(), None)
            .filter_map(|e| e.into_event())
            .take_while(|e| e.timestamp > date_cutoff)
            .filter_map(|e| e.event.into_message())
            .filter_map(|m| {
                if let MessageContentInternal::Prize(p) = &m.content {
                    Some((m.message_id, p.clone()))
                } else {
                    None
                }
            })
            .collect()
    }

    pub fn reduce_final_prize_by_transfer_fee(&mut self, message_id: MessageId, now: TimestampMillis) -> bool {
        self.update_message(
            None,
            message_id.into(),
            EventIndex::default(),
            now,
            false,
            ChatEventType::MessageOther,
            |message, _| Self::reduce_final_prize_by_transfer_fee_inner(message),
        )
        .is_ok()
    }

    fn reduce_final_prize_by_transfer_fee_inner(message: &mut MessageInternal) -> Result<(), UpdateEventError> {
        let MessageContentInternal::Prize(p) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if !p.prizes_remaining.is_empty() {
            let last = p.prizes_remaining.remove(0);
            p.prizes_remaining.insert(0, last.saturating_sub(p.transaction.fee()));
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    pub fn get_p2p_swap(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        min_visible_event_index: EventIndex,
    ) -> Option<P2PSwapContent> {
        self.message_internal(min_visible_event_index, thread_root_message_index, message_id.into())
            .and_then(|(m, _)| if let MessageContentInternal::P2PSwap(p) = m.content { Some(p.into()) } else { None })
    }

    // The user who reserved the swap, found by the owner of their wallet (see `reserve_p2p_swap`),
    // by which the escrow canister names them
    pub fn p2p_swap_reserved_by(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        principal: Principal,
    ) -> Option<UserId> {
        let (message, _) = self.message_internal(EventIndex::default(), thread_root_message_index, message_id.into())?;
        let MessageContentInternal::P2PSwap(content) = &message.content else {
            return None;
        };
        content.reserved_by(principal)
    }

    // Reserves the swap for the user, recording the owner of their wallet, which the escrow canister
    // names them by
    pub fn reserve_p2p_swap(
        &mut self,
        user_id: UserId,
        principal: Principal,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
    ) -> OCResult<ReserveP2PSwapSuccess> {
        match self.update_message(
            thread_root_message_index,
            message_id.into(),
            min_visible_event_index,
            now,
            true,
            ChatEventType::MessageOther,
            |message, event| Self::reserve_p2p_swap_inner(message, event.timestamp, user_id, principal, now),
        ) {
            Ok(result) => Ok(result.value),
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::SwapNotFound.into()),
        }
    }

    fn reserve_p2p_swap_inner(
        message: &mut MessageInternal,
        message_timestamp: TimestampMillis,
        user_id: UserId,
        principal: Principal,
        now: TimestampMillis,
    ) -> Result<ReserveP2PSwapSuccess, UpdateEventError<OCErrorCode>> {
        let MessageContentInternal::P2PSwap(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if content.reserve(user_id, principal, now) {
            Ok(ReserveP2PSwapSuccess {
                content: content.clone().into(),
                created: message_timestamp,
                created_by: message.sender,
            })
        } else {
            Err(UpdateEventError::NoChange(content.status.error_code()))
        }
    }

    pub fn accept_p2p_swap(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        token1_txn_in: u64,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess<P2PSwapAccepted>> {
        match self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::accept_p2p_swap_inner(message, user_id, token1_txn_in),
        ) {
            Ok(result) => Ok(result),
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::SwapNotFound.into()),
        }
    }

    fn accept_p2p_swap_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        token1_txn_in: u64,
    ) -> Result<P2PSwapAccepted, UpdateEventError<OCErrorCode>> {
        let MessageContentInternal::P2PSwap(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if content.accept(user_id, token1_txn_in) {
            Ok(P2PSwapAccepted {
                accepted_by: user_id,
                token1_txn_in,
            })
        } else {
            Err(UpdateEventError::NoChange(content.status.error_code()))
        }
    }

    #[expect(clippy::too_many_arguments)]
    pub fn complete_p2p_swap<P: EventPusher>(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        token0_txn_out: u64,
        token1_txn_out: u64,
        now: TimestampMillis,
        event_pusher: P,
    ) -> OCResult<UpdateMessageSuccess<P2PSwapCompleted>> {
        let chat = self.chat;
        let anonymized_id = self.anonymized_id.clone();

        match self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageP2pSwapCompleted,
            |message, _| {
                Self::complete_p2p_swap_inner(
                    message,
                    user_id,
                    token0_txn_out,
                    token1_txn_out,
                    now,
                    chat,
                    anonymized_id,
                    event_pusher,
                )
            },
        ) {
            Ok(result) => Ok(result),
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::SwapNotFound.into()),
        }
    }

    #[expect(clippy::too_many_arguments)]
    fn complete_p2p_swap_inner<P: EventPusher>(
        message: &mut MessageInternal,
        user_id: UserId,
        token0_txn_out: u64,
        token1_txn_out: u64,
        now: TimestampMillis,
        chat: Chat,
        anonymized_id: String,
        mut event_pusher: P,
    ) -> Result<P2PSwapCompleted, UpdateEventError<OCErrorCode>> {
        let MessageContentInternal::P2PSwap(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if let Some(status) = content.complete(user_id, token0_txn_out, token1_txn_out) {
            let payload = P2PSwapCompletedEventPayload {
                token0: content.token0.symbol.clone(),
                token0_amount: content.token0_amount,
                token1: content.token1.symbol.clone(),
                token1_amount: content.token1_amount,
                chat_type: ChatType::from(&chat).to_string(),
                chat_id: anonymized_id.clone(),
            };

            event_pusher.push(
                EventBuilder::new("p2p_swap_completed", now)
                    .with_user(user_id.to_string(), true)
                    .with_source(chat.canister_id().to_string(), true)
                    .with_json_payload(&payload)
                    .build(),
            );

            Ok(status)
        } else {
            Err(UpdateEventError::NoChange(content.status.error_code()))
        }
    }

    pub fn unreserve_p2p_swap(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) {
        let _ = self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::unreserve_p2p_swap_inner(message, user_id),
        );
    }

    fn unreserve_p2p_swap_inner(message: &mut MessageInternal, user_id: UserId) -> Result<(), UpdateEventError> {
        let MessageContentInternal::P2PSwap(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if content.unreserve(user_id) { Ok(()) } else { Err(UpdateEventError::NoChange(())) }
    }

    pub fn cancel_p2p_swap(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess<u32>> {
        match self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageP2pSwapCancelled,
            |message, _| Self::cancel_p2p_swap_inner(message, user_id),
        ) {
            Ok(result) => Ok(result),
            Err(UpdateEventError::NoChange(error)) => Err(error.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::SwapNotFound.into()),
        }
    }

    fn cancel_p2p_swap_inner(message: &mut MessageInternal, user_id: UserId) -> Result<u32, UpdateEventError<OCErrorCode>> {
        if message.sender == user_id
            && let MessageContentInternal::P2PSwap(content) = &mut message.content
        {
            return if content.cancel() {
                let swap_id = content.swap_id;
                Ok(swap_id)
            } else {
                Err(UpdateEventError::NoChange(content.status.error_code()))
            };
        }
        Err(UpdateEventError::NotFound)
    }

    pub fn mark_p2p_swap_expired(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> Result<UpdateMessageSuccess, UpdateEventError> {
        self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::mark_p2p_swap_expired_inner(message),
        )
    }

    fn mark_p2p_swap_expired_inner(message: &mut MessageInternal) -> Result<(), UpdateEventError> {
        let MessageContentInternal::P2PSwap(content) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if content.mark_expired() { Ok(()) } else { Err(UpdateEventError::NoChange(())) }
    }

    pub fn set_p2p_swap_status(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        status: P2PSwapStatus,
        now: TimestampMillis,
    ) -> Result<UpdateMessageSuccess, UpdateEventError> {
        self.update_message(
            thread_root_message_index,
            message_id.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::set_p2p_swap_status_inner(message, status),
        )
    }

    fn set_p2p_swap_status_inner(message: &mut MessageInternal, status: P2PSwapStatus) -> Result<(), UpdateEventError> {
        if let MessageContentInternal::P2PSwap(content) = &mut message.content {
            content.status = status;
            Ok(())
        } else {
            Err(UpdateEventError::NotFound)
        }
    }

    // Used when a group is imported into a community
    pub fn migrate_reply(&mut self, message_index: MessageIndex, old: ChatInternal, new: ChatInternal, now: TimestampMillis) {
        if self
            .update_message(
                None,
                message_index.into(),
                EventIndex::default(),
                now,
                true,
                ChatEventType::MessageOther,
                |message, _| {
                    if let Some(r) = message.replies_to.as_mut()
                        && let Some((chat, _)) = r.chat_if_other.as_mut()
                        && *chat == old
                    {
                        *chat = new;
                        return Ok(());
                    }
                    Err(UpdateEventError::NoChange(()))
                },
            )
            .is_err()
        {
            error!("Failed to migrate reply. This should never happen")
        }
    }

    pub fn follow_thread(
        &mut self,
        thread_root_message_index: MessageIndex,
        user_id: UserId,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
    ) -> OCResult {
        match self.update_thread_summary(
            thread_root_message_index,
            |t, _| t.followers.insert(user_id),
            min_visible_event_index,
            false,
            now,
        ) {
            Ok(_) => Ok(()),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::ThreadNotFound.into()),
        }
    }

    pub fn unfollow_thread(
        &mut self,
        thread_root_message_index: MessageIndex,
        user_id: UserId,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
    ) -> OCResult {
        match self.update_thread_summary(
            thread_root_message_index,
            |t, _| t.followers.remove(&user_id),
            min_visible_event_index,
            false,
            now,
        ) {
            Ok(_) => Ok(()),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::NoChange.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::ThreadNotFound.into()),
        }
    }

    fn update_thread_summary<F: FnOnce(&mut ThreadSummaryInternal, Option<UserId>) -> bool>(
        &mut self,
        thread_root_message_index: MessageIndex,
        update_fn: F,
        min_visible_event_index: EventIndex,
        create_if_not_exists: bool,
        now: TimestampMillis,
    ) -> Result<UpdateMessageSuccess, UpdateEventError> {
        self.update_message(
            None,
            thread_root_message_index.into(),
            min_visible_event_index,
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::update_thread_summary_inner(message, create_if_not_exists, update_fn),
        )
    }

    fn update_thread_summary_inner<F: FnOnce(&mut ThreadSummaryInternal, Option<UserId>) -> bool>(
        root_message: &mut MessageInternal,
        create_if_not_exists: bool,
        update_fn: F,
    ) -> Result<(), UpdateEventError> {
        // A thread on a deleted message is for no one, as a reply to one is
        let root_message_recipient = (!root_message.is_deleted()).then(|| root_message.reply_recipient());
        let summary = if create_if_not_exists {
            root_message.thread_summary.get_or_insert(ThreadSummaryInternal::default())
        } else if let Some(s) = root_message.thread_summary.as_mut() {
            s
        } else {
            return Err(UpdateEventError::NotFound);
        };

        if update_fn(summary, root_message_recipient) {
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    // Note: this method assumes that if there is some thread_root_message_index then the thread exists
    fn push_event(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        event: ChatEventInternal,
        now: TimestampMillis,
    ) -> PushEventResultInternal {
        if self.frozen {
            // We should never hit this because if the chat is frozen it should be handled earlier,
            // this is just here as a safety net.
            panic!("This chat is frozen");
        }

        let valid = if thread_root_message_index.is_some() {
            event.is_valid_for_thread()
        } else {
            match self.chat {
                Chat::Direct(_) => event.is_valid_for_direct_chat(),
                Chat::Group(_) | Chat::Channel(..) => event.is_valid_for_group(),
            }
        };

        let Some(event_type) = valid.then(|| event.event_type()).flatten() else {
            panic!("Event type is not valid: {event:?}");
        };

        let expires_at = self.expiry_date(&event, thread_root_message_index.is_some(), now);

        let events_list = if let Some(root_message_index) = thread_root_message_index {
            self.threads.get_mut(&root_message_index).unwrap()
        } else {
            if let ChatEventInternal::Message(m) = &event {
                self.search_index.add(
                    self.main.stable_memory_prefix(),
                    m.message_index,
                    m.sender,
                    &Document::from(&m.content),
                );
            }
            &mut self.main
        };

        let event_index = events_list.push_event(event.clone(), expires_at, now);

        if let Some(timestamp) = expires_at {
            self.expiring_events
                .insert(self.main.stable_memory_prefix(), event_index, timestamp);
        }

        let bots_to_notify = self.bots_to_notify(&event_type);
        let bot_notification = if bots_to_notify.is_empty() {
            None
        } else {
            let event = event.chat_event(None);
            Some(BotNotification {
                event: types::BotEvent::Chat(BotChatEvent {
                    event,
                    chat: self.chat,
                    thread: thread_root_message_index,
                    event_index,
                    latest_event_index: event_index,
                    tip: None,
                }),
                recipients: bots_to_notify,
                timestamp: now,
            })
        };

        PushEventResultInternal {
            index: event_index,
            timestamp: now,
            expires_at,
            bot_notification,
        }
    }

    pub fn get_events_time_to_live(&self) -> &Timestamped<Option<Milliseconds>> {
        &self.events_ttl
    }

    pub fn set_events_time_to_live(
        &mut self,
        user_id: UserId,
        events_ttl: Option<Milliseconds>,
        now: TimestampMillis,
    ) -> Option<PushEventResultInternal> {
        if events_ttl != self.events_ttl.value {
            self.events_ttl = Timestamped::new(events_ttl, now);
            Some(self.push_main_event(
                ChatEventInternal::EventsTimeToLiveUpdated(Box::new(EventsTimeToLiveUpdated {
                    updated_by: user_id,
                    new_ttl: events_ttl,
                })),
                now,
            ))
        } else {
            None
        }
    }

    pub fn search_messages(
        &self,
        min_visible_message_index: MessageIndex,
        search_term: &str,
        users: &HashSet<UserId>,
        max_results: u8,
    ) -> Vec<MessageMatch> {
        self.search_index
            .search(
                self.main.stable_memory_prefix(),
                min_visible_message_index,
                search_term,
                users,
                max_results as usize,
            )
            .into_iter()
            .map(|message_index| MessageMatch { message_index, score: 1 })
            .collect()
    }

    pub fn push_main_event(&mut self, event: ChatEventInternal, now: TimestampMillis) -> PushEventResultInternal {
        self.push_event(None, event, now)
    }

    pub fn push_thread_event(
        &mut self,
        thread_root_message_index: MessageIndex,
        event: ChatEventInternal,
        now: TimestampMillis,
    ) -> EventIndex {
        let events = self
            .threads
            .entry(thread_root_message_index)
            .or_insert_with(|| ChatEventsList::new(self.main.stable_memory_prefix().for_thread(thread_root_message_index)));
        events.push_event(event, None, now)
    }

    pub fn mark_message_reminder_created_message_hidden(&mut self, message_index: MessageIndex, now: TimestampMillis) -> bool {
        self.update_message(
            None,
            message_index.into(),
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageOther,
            |message, _| Self::mark_message_reminder_created_message_hidden_inner(message),
        )
        .is_ok()
    }

    fn mark_message_reminder_created_message_hidden_inner(message: &mut MessageInternal) -> Result<(), UpdateEventError> {
        if let MessageContentInternal::MessageReminderCreated(r) = &mut message.content {
            r.hidden = true;
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    pub fn hydrate_mention(&self, min_visible_event_index: EventIndex, mention: &Mention) -> Option<HydratedMention> {
        let events_reader = self.events_reader(min_visible_event_index, mention.thread_root_message_index, None)?;
        events_reader.hydrate_mention(mention)
    }

    pub fn metrics(&self) -> &ChatMetricsInternal {
        &self.metrics
    }

    pub fn user_metrics(&self, user_id: &UserId, if_updated_since: Option<TimestampMillis>) -> Option<ChatMetricsInternal> {
        self.per_user_metrics
            .get(self.main.stable_memory_prefix(), user_id)
            .filter(|m| if let Some(since) = if_updated_since { m.last_active > since } else { true })
    }

    pub fn event_count_since<F: Fn(&ChatEventInternal) -> bool>(&self, since: TimestampMillis, filter: F) -> usize {
        self.main.event_count_since(since, &filter)
            + self
                .threads
                .values()
                .map(|e| e.event_count_since(since, &filter))
                .sum::<usize>()
    }

    pub fn is_accessible(
        &self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
    ) -> bool {
        self.events_list(min_visible_event_index, thread_root_message_index)
            .is_some_and(|l| {
                l.is_accessible(
                    event_key,
                    Self::min_visible_event_index_in_list(min_visible_event_index, thread_root_message_index),
                )
            })
    }

    pub fn message_ids(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
    ) -> Option<(EventIndex, MessageIndex, MessageId)> {
        self.message_internal(EventIndex::default(), thread_root_message_index, event_key)
            .map(|(m, e)| (e, m.message_index, m.message_id))
    }

    pub fn message_already_finalised(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        is_v2_bot: bool,
    ) -> bool {
        if let Some((message, _)) = self.message_internal(EventIndex::default(), thread_root_message_index, message_id.into()) {
            !is_v2_bot || message.bot_context().is_none_or(|b| b.finalised)
        } else {
            false
        }
    }

    pub fn is_frozen(&self) -> bool {
        self.frozen
    }

    pub fn freeze(&mut self, user_id: UserId, reason: Option<String>, now: TimestampMillis) -> PushEventResultInternal {
        let push_event_result = self.push_event(
            None,
            ChatEventInternal::ChatFrozen(Box::new(GroupFrozen {
                frozen_by: user_id,
                reason,
            })),
            now,
        );
        self.frozen = true;
        push_event_result
    }

    pub fn unfreeze(&mut self, user_id: UserId, now: TimestampMillis) -> PushEventResultInternal {
        self.frozen = false;
        self.push_event(
            None,
            ChatEventInternal::ChatUnfrozen(Box::new(GroupUnfrozen { unfrozen_by: user_id })),
            now,
        )
    }

    pub fn mark_members_added_to_public_channel(&mut self, count: u32, now: TimestampMillis) -> Option<BotNotification> {
        if count == 0 {
            return None;
        }

        if let Some(last_event_index) = self.latest_event_index()
            && self
                .update_event(None, last_event_index.into(), EventIndex::default(), Some(now), |event| {
                    // If the last event is of type `MembersAddedToPublicChannel` then add these members to
                    // that event's count and mark the event as updated, else push a new event
                    if let ChatEventInternal::MembersAddedToPublicChannel(m) = &mut event.event {
                        m.count = m.count.saturating_add(count);
                        event.timestamp = now;
                        Ok(())
                    } else {
                        Err(UpdateEventError::NoChange(()))
                    }
                })
                .is_ok()
        {
            return None;
        };

        self.push_main_event(
            ChatEventInternal::MembersAddedToPublicChannel(Box::new(MembersAddedToPublicChannelInternal { count })),
            now,
        )
        .bot_notification
    }

    pub fn next_event_expiry(&self) -> Option<TimestampMillis> {
        self.expiring_events.next_event_expiry()
    }

    pub fn remove_expired_events(&mut self, now: TimestampMillis) -> RemoveEventsResult {
        let mut results = RemoveEventsResult::default();

        while let Some(event_index) = self
            .expiring_events
            .take_next_expired_event(self.main.stable_memory_prefix(), now)
        {
            if let Some(result) = self.remove_event(event_index, now) {
                results.merge_result(event_index, result);
            }
        }

        results
    }

    pub fn any_events_to_delete(&self, before: TimestampMillis) -> bool {
        self.main.iter(None, true, EventIndex::default(), None).any(|e| match e {
            EventOrExpiredRangeInternal::Event(event) => self.can_delete_event(&event.event) && event.timestamp < before,
            _ => false,
        })
    }

    pub fn remove_old_events_batch(
        &mut self,
        before: TimestampMillis,
        now: TimestampMillis,
        batch_size: u16,
    ) -> RemoveEventsResult {
        let mut batch_result = RemoveEventsResult::default();

        let batch_to_remove: Vec<_> = self
            .main
            .iter(None, true, EventIndex::default(), None)
            .filter_map(|e| match e {
                EventOrExpiredRangeInternal::Event(event) => Some(event),
                _ => None,
            })
            .filter(|e| self.can_delete_event(&e.event))
            .take(batch_size as usize)
            .take_while(|event| event.timestamp < before)
            .collect();

        for event in batch_to_remove {
            if let Some(result) = self.remove_event(event.index, now) {
                batch_result.merge_result(event.index, result);
            }
        }

        batch_result
    }

    pub fn remove_event(&mut self, event_index: EventIndex, now: TimestampMillis) -> Option<RemoveEventResult> {
        let event = self.main.remove(event_index)?;

        let mut result = RemoveEventResult::default();

        if let ChatEventInternal::Message(m) = event.event {
            if m.deleted_by.is_none() {
                self.search_index.remove(
                    self.main.stable_memory_prefix(),
                    m.message_index,
                    m.sender,
                    &Document::from(&m.content),
                );
            }
            result.files = m.content.blob_references().into_iter().map(|f| (f, m.sender)).collect();
            if let Some(thread) = m.thread_summary {
                // The thread's events are garbage collected without being read, so the files sent
                // in its replies are collected here
                if let Some(thread_events) = self.threads.remove(&m.message_index) {
                    result.files.extend(
                        thread_events
                            .iter(None, true, EventIndex::default(), None)
                            .filter_map(|e| e.into_event()?.event.into_message())
                            .flat_map(|r| r.content.blob_references().into_iter().map(move |f| (f, r.sender))),
                    );
                }
                result.thread = Some(ExpiredThread {
                    root_message_index: m.message_index,
                    followers: thread.followers,
                });
            }
            if let MessageContentInternal::Prize(mut p) = m.content {
                result.final_prize_payments = p.final_payments(m.sender, now * 1_000_000);
            }
        }

        Some(result)
    }

    pub fn main_events_reader(&self) -> ChatEventsListReader<'_> {
        ChatEventsListReader::new(self.main.stable_memory_prefix(), &self.main, &self.last_updated_timestamps)
    }

    pub fn visible_main_events_reader(&self, min_visible_event_index: EventIndex) -> ChatEventsListReader<'_> {
        ChatEventsListReader::with_min_visible_event_index(
            self.main.stable_memory_prefix(),
            &self.main,
            &self.last_updated_timestamps,
            min_visible_event_index,
            None,
        )
    }

    pub fn events_reader(
        &self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
        bot_permitted_event_types: Option<HashSet<ChatEventCategory>>,
    ) -> Option<ChatEventsListReader<'_>> {
        let events_list = self.events_list(min_visible_event_index, thread_root_message_index)?;

        if thread_root_message_index.is_some() {
            Some(ChatEventsListReader::new(
                self.main.stable_memory_prefix(),
                events_list,
                &self.last_updated_timestamps,
            ))
        } else {
            Some(ChatEventsListReader::with_min_visible_event_index(
                self.main.stable_memory_prefix(),
                events_list,
                &self.last_updated_timestamps,
                min_visible_event_index,
                bot_permitted_event_types,
            ))
        }
    }

    pub fn latest_event_index(&self) -> Option<EventIndex> {
        self.main.latest_event_index()
    }

    pub fn latest_event_timestamp(&self) -> Option<TimestampMillis> {
        self.main.latest_event_timestamp()
    }

    pub fn convert_to_message_ranges(&self, event_ranges: &[(EventIndex, EventIndex)]) -> Vec<(MessageIndex, MessageIndex)> {
        self.main.convert_to_message_ranges(event_ranges)
    }

    pub fn main_events_list(&self) -> &ChatEventsList {
        &self.main
    }

    pub fn end_video_call<P: EventPusher>(
        &mut self,
        event_key: EventKey,
        now: TimestampMillis,
        event_pusher: Option<P>,
    ) -> OCResult<UpdateMessageSuccess> {
        let chat = self.chat;
        let anonymized_id = self.anonymized_id.clone();

        match self.update_message(
            None,
            event_key,
            EventIndex::default(),
            now,
            true,
            ChatEventType::MessageVideoCall,
            |message, event| Self::end_video_call_inner(message, event.timestamp, now, chat, anonymized_id, event_pusher),
        ) {
            Ok(result) => {
                self.video_call_in_progress = Timestamped::new(None, now);
                Ok(result)
            }
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::VideoCallAlreadyEnded.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn end_video_call_inner<P: EventPusher>(
        message: &mut MessageInternal,
        message_timestamp: TimestampMillis,
        now: TimestampMillis,
        chat: Chat,
        anonymized_id: String,
        mut event_pusher: Option<P>,
    ) -> Result<(), UpdateEventError> {
        let MessageContentInternal::VideoCall(video_call) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if video_call.ended.is_none() {
            let mut participants = 0;
            let mut hidden = 0;
            for p in video_call.participants.values() {
                if matches!(p.presence, VideoCallPresence::Hidden) {
                    hidden += 1;
                } else {
                    participants += 1;
                }
            }
            if let Some(event_pusher) = event_pusher.as_mut() {
                event_pusher.push(
                    EventBuilder::new("video_call_ended", now)
                        .with_source(chat.canister_id().to_string(), true)
                        .with_json_payload(&VideoCallEndedEventPayload {
                            chat_type: ChatType::from(&chat).to_string(),
                            chat_id: anonymized_id,
                            participants,
                            hidden,
                            duration_secs: (now.saturating_sub(message_timestamp) / 1000) as u32,
                        })
                        .build(),
                );
            }
            video_call.ended = Some(now);
            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    pub fn set_video_call_presence(
        &mut self,
        user_id: UserId,
        message_id: MessageId,
        presence: VideoCallPresence,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess> {
        match self.update_message(
            None,
            message_id.into(),
            min_visible_event_index,
            now,
            true,
            ChatEventType::MessageVideoCall,
            |message, _| Self::set_video_presence_inner(message, user_id, presence, now),
        ) {
            Ok(result) => Ok(result),
            Err(UpdateEventError::NoChange(_)) => Err(OCErrorCode::VideoCallAlreadyEnded.into()),
            Err(UpdateEventError::NotFound) => Err(OCErrorCode::MessageNotFound.into()),
        }
    }

    fn set_video_presence_inner(
        message: &mut MessageInternal,
        user_id: UserId,
        presence: VideoCallPresence,
        now: TimestampMillis,
    ) -> Result<(), UpdateEventError> {
        let MessageContentInternal::VideoCall(video_call) = &mut message.content else {
            return Err(UpdateEventError::NotFound);
        };

        if video_call.ended.is_none() {
            video_call
                .participants
                .entry(user_id)
                .and_modify(|e| {
                    e.last_updated = Some(now);
                    e.presence = presence.clone();
                })
                .or_insert(CallParticipantInternal {
                    joined: now,
                    last_updated: None,
                    presence,
                });

            Ok(())
        } else {
            Err(UpdateEventError::NoChange(()))
        }
    }

    // The users in the named call. Empty if there is no such call.
    pub fn video_call_participants_of(&self, message_id: MessageId) -> Vec<UserId> {
        self.main_events_reader()
            .message_internal(message_id.into())
            .and_then(|m| {
                if let MessageContentInternal::VideoCall(vc) = &m.content {
                    Some(vc.participants.keys().copied().collect())
                } else {
                    None
                }
            })
            .unwrap_or_default()
    }

    pub fn video_call_in_progress(&self, caller: Option<UserId>) -> Option<VideoCall> {
        let message_index = self.video_call_in_progress.as_ref()?.message_index;
        let event = self.main_events_reader().message_event_internal(message_index.into())?;
        let message = event.event;

        let MessageContentInternal::VideoCall(vc) = message.content else {
            return None;
        };

        Some(VideoCall {
            started: event.timestamp,
            started_by: message.sender,
            event_index: event.index,
            message_index,
            message_id: message.message_id,
            call_type: vc.call_type.call_type(),
            audio_only: vc.call_type.audio_only(),
            joined_by_current_user: caller.is_some_and(|u| vc.participants.contains_key(&u)),
        })
    }

    pub fn video_call_in_progress_updates(&self, caller: Option<UserId>, since: TimestampMillis) -> OptionUpdate<VideoCall> {
        if let Some(message_index) = self.video_call_in_progress.as_ref().map(|vc| vc.message_index) {
            let Some(event) = self.main_events_reader().message_event_internal(message_index.into()) else {
                return OptionUpdate::SetToNone;
            };
            let message = event.event;

            let MessageContentInternal::VideoCall(vc) = message.content else {
                return OptionUpdate::SetToNone;
            };

            let current_user_joined_at = caller.and_then(|u| vc.participants.get(&u).map(|p| p.joined));

            if event.timestamp > since || current_user_joined_at > Some(since) {
                OptionUpdate::SetToSome(VideoCall {
                    started: event.timestamp,
                    started_by: message.sender,
                    event_index: event.index,
                    message_index,
                    message_id: message.message_id,
                    call_type: vc.call_type.call_type(),
                    audio_only: vc.call_type.audio_only(),
                    joined_by_current_user: current_user_joined_at.is_some(),
                })
            } else {
                OptionUpdate::NoChange
            }
        } else if self.video_call_in_progress.timestamp > since {
            OptionUpdate::SetToNone
        } else {
            OptionUpdate::NoChange
        }
    }

    pub fn video_call_participants(
        &self,
        message_id: MessageId,
        updated_since: TimestampMillis,
        min_visible_event_index: EventIndex,
    ) -> Option<VideoCallParticipants> {
        let (message, _) = self.message_internal(min_visible_event_index, None, message_id.into())?;

        if let MessageContentInternal::VideoCall(vc) = &message.content {
            let mut participants = Vec::new();
            let mut hidden = Vec::new();
            let mut last_updated = 0;
            for (u, p) in vc.participants.iter() {
                let participant_last_updated = p.last_updated.unwrap_or(p.joined);
                if participant_last_updated < updated_since {
                    continue;
                }

                let participant = CallParticipant {
                    user_id: *u,
                    joined: p.joined,
                };
                if matches!(p.presence, VideoCallPresence::Hidden) {
                    hidden.push(participant);
                } else {
                    participants.push(participant);
                }
                if participant_last_updated > last_updated {
                    last_updated = participant_last_updated;
                }
            }
            Some(VideoCallParticipants {
                participants,
                hidden,
                last_updated,
            })
        } else {
            None
        }
    }

    pub fn subscribe_bot_to_events(
        &mut self,
        bot_id: UserId,
        event_types: HashSet<ChatEventType>,
        permitted_categories: &HashSet<ChatEventCategory>,
    ) {
        // Remove any existing subscriptions
        self.unsubscribe_bot_from_events(bot_id);

        // Add any permitted new subscriptions
        let permitted_event_types: HashSet<ChatEventType> = event_types
            .into_iter()
            .filter(|t| permitted_categories.contains(&ChatEventCategory::from(*t)))
            .collect();

        for event_type in permitted_event_types {
            self.bot_subscriptions.entry(event_type).or_default().insert(bot_id);
        }
    }

    pub fn clear_bot_subscriptions(&mut self) {
        self.bot_subscriptions.clear();
    }

    pub fn unsubscribe_bot_from_events(&mut self, bot_id: UserId) {
        for subscriptions in self.bot_subscriptions.values_mut() {
            subscriptions.remove(&bot_id);
        }
        self.bot_subscriptions.retain(|_, subscriptions| !subscriptions.is_empty());
    }

    fn events_list(
        &self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
    ) -> Option<&ChatEventsList> {
        if let Some(root_message_index) = thread_root_message_index {
            if self.main.is_accessible(root_message_index.into(), min_visible_event_index) {
                self.threads.get(&root_message_index)
            } else {
                None
            }
        } else {
            Some(&self.main)
        }
    }

    fn events_list_mut(
        &mut self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
    ) -> Option<&mut ChatEventsList> {
        if let Some(root_message_index) = thread_root_message_index {
            if self.main.is_accessible(root_message_index.into(), min_visible_event_index) {
                self.threads.get_mut(&root_message_index)
            } else {
                None
            }
        } else {
            Some(&mut self.main)
        }
    }

    pub fn event_wrapper_internal(
        &self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
    ) -> Option<EventWrapperInternal<ChatEventInternal>> {
        self.events_list(min_visible_event_index, thread_root_message_index)
            .and_then(|l| {
                l.get_event(
                    event_key,
                    Self::min_visible_event_index_in_list(min_visible_event_index, thread_root_message_index),
                    None,
                )
            })
    }

    // The min visible index applies to the main list, which `events_list` checks a thread's root
    // against: a thread's own events are numbered from zero and are all visible
    fn min_visible_event_index_in_list(
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
    ) -> EventIndex {
        if thread_root_message_index.is_some() { EventIndex::default() } else { min_visible_event_index }
    }

    pub fn message_internal(
        &self,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
    ) -> Option<(MessageInternal, EventIndex)> {
        self.event_wrapper_internal(min_visible_event_index, thread_root_message_index, event_key)
            .and_then(|e| e.event.into_message().map(|m| (m, e.index)))
    }

    // A bot's edit only changes a message's content within its type, eg. a bridge bot relaying an
    // edit made on the other platform. So an edit must be valid content of the same type, and not a
    // poll, whose votes an edit would lose. Nor can a deleted message be edited, since its content
    // isn't moderated again.
    pub fn check_bot_edit(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        content: &MessageContentInitial,
        now: TimestampMillis,
    ) -> OCResult {
        let Some((message, _)) = self.message_internal(EventIndex::default(), thread_root_message_index, message_id.into())
        else {
            return Err(OCErrorCode::MessageNotFound.into());
        };
        if message.deleted_by.is_some() {
            return Err(OCErrorCode::MessageNotFound.with_message("The message has been deleted"));
        }

        let content = match MessageContentInternal::validate_new_message(content.clone(), false, UserType::BotV2, false, now) {
            ValidateNewMessageContentResult::Success(content) => content,
            ValidateNewMessageContentResult::Error(error) => return Err(error.into()),
            _ => return Err(OCErrorCode::InvalidRequest.with_message("Message type not supported")),
        };
        if std::mem::discriminant(&content) != std::mem::discriminant(&message.content)
            || matches!(content, MessageContentInternal::Poll(_))
        {
            return Err(OCErrorCode::InvalidRequest.with_message("An edit can't change the message's type, nor edit a poll"));
        }
        Ok(())
    }

    // A bot without the DeleteMessages permission can only delete its own messages, so every message
    // must be its own before any is deleted. A missing one, eg. expired, is skipped, as the deletion
    // skips it.
    pub fn check_deletable_as_own_by(
        &self,
        thread_root_message_index: Option<MessageIndex>,
        message_ids: &[MessageId],
        user_id: UserId,
    ) -> OCResult {
        for message_id in message_ids {
            if let Some((message, _)) =
                self.message_internal(EventIndex::default(), thread_root_message_index, (*message_id).into())
                && !message.deletable_as_own_by(user_id)
            {
                return Err(OCErrorCode::InitiatorNotAuthorized.with_message("Bots can only delete their own messages"));
            }
        }
        Ok(())
    }

    fn expiry_date(&self, event: &ChatEventInternal, is_thread_event: bool, now: TimestampMillis) -> Option<TimestampMillis> {
        if !is_thread_event && let Some(ttl) = self.events_ttl.value {
            if self.can_delete_event(event) { Some(now + ttl) } else { None }
        } else {
            None
        }
    }

    fn can_delete_event(&self, event: &ChatEventInternal) -> bool {
        !matches!(
            event,
            ChatEventInternal::DirectChatCreated(_)
                | ChatEventInternal::GroupChatCreated(_)
                | ChatEventInternal::GroupNameChanged(_)
                | ChatEventInternal::GroupDescriptionChanged(_)
                | ChatEventInternal::GroupRulesChanged(_)
                | ChatEventInternal::AvatarChanged(_)
                | ChatEventInternal::GroupVisibilityChanged(_)
                | ChatEventInternal::GroupGateUpdated(_)
                | ChatEventInternal::ChatFrozen(_)
                | ChatEventInternal::ChatUnfrozen(_)
                | ChatEventInternal::EventsTimeToLiveUpdated(_)
                | ChatEventInternal::HistoryDeleted(_)
        )
    }

    fn update_event<F: FnOnce(&mut EventWrapperInternal<ChatEventInternal>) -> Result<T, UpdateEventError<E>>, T, E>(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
        min_visible_event_index: EventIndex,
        now_if_should_mark_updated: Option<TimestampMillis>,
        update_event_fn: F,
    ) -> Result<UpdateEventSuccess<T>, UpdateEventError<E>> {
        let Some(event_list) = self.events_list_mut(min_visible_event_index, thread_root_message_index) else {
            return Err(UpdateEventError::NotFound);
        };

        // `min_visible_event_index` refers to the main events list. Thread events are indexed from
        // zero, and access to the thread has already been checked via its root message above.
        let min_visible_event_index =
            if thread_root_message_index.is_some() { EventIndex::default() } else { min_visible_event_index };

        let result = event_list.update_event(event_key, min_visible_event_index, update_event_fn);
        let latest_event_index = event_list.latest_event_index().unwrap_or_default();

        if let Some(now) = now_if_should_mark_updated
            && let Ok(success) = &result
        {
            self.last_updated_timestamps.mark_updated(
                self.main.stable_memory_prefix(),
                thread_root_message_index,
                success.event_index,
                now,
            );
        }

        result.map(|success| UpdateEventSuccess {
            event_index: success.event_index,
            latest_event_index,
            event: success.event.chat_event(None),
            value: success.value,
        })
    }

    #[expect(clippy::too_many_arguments)]
    fn update_message<F: FnOnce(&mut MessageInternal, EventMetaData) -> Result<T, UpdateEventError<E>>, T, E>(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
        should_mark_updated: bool,
        event_type: ChatEventType,
        update_message_fn: F,
    ) -> Result<UpdateMessageSuccess<T>, UpdateEventError<E>> {
        self.update_message_notifying(
            thread_root_message_index,
            event_key,
            min_visible_event_index,
            now,
            should_mark_updated,
            event_type,
            update_message_fn,
            |_| None,
        )
        .map(|(success, _)| success)
    }

    // As `update_message`, and the bot `also_notify` picks from the update, if any, is told too,
    // whether or not it's subscribed to the event, eg. the bot whose own message was deleted. Unless
    // it's subscribed, and so allowed to read messages, it's told in a notification of its own,
    // without what others added to the message, eg. reactions.
    #[expect(clippy::too_many_arguments)]
    fn update_message_notifying<
        F: FnOnce(&mut MessageInternal, EventMetaData) -> Result<T, UpdateEventError<E>>,
        N: FnOnce(&T) -> Option<UserId>,
        T,
        E,
    >(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        event_key: EventKey,
        min_visible_event_index: EventIndex,
        now: TimestampMillis,
        should_mark_updated: bool,
        event_type: ChatEventType,
        update_message_fn: F,
        also_notify: N,
    ) -> Result<(UpdateMessageSuccess<T>, Option<BotNotification>), UpdateEventError<E>> {
        self.update_event(
            thread_root_message_index,
            event_key,
            min_visible_event_index,
            should_mark_updated.then_some(now),
            |event| Self::update_message_inner(event, update_message_fn),
        )
        .map(|r| {
            let bots_to_notify = self.bots_to_notify(&event_type);
            let notification = |event, recipients| BotNotification {
                event: types::BotEvent::Chat(BotChatEvent {
                    event,
                    chat: self.chat,
                    thread: thread_root_message_index,
                    event_index: r.event_index,
                    latest_event_index: r.latest_event_index,
                    tip: None,
                }),
                recipients,
                timestamp: now,
            };
            let also_notified = also_notify(&r.value)
                .filter(|bot| !bots_to_notify.contains(bot))
                .map(|bot| notification(without_others_additions(r.event.clone()), vec![bot]));
            let bot_notification = (!bots_to_notify.is_empty()).then(|| notification(r.event, bots_to_notify));

            (
                UpdateMessageSuccess {
                    event_index: r.event_index,
                    latest_event_index: r.latest_event_index,
                    value: r.value,
                    bot_notification,
                },
                also_notified,
            )
        })
    }

    fn update_message_inner<F: FnOnce(&mut MessageInternal, EventMetaData) -> Result<T, UpdateEventError<E>>, T, E>(
        event: &mut EventWrapperInternal<ChatEventInternal>,
        update_message_fn: F,
    ) -> Result<T, UpdateEventError<E>> {
        if let ChatEventInternal::Message(m) = &mut event.event {
            update_message_fn(
                m.deref_mut(),
                EventMetaData {
                    index: event.index,
                    timestamp: event.timestamp,
                    expires_at: event.expires_at,
                },
            )
        } else {
            Err(UpdateEventError::NotFound)
        }
    }

    pub fn latest_event_update_removed(&self) -> TimestampMillis {
        self.last_updated_timestamps.latest_update_removed()
    }

    pub fn bots_to_notify(&self, event_type: &ChatEventType) -> Vec<UserId> {
        self.bot_subscriptions
            .get(event_type)
            .map(|s| s.iter().cloned().collect())
            .unwrap_or_default()
    }
}

// A message as its sender is told of it without being allowed to read messages: without what others
// added to it, ie. reactions, tips, its thread's participants and OpenChat's moderation flags
fn without_others_additions(mut event: ChatEvent) -> ChatEvent {
    if let ChatEvent::Message(message) = &mut event {
        message.reactions.clear();
        message.tips = Default::default();
        message.thread_summary = None;
        message.moderation_flags = 0;
    }
    event
}

#[allow(clippy::too_many_arguments)]
fn add_to_metrics<F: FnMut(&mut ChatMetricsInternal)>(
    metrics: &mut ChatMetricsInternal,
    per_user_metrics: &mut PerUserMetrics,
    events_prefix: &ChatEventKeyPrefix,
    chat: Chat,
    skip_their_metrics: bool,
    user_id: UserId,
    mut action: F,
    timestamp: TimestampMillis,
) {
    action(metrics);
    metrics.last_active = max(metrics.last_active, timestamp);

    per_user_metrics.update(events_prefix, chat, skip_their_metrics, user_id, action, timestamp);
}

pub struct PushMessageArgs {
    pub sender: UserId,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub content: MessageContentInternal,
    pub sender_context: Option<SenderContext>,
    pub mentioned: Vec<UserId>,
    pub replies_to: Option<ReplyContextInternal>,
    pub forwarded: bool,
    pub sender_is_bot: bool,
    pub block_level_markdown: bool,
    pub og_previews: Vec<OgPreview>,
    pub now: TimestampMillis,
}

pub struct EditMessageArgs {
    pub sender: UserId,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub text: Option<String>,
    pub block_level_markdown: Option<bool>,
    pub og_previews: Vec<OgPreview>,
    pub now: TimestampMillis,
}

pub struct UpdateMiniAppArgs {
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub update: MiniAppStatusUpdate,
    pub now: TimestampMillis,
}

pub struct UpdateUnfinalisedBotMessageArgs {
    pub bot: UserId,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub content: MessageContentInternal,
    pub block_level_markdown: bool,
    pub og_previews: Vec<OgPreview>,
    pub finalise: bool,
    pub now: TimestampMillis,
}

struct ContentUpdate {
    sender: UserId,
    min_visible_event_index: EventIndex,
    thread_root_message_index: Option<MessageIndex>,
    message_id: MessageId,
    block_level_markdown: Option<bool>,
    og_previews: Vec<OgPreview>,
    finalise_bot_message: bool,
    now: TimestampMillis,
}

pub struct DeleteUndeleteMessagesArgs {
    pub caller: UserId,
    pub is_admin: bool,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_ids: Vec<MessageId>,
    pub now: TimestampMillis,
}

pub struct DeleteUndeleteMessageArgs {
    pub caller: UserId,
    pub is_admin: bool,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub now: TimestampMillis,
}

impl DeleteUndeleteMessagesArgs {
    pub fn iter(&self) -> impl Iterator<Item = DeleteUndeleteMessageArgs> + '_ {
        self.message_ids.iter().map(|m| DeleteUndeleteMessageArgs {
            caller: self.caller,
            is_admin: self.is_admin,
            min_visible_event_index: self.min_visible_event_index,
            thread_root_message_index: self.thread_root_message_index,
            message_id: *m,
            now: self.now,
        })
    }
}

pub struct RegisterPollVoteArgs {
    pub user_id: UserId,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_index: MessageIndex,
    pub option_index: u32,
    pub operation: VoteOperation,
    pub now: TimestampMillis,
}

pub struct RegisterPollVoteSuccess {
    pub poll_creator: UserId,
    pub votes: PollVotes,
    pub existing_vote_removed: bool,
    pub updated: bool,
}

pub enum EndPollResult {
    Success(Box<UpdateMessageSuccess>),
    PollNotFound,
    UnableToEndPoll,
}

pub enum RecordProposalVoteResult {
    Success,
    AlreadyVoted(bool),
    Error(OCError),
}

pub struct AddRemoveReactionArgs {
    pub user_id: UserId,
    pub min_visible_event_index: EventIndex,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub reaction: Reaction,
    pub now: TimestampMillis,
}

#[derive(Clone)]
pub struct TipMessageArgs {
    pub user_id: UserId,
    // None for a message relayed from an account no one has linked, whose tips are held for it
    pub recipient: Option<UserId>,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub ledger: CanisterId,
    pub token_symbol: String,
    pub amount: u128,
    pub now: TimestampMillis,
}

pub struct ReservePrizeSuccess {
    pub token_symbol: String,
    pub ledger_canister_id: CanisterId,
    pub amount: u128,
    pub fee: u128,
    pub message_index: MessageIndex,
}

#[derive(Default)]
pub struct RemoveEventsResult {
    pub events: Vec<EventIndex>,
    pub threads: Vec<ExpiredThread>,
    // Each with the sender of the message it was in
    pub files: Vec<(BlobReference, UserId)>,
    pub final_prize_payments: Vec<PendingCryptoTransaction>,
}

impl RemoveEventsResult {
    pub fn merge_result(&mut self, event_index: EventIndex, result: RemoveEventResult) {
        self.events.push(event_index);
        if let Some(thread) = result.thread {
            self.threads.push(thread);
        }
        self.files.extend(result.files);
        self.final_prize_payments.extend(result.final_prize_payments);
    }

    pub fn merge(&mut self, results: RemoveEventsResult) {
        self.events.extend(results.events);
        self.threads.extend(results.threads);
        self.files.extend(results.files);
        self.final_prize_payments.extend(results.final_prize_payments);
    }
}

#[derive(Default)]
pub struct RemoveEventResult {
    pub thread: Option<ExpiredThread>,
    // Each with the sender of the message it was in
    pub files: Vec<(BlobReference, UserId)>,
    pub final_prize_payments: Vec<PendingCryptoTransaction>,
}

#[derive(Clone, Debug)]
pub struct ExpiredThread {
    pub root_message_index: MessageIndex,
    pub followers: BTreeSet<UserId>,
}

pub struct EditMessageSuccess {
    pub message_index: MessageIndex,
    pub event: EventMetaData,
    pub bot_notification: Option<BotNotification>,
}

// What deleting a message, or restoring one, changed
struct DeletedOrRestored {
    sender: UserId,
    message_index: MessageIndex,
    document: Document,
    // Whether the deletion counts, or counted, as reporting the message
    reported: bool,
    // The bot which sent the message, if one did and it wasn't the caller, which is told it was
    // deleted or restored
    bot: Option<UserId>,
}

pub struct DeleteMessageSuccess {
    pub sender: UserId,
    pub bot_notifications: Vec<BotNotification>,
}

pub struct UndeleteMessageSuccess {
    pub message: Message,
    pub bot_notifications: Vec<BotNotification>,
}

#[derive(Copy, Clone)]
pub enum EventKey {
    EventIndex(EventIndex),
    MessageIndex(MessageIndex),
    MessageId(MessageId),
}

impl From<EventIndex> for EventKey {
    fn from(value: EventIndex) -> Self {
        EventKey::EventIndex(value)
    }
}

impl From<MessageIndex> for EventKey {
    fn from(value: MessageIndex) -> Self {
        EventKey::MessageIndex(value)
    }
}

impl From<MessageId> for EventKey {
    fn from(value: MessageId) -> Self {
        EventKey::MessageId(value)
    }
}

pub struct PushEventResultInternal {
    pub index: EventIndex,
    pub timestamp: TimestampMillis,
    pub expires_at: Option<TimestampMillis>,
    pub bot_notification: Option<BotNotification>,
}

pub struct UpdateMessageSuccess<T = ()> {
    pub event_index: EventIndex,
    pub latest_event_index: EventIndex,
    pub value: T,
    pub bot_notification: Option<BotNotification>,
}

impl<T> UpdateMessageSuccess<T> {
    pub fn drop_value(self) -> UpdateMessageSuccess {
        UpdateMessageSuccess {
            event_index: self.event_index,
            latest_event_index: self.latest_event_index,
            value: (),
            bot_notification: self.bot_notification,
        }
    }
}

pub struct UpdateEventSuccess<T> {
    pub event_index: EventIndex,
    pub latest_event_index: EventIndex,
    pub event: ChatEvent,
    pub value: T,
}

pub struct UpdateEventInternalSuccess<T> {
    pub event_index: EventIndex,
    pub event: ChatEventInternal,
    pub value: T,
}

pub enum UpdateEventError<E = ()> {
    NoChange(E),
    NotFound,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct VideoCallInternal {
    pub message_index: MessageIndex,
    pub call_type: CallKind,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{NullEventPusher, TextContentInternal};
    use candid::Principal;
    use ic_stable_structures::DefaultMemoryImpl;
    use ic_stable_structures::memory_manager::{MemoryId, MemoryManager};
    use types::{
        BotMessageContext, MessageContent, MultiUserChat, NnsProposal, Proposal, ProposalDecisionStatus, ProposalRewardStatus,
        Reaction, Tally,
    };

    #[test]
    fn record_proposal_vote_records_one_vote_per_user() {
        let (mut events, proposal_message_index, _) = setup_events();
        let user1: UserId = Principal::from_slice(&[10]).into();
        let user2: UserId = Principal::from_slice(&[11]).into();

        events
            .record_proposal_vote(user1, EventIndex::default(), proposal_message_index, true, 100)
            .unwrap();
        assert_eq!(votes(&events, proposal_message_index), BTreeMap::from([(user1, true)]));

        let error = events
            .record_proposal_vote(user1, EventIndex::default(), proposal_message_index, false, 101)
            .err()
            .unwrap();
        assert!(error.matches_code(OCErrorCode::NoChange));
        assert_eq!(votes(&events, proposal_message_index), BTreeMap::from([(user1, true)]));

        events
            .record_proposal_vote(user2, EventIndex::default(), proposal_message_index, false, 102)
            .unwrap();
        assert_eq!(
            votes(&events, proposal_message_index),
            BTreeMap::from([(user1, true), (user2, false)])
        );
    }

    #[test]
    fn record_proposal_vote_does_not_mark_message_updated() {
        let (mut events, proposal_message_index, _) = setup_events();
        let user1: UserId = Principal::from_slice(&[10]).into();

        events
            .record_proposal_vote(user1, EventIndex::default(), proposal_message_index, true, 100)
            .unwrap();

        // The vote is only visible to the voter so the message must not be returned to everyone
        assert!(events.recently_updated_events(50, 100).is_empty());
    }

    #[test]
    fn record_proposal_vote_fails_if_message_is_not_a_proposal() {
        let (mut events, proposal_message_index, text_message_index) = setup_events();
        let user1: UserId = Principal::from_slice(&[10]).into();

        let error = events
            .record_proposal_vote(user1, EventIndex::default(), text_message_index, true, 100)
            .err()
            .unwrap();
        assert!(error.matches_code(OCErrorCode::ProposalNotFound));

        let error = events
            .record_proposal_vote(user1, EventIndex::default(), text_message_index.incr(), true, 100)
            .err()
            .unwrap();
        assert!(error.matches_code(OCErrorCode::ProposalNotFound));

        // The message must be visible to the voter
        let error = events
            .record_proposal_vote(user1, EventIndex::from(100), proposal_message_index, true, 100)
            .err()
            .unwrap();
        assert!(error.matches_code(OCErrorCode::ProposalNotFound));
    }

    fn votes(events: &ChatEvents, message_index: MessageIndex) -> BTreeMap<UserId, bool> {
        let (message, _) = events
            .message_internal(EventIndex::default(), None, message_index.into())
            .unwrap();
        let MessageContentInternal::GovernanceProposal(p) = message.content else {
            panic!("Expected a governance proposal");
        };
        p.votes
    }

    const ADMIN: u8 = 2;
    const BOT: u8 = 20;

    fn user(n: u8) -> UserId {
        Principal::from_slice(&[n]).into()
    }

    fn bot_context() -> SenderContext {
        SenderContext::Bot(BotMessageContext {
            command: None,
            finalised: true,
            bridged_from: None,
        })
    }

    // A message from `sender`, in the thread if one's given, with a reaction from someone else
    fn push_message_with_reaction(
        events: &mut ChatEvents,
        sender: UserId,
        sender_context: Option<SenderContext>,
        thread_root_message_index: Option<MessageIndex>,
        message_id: u128,
    ) -> EventIndex {
        let (message, _) = events.push_message::<NullEventPusher>(
            PushMessageArgs {
                sender,
                thread_root_message_index,
                message_id: MessageId::from(message_id),
                content: MessageContentInternal::Text(TextContentInternal {
                    text: "I'll reply here when CHAT goes above $0.05".to_string(),
                }),
                sender_context,
                mentioned: Vec::new(),
                replies_to: None,
                forwarded: false,
                sender_is_bot: true,
                block_level_markdown: false,
                og_previews: Vec::new(),
                now: 10,
            },
            None,
        );
        events
            .add_reaction::<NullEventPusher>(
                AddRemoveReactionArgs {
                    user_id: user(3),
                    min_visible_event_index: EventIndex::default(),
                    thread_root_message_index,
                    message_id: MessageId::from(message_id),
                    reaction: Reaction::new("👍".to_string()),
                    now: 11,
                },
                None,
            )
            .unwrap();
        message.index
    }

    fn delete_args(
        caller: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: u128,
    ) -> DeleteUndeleteMessagesArgs {
        DeleteUndeleteMessagesArgs {
            caller,
            is_admin: true,
            min_visible_event_index: EventIndex::default(),
            thread_root_message_index,
            message_ids: vec![MessageId::from(message_id)],
            now: 20,
        }
    }

    fn deleted(events: &mut ChatEvents, args: DeleteUndeleteMessagesArgs) -> Vec<BotNotification> {
        events.delete_messages(args).remove(0).1.unwrap().bot_notifications
    }

    // Who's told, of which event, in which thread, and the message they're told of
    fn notified_of(mut notifications: Vec<BotNotification>) -> (Vec<UserId>, EventIndex, Option<MessageIndex>, Message) {
        assert_eq!(notifications.len(), 1);
        let notification = notifications.remove(0);
        let types::BotEvent::Chat(event) = notification.event else {
            panic!("Expected a chat event");
        };
        let ChatEvent::Message(message) = event.event else {
            panic!("Expected a message");
        };
        (notification.recipients, event.event_index, event.thread, *message)
    }

    #[test]
    fn a_bot_is_told_when_its_own_message_is_deleted_or_restored_without_what_others_added() {
        let (mut events, _, _) = setup_events();
        let event_index = push_message_with_reaction(&mut events, user(BOT), Some(bot_context()), None, 30);

        // It isn't subscribed to anything, nor allowed to read messages, but it's told about its own,
        // without who reacted to it
        let (recipients, notified_index, thread, message) =
            notified_of(deleted(&mut events, delete_args(user(ADMIN), None, 30)));
        assert_eq!((recipients, notified_index, thread), (vec![user(BOT)], event_index, None));
        assert!(matches!(message.content, MessageContent::Deleted(_)));
        assert!(message.reactions.is_empty());

        let restored = events
            .undelete_messages(delete_args(user(ADMIN), None, 30))
            .remove(0)
            .1
            .unwrap();
        let (recipients, notified_index, _, message) = notified_of(restored);
        assert_eq!((recipients, notified_index), (vec![user(BOT)], event_index));
        assert!(matches!(message.content, MessageContent::Text(_)));
        assert!(message.reactions.is_empty());
    }

    #[test]
    fn a_bot_subscribed_to_deletions_is_told_once_in_full() {
        let (mut events, _, _) = setup_events();
        events.subscribe_bot_to_events(
            user(BOT),
            HashSet::from([ChatEventType::MessageDeleted]),
            &HashSet::from([ChatEventCategory::Message]),
        );
        push_message_with_reaction(&mut events, user(BOT), Some(bot_context()), None, 30);

        let (recipients, _, _, message) = notified_of(deleted(&mut events, delete_args(user(ADMIN), None, 30)));

        assert_eq!(recipients, vec![user(BOT)]);
        assert_eq!(message.reactions.len(), 1);
    }

    #[test]
    fn a_bot_is_told_of_its_message_in_a_thread_by_its_index_there() {
        let (mut events, _, text_message_index) = setup_events();
        let event_index = push_message_with_reaction(&mut events, user(BOT), Some(bot_context()), Some(text_message_index), 30);

        let (recipients, notified_index, thread, _) =
            notified_of(deleted(&mut events, delete_args(user(ADMIN), Some(text_message_index), 30)));

        assert_eq!(recipients, vec![user(BOT)]);
        assert_eq!((notified_index, thread), (event_index, Some(text_message_index)));
    }

    #[test]
    fn no_bot_is_told_of_a_deletion_it_made_or_of_a_message_it_didnt_send() {
        let (mut events, _, _) = setup_events();
        push_message_with_reaction(&mut events, user(BOT), Some(bot_context()), None, 30);
        push_message_with_reaction(&mut events, user(BOT), Some(SenderContext::Webhook), None, 31);

        assert!(deleted(&mut events, delete_args(user(BOT), None, 30)).is_empty());
        assert!(deleted(&mut events, delete_args(user(ADMIN), None, 31)).is_empty());
        // and a user's message
        assert!(deleted(&mut events, delete_args(user(ADMIN), None, 2)).is_empty());
    }

    #[test]
    fn members_added_to_public_channel_are_counted_in_the_latest_event() {
        let (mut events, _, _) = setup_events();
        let latest_event_index = events.latest_event_index().unwrap();

        events.mark_members_added_to_public_channel(3, 100);
        events.mark_members_added_to_public_channel(2, 101);

        // The second lot are added to the event pushed for the first
        assert_eq!(events.latest_event_index().unwrap(), latest_event_index.incr());
        assert_eq!(members_added_by_latest_event(&events), 5);
        assert_eq!(events.main.last().unwrap().timestamp, 101);
    }

    #[test]
    fn members_added_to_public_channel_after_another_event_are_counted_in_a_new_event() {
        let (mut events, _, _) = setup_events();

        events.mark_members_added_to_public_channel(3, 100);
        push_message(
            &mut events,
            Principal::from_slice(&[2]).into(),
            3,
            MessageContentInternal::Text(TextContentInternal {
                text: "hello".to_string(),
            }),
        );
        let latest_event_index = events.latest_event_index().unwrap();
        events.mark_members_added_to_public_channel(2, 102);

        assert_eq!(events.latest_event_index().unwrap(), latest_event_index.incr());
        assert_eq!(members_added_by_latest_event(&events), 2);
    }

    #[test]
    fn no_event_is_pushed_if_no_members_were_added_to_public_channel() {
        let (mut events, _, _) = setup_events();
        let latest_event_index = events.latest_event_index().unwrap();

        assert!(events.mark_members_added_to_public_channel(0, 100).is_none());

        assert_eq!(events.latest_event_index().unwrap(), latest_event_index);
    }

    fn members_added_by_latest_event(events: &ChatEvents) -> u32 {
        let ChatEventInternal::MembersAddedToPublicChannel(m) = events.main.last().unwrap().event else {
            panic!("Expected the latest event to be `MembersAddedToPublicChannel`");
        };
        m.count
    }

    fn setup_events() -> (ChatEvents, MessageIndex, MessageIndex) {
        let memory = MemoryManager::init(DefaultMemoryImpl::default());
        stable_memory_map::init_with_small_entries_map(memory.get(MemoryId::new(1)), memory.get(MemoryId::new(2)));

        let sender: UserId = Principal::from_slice(&[2]).into();
        let mut events = ChatEvents::new_group_chat(
            MultiUserChat::Group(Principal::from_slice(&[1]).into()),
            "name".to_string(),
            "description".to_string(),
            sender,
            None,
            1,
            1,
        );

        let proposal_message_index = push_message(&mut events, sender, 1, proposal_content(1));
        let text_message_index = push_message(
            &mut events,
            sender,
            2,
            MessageContentInternal::Text(TextContentInternal {
                text: "hello".to_string(),
            }),
        );

        (events, proposal_message_index, text_message_index)
    }

    // A group with one prize message (one prize of 100, ending at 1_000), returned with its id
    fn setup_prize(min_account_age: Milliseconds, excluded_users: Vec<UserId>) -> (ChatEvents, MessageId) {
        let (mut events, _, _) = setup_events();
        let sender: UserId = Principal::from_slice(&[2]).into();
        let mut prize = crate::message_content_internal::prize_tests::prize(Principal::anonymous());
        prize.min_account_age = min_account_age;
        prize.excluded_users = excluded_users.into_iter().collect();
        push_message(&mut events, sender, 3, MessageContentInternal::Prize(prize));
        (events, MessageId::from(3u128))
    }

    fn reserve(
        events: &mut ChatEvents,
        message_id: MessageId,
        user_id: UserId,
        now: TimestampMillis,
        account_created: Option<TimestampMillis>,
    ) -> OCResult<ReservePrizeSuccess> {
        events.reserve_prize(
            user_id,
            EventIndex::default(),
            message_id,
            now,
            false,
            DiamondMembershipStatus::Inactive,
            0,
            0,
            0,
            account_created,
        )
    }

    fn not_eligible(result: OCResult<ReservePrizeSuccess>) -> bool {
        result
            .err()
            .is_some_and(|e| e.matches_code(OCErrorCode::PrizeUserNotElligible))
    }

    // Invariants: an excluded user is refused as not eligible, like any other ineligible claimer,
    // and their refused claim reserves nothing
    #[test]
    fn prize_claim_by_an_excluded_user_is_refused_and_the_prize_stays_claimable() {
        let excluded: UserId = Principal::from_slice(&[20]).into();
        let other: UserId = Principal::from_slice(&[21]).into();
        let (mut events, message_id) = setup_prize(0, vec![excluded]);

        assert!(not_eligible(reserve(&mut events, message_id, excluded, 500, Some(1))));
        // The only prize is still there for someone else
        assert!(reserve(&mut events, message_id, other, 500, Some(1)).is_ok());
    }

    // Invariant: with a minimum account age, a claim succeeds only from an account at least that old
    #[test]
    fn prize_claim_from_an_account_younger_than_the_minimum_age_is_refused() {
        let user: UserId = Principal::from_slice(&[20]).into();
        let (mut events, message_id) = setup_prize(100, Vec::new());

        assert!(not_eligible(reserve(&mut events, message_id, user, 500, Some(401))));
        assert!(reserve(&mut events, message_id, user, 500, Some(400)).is_ok());
    }

    // Invariant: a claim without the claimer's registration date fails only where a minimum age is set
    #[test]
    fn prize_claim_without_a_registration_date_is_refused_only_when_a_minimum_age_is_set() {
        let user: UserId = Principal::from_slice(&[20]).into();

        let (mut events, message_id) = setup_prize(100, Vec::new());
        assert!(not_eligible(reserve(&mut events, message_id, user, 500, None)));

        let (mut events, message_id) = setup_prize(0, Vec::new());
        assert!(reserve(&mut events, message_id, user, 500, None).is_ok());
    }

    fn proposal_content(id: u64) -> MessageContentInternal {
        MessageContentInternal::GovernanceProposal(ProposalContentInternal {
            governance_canister_id: Principal::from_slice(&[3]),
            proposal: Proposal::NNS(NnsProposal {
                id,
                topic: 1,
                proposer: 1,
                created: 1,
                title: "title".to_string(),
                summary: "summary".to_string(),
                url: String::new(),
                status: ProposalDecisionStatus::Open,
                reward_status: ProposalRewardStatus::AcceptVotes,
                tally: tally(0),
                deadline: 1000,
                payload_text_rendering: None,
                last_updated: 1,
            }),
            votes: BTreeMap::new(),
        })
    }

    fn tally(yes: u64) -> Tally {
        Tally {
            yes,
            no: 0,
            total: 100,
            timestamp: 1,
        }
    }

    #[test]
    fn proposals_updated_together_match_those_updated_one_at_a_time() {
        let sender: UserId = Principal::from_slice(&[2]).into();
        let setup = || {
            let (mut events, _, _) = setup_events();
            push_message(&mut events, sender, 3, proposal_content(2));
            push_message(&mut events, sender, 4, proposal_content(3));
            events
        };
        let update = |message_id: u128, status, reward_status, yes: Option<u64>| ProposalUpdate {
            message_id: message_id.into(),
            status,
            reward_status,
            latest_tally: yes.map(tally),
            deadline: None,
        };
        // Message 2 isn't a proposal, message 99 doesn't exist, and the proposal in message 1 is
        // updated twice
        let updates = || {
            vec![
                update(4, None, None, Some(10)),
                update(1, None, None, Some(5)),
                update(3, Some(ProposalDecisionStatus::Adopted), None, Some(60)),
                update(2, Some(ProposalDecisionStatus::Rejected), None, None),
                update(99, None, None, Some(1)),
                update(
                    1,
                    Some(ProposalDecisionStatus::Rejected),
                    Some(ProposalRewardStatus::Settled),
                    Some(7),
                ),
            ]
        };
        let state = |events: &ChatEvents| {
            (
                events.read_events_as_bytes_from_stable_memory(None),
                events.active_proposal_tallies(),
                events.recently_updated_events(0, 100),
            )
        };

        let mut one_at_a_time = setup();
        let mut mark_chat_updated = false;
        for update in updates() {
            mark_chat_updated |= one_at_a_time.update_proposals(sender, vec![update], 20);
        }
        let expected = state(&one_at_a_time);

        let mut together = setup();
        assert_eq!(together.update_proposals(sender, updates(), 20), mark_chat_updated);
        assert!(mark_chat_updated);
        assert_eq!(state(&together), expected);
        // Only the proposals still accepting votes have active tallies
        let tallies: Vec<_> = together.active_proposal_tallies().into_iter().map(|(_, t)| t.yes).collect();
        assert_eq!(tallies, vec![60, 10]);
        // Only the proposals whose statuses changed are marked as updated, not those whose tallies
        // alone changed
        let event_index = |message_id: u128| together.main.event_index(MessageId::from(message_id).into()).unwrap();
        let marked_updated: BTreeSet<_> = together
            .recently_updated_events(10, 100)
            .into_iter()
            .map(|(_, e, _)| e)
            .collect();
        assert_eq!(marked_updated, BTreeSet::from([event_index(1), event_index(3)]));
    }

    #[test]
    fn removing_a_thread_root_returns_the_files_sent_in_it_and_in_its_replies() {
        let (mut events, _, _) = setup_events();
        let sender: UserId = Principal::from_slice(&[2]).into();

        let root_message_index = push_message(&mut events, sender, 10, file_content(1));
        for (message_id, content) in [
            (11, file_content(2)),
            (
                12,
                MessageContentInternal::Text(TextContentInternal {
                    text: "reply".to_string(),
                }),
            ),
            (13, file_content(3)),
        ] {
            push_message_in_thread(&mut events, sender, Some(root_message_index), message_id, content);
        }
        // Another thread, which is left alone
        let other_root_message_index = push_message(&mut events, sender, 20, file_content(4));
        push_message_in_thread(&mut events, sender, Some(other_root_message_index), 21, file_content(5));
        let root_event_index = events.main.event_index(root_message_index.into()).unwrap();

        let result = events.remove_event(root_event_index, 30).unwrap();

        assert_eq!(
            result.files.iter().map(|(f, s)| (f.blob_id, *s)).collect::<Vec<_>>(),
            vec![(1, sender), (2, sender), (3, sender)]
        );
        assert_eq!(result.thread.map(|t| t.root_message_index), Some(root_message_index));
        assert!(!events.threads.contains_key(&root_message_index));
        assert!(events.threads.contains_key(&other_root_message_index));
    }

    // Pins that a thread whose unread replies are all the member's own doesn't count as unread, and
    // that another person's reply always does: the summary counts only the member's own replies at
    // the end of the thread, stopping at anyone else's
    #[test]
    fn thread_details_count_only_my_replies_after_the_latest_reply_from_anyone_else() {
        let (mut events, _, _) = setup_events();
        let me: UserId = Principal::from_slice(&[20]).into();
        let other: UserId = Principal::from_slice(&[21]).into();
        let root = push_message(&mut events, other, 10, file_content(1));
        let reply = |events: &mut ChatEvents, sender, message_id| {
            push_message_in_thread(events, sender, Some(root), message_id, file_content(message_id));
        };

        reply(&mut events, me, 11);
        reply(&mut events, other, 12);
        reply(&mut events, me, 13);
        reply(&mut events, me, 14);
        let details = events.thread_details(&root, me).unwrap();
        assert_eq!(u32::from(details.latest_message), 3);
        assert_eq!(details.my_latest_replies, 2);
        // The thread is the other person's, none of whose latest replies are their own
        assert_eq!(events.thread_details(&root, other).unwrap().my_latest_replies, 0);

        reply(&mut events, other, 15);
        assert_eq!(events.thread_details(&root, me).unwrap().my_latest_replies, 0);
        assert_eq!(events.thread_details(&root, other).unwrap().my_latest_replies, 1);
    }

    #[test]
    fn thread_details_count_every_reply_when_all_are_mine() {
        let (mut events, _, _) = setup_events();
        let me: UserId = Principal::from_slice(&[20]).into();
        let root = push_message(&mut events, me, 10, file_content(1));
        for message_id in 11..=13 {
            push_message_in_thread(&mut events, me, Some(root), message_id, file_content(message_id));
        }

        assert_eq!(events.thread_details(&root, me).unwrap().my_latest_replies, 3);
    }

    fn file_content(blob_id: u128) -> MessageContentInternal {
        MessageContentInternal::File(FileContentInternal {
            name: "file".to_string(),
            caption: None,
            mime_type: "text/plain".to_string(),
            file_size: 1,
            blob_reference: Some(BlobReferenceInternal {
                canister_id: Principal::from_slice(&[4]),
                blob_id,
            }),
        })
    }

    fn push_message(
        events: &mut ChatEvents,
        sender: UserId,
        message_id: u128,
        content: MessageContentInternal,
    ) -> MessageIndex {
        push_message_in_thread(events, sender, None, message_id, content)
    }

    fn push_message_in_thread(
        events: &mut ChatEvents,
        sender: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: u128,
        content: MessageContentInternal,
    ) -> MessageIndex {
        let (message, _) = events.push_message::<NullEventPusher>(
            PushMessageArgs {
                sender,
                thread_root_message_index,
                message_id: MessageId::from(message_id),
                content,
                sender_context: None,
                mentioned: Vec::new(),
                replies_to: None,
                forwarded: false,
                sender_is_bot: false,
                block_level_markdown: false,
                og_previews: Vec::new(),
                now: 10,
            },
            None,
        );
        message.event.message_index
    }
}
