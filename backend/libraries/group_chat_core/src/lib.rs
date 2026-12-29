use candid::Principal;
use chat_events::{
    AddRemoveReactionArgs, ChatEventInternal, ChatEvents, ChatEventsListReader, DeleteMessageSuccess,
    DeleteUndeleteMessagesArgs, EventPusher, ExpiredThread, GroupGateUpdatedInternal, MessageContentInternal, MessageInternal,
    NullEventPusher, PushEventResultInternal, PushMessageArgs, Reader, RegisterPollVoteArgs, RegisterPollVoteSuccess,
    RemoveEventsResult, ReservePrizeSuccess, TipMessageArgs, UndeleteMessageSuccess, UpdateMessageSuccess, UpdateMiniAppArgs,
    UpdateUnfinalisedBotMessageArgs,
};
use constants::OPENCHAT_BOT_USER_ID;
use group_community_common::MemberUpdate;
use itertools::Itertools;
use lazy_static::lazy_static;
use oc_error_codes::{OCError, OCErrorCode};
use regex_lite::Regex;
use serde::{Deserialize, Serialize};
use std::cmp::{Reverse, max, min};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use types::{
    AccessGateConfig, AccessGateConfigInternal, AvatarChanged, BotMessageContext, BotNotification, BridgedUserId, Caller, Chat,
    CustomPermission, DiamondMembershipStatus, Document, EventIndex, EventOrExpiredRange, EventWrapper, EventsCaller,
    EventsResponse, ExternalUrlUpdated, GroupDescriptionChanged, GroupMember, GroupNameChanged, GroupPermissions,
    GroupReplyContext, GroupRole, GroupRulesChanged, GroupSubtype, GroupVisibilityChanged, HydratedMention,
    MAX_RETURNED_MENTIONS, MemberLeft, MembersRemoved, Message, MessageContent, MessageContentType, MessageId, MessageIndex,
    MessageMatch, MessagePermissions, MessagePinned, MessageUnpinned, MessagesResponse, Milliseconds, MiniAppStatusUpdate,
    MultiUserChat, OCResult, OgPreview, OptionUpdate, OptionalGroupPermissions, OptionalMessagePermissions, PermissionsChanged,
    PinnedMessage, Reaction, ReserveP2PSwapSuccess, RoleChanged, Rules, SelectedGroupUpdates, SenderContext, ThreadPreview,
    TimestampMillis, Timestamped, UpdatedRules, UserId, UserIdAndPrincipal, UserType, UsersBlocked, UsersInvited, Version,
    Versioned, VersionedRules, VideoCall, VideoCallPresence, VoteOperation, WebhookDetails,
};
use utils::document::validate_avatar;
use utils::text_validation::{
    StringLengthValidationError, validate_channel_name, validate_description, validate_group_name, validate_rules,
};

mod invited_users;
mod members;
mod mentions;
mod pinned_messages;
mod roles;
mod webhooks;

pub use invited_users::*;
pub use members::*;
pub use mentions::*;
pub use pinned_messages::*;
pub use roles::*;
pub use webhooks::*;

#[derive(Serialize, Deserialize)]
pub struct GroupChatCore {
    pub is_public: Timestamped<bool>,
    pub name: Timestamped<String>,
    pub description: Timestamped<String>,
    pub rules: Timestamped<AccessRulesInternal>,
    pub subtype: Timestamped<Option<GroupSubtype>>,
    pub avatar: Timestamped<Option<Document>>,
    pub history_visible_to_new_joiners: bool,
    pub messages_visible_to_non_members: Timestamped<bool>,
    pub members: GroupMembers,
    pub events: ChatEvents,
    pub created_by: UserId,
    pub date_created: TimestampMillis,
    pub pinned_messages: BTreeSet<PinnedMessageInternal>,
    pub pinned_messages_removed: BTreeSet<(TimestampMillis, MessageIndex)>,
    pub permissions: Timestamped<GroupPermissions>,
    pub date_last_pinned: Option<TimestampMillis>,
    pub gate_config: Timestamped<Option<AccessGateConfigInternal>>,
    pub invited_users: InvitedUsers,
    pub min_visible_indexes_for_new_members: Option<(EventIndex, MessageIndex)>,
    pub external_url: Timestamped<Option<String>>,
    at_everyone_mentions: BTreeMap<TimestampMillis, AtEveryoneMention>,
    pub webhooks: Webhooks,
}

#[expect(clippy::too_many_arguments)]
impl GroupChatCore {
    pub fn new(
        chat: MultiUserChat,
        created_by: UserId,
        created_by_principal: Option<Principal>,
        is_public: bool,
        name: String,
        description: String,
        rules: Rules,
        subtype: Option<GroupSubtype>,
        avatar: Option<Document>,
        history_visible_to_new_joiners: bool,
        messages_visible_to_non_members: bool,
        permissions: GroupPermissions,
        gate_config: Option<AccessGateConfigInternal>,
        events_ttl: Option<Milliseconds>,
        created_by_user_type: UserType,
        anonymized_chat_id: u128,
        external_url: Option<String>,
        now: TimestampMillis,
    ) -> GroupChatCore {
        let members = GroupMembers::new(created_by, created_by_principal, created_by_user_type, chat, now);
        let events = ChatEvents::new_group_chat(
            chat,
            name.clone(),
            description.clone(),
            created_by,
            events_ttl,
            anonymized_chat_id,
            now,
        );

        GroupChatCore {
            is_public: Timestamped::new(is_public, now),
            name: Timestamped::new(name, now),
            description: Timestamped::new(description, now),
            rules: Timestamped::new(AccessRulesInternal::new(rules), now),
            subtype: Timestamped::new(subtype, now),
            avatar: Timestamped::new(avatar, now),
            history_visible_to_new_joiners,
            messages_visible_to_non_members: Timestamped::new(messages_visible_to_non_members, now),
            members,
            events,
            created_by,
            date_created: now,
            pinned_messages: BTreeSet::new(),
            pinned_messages_removed: BTreeSet::new(),
            permissions: Timestamped::new(permissions, now),
            date_last_pinned: None,
            gate_config: Timestamped::new(gate_config, now),
            invited_users: InvitedUsers::default(),
            min_visible_indexes_for_new_members: None,
            external_url: Timestamped::new(external_url, now),
            at_everyone_mentions: BTreeMap::new(),
            webhooks: Webhooks::default(),
        }
    }

    pub fn is_accessible(&self, user_id: Option<UserId>) -> bool {
        if self.is_public.value {
            true
        } else if let Some(user_id) = user_id {
            self.members.get_verified_member(user_id).is_ok() || self.invited_users.get(&user_id).is_some()
        } else {
            false
        }
    }

    pub fn verify_is_accessible(&self, user_id: Option<UserId>) -> Result<(), OCErrorCode> {
        if self.is_accessible(user_id) { Ok(()) } else { Err(OCErrorCode::InitiatorNotInChat) }
    }

    pub fn min_visible_event_index(&self, user_id: Option<UserId>) -> OCResult<EventIndex> {
        let hidden_for_non_members = !self.is_public.value || !self.messages_visible_to_non_members.value;
        let event_index_for_new_members = self.min_visible_indexes_for_new_members.map(|(e, _)| e).unwrap_or_default();

        // Fast path to skip looking up the member
        if !hidden_for_non_members && event_index_for_new_members == EventIndex::default() {
            return Ok(EventIndex::default());
        }

        if let Some(user_id) = user_id {
            match self.members.get_verified_member(user_id) {
                Ok(member) => Ok(member.min_visible_event_index()),
                Err(error) if hidden_for_non_members => Err(error.into()),
                _ => Ok(event_index_for_new_members),
            }
        } else if hidden_for_non_members {
            Err(OCErrorCode::InitiatorNotInChat.into())
        } else {
            Ok(event_index_for_new_members)
        }
    }

    // The timestamp given to the details returned by `selected_initial` and `selected_updates`. This
    // is never earlier than `selected_details_last_updated`, so a client which holds the details as
    // of this can tell from `selected_details_last_updated` whether they have changed since.
    pub fn details_last_updated(&self) -> TimestampMillis {
        max(
            self.events.last_updated().unwrap_or_default(),
            self.selected_details_last_updated(),
        )
    }

    // When anything returned by `selected_group_updates` last changed. Unlike `details_last_updated`
    // this doesn't move on with each event, so a client can tell from the chat's summary whether the
    // details it holds are still up to date.
    pub fn selected_details_last_updated(&self) -> TimestampMillis {
        [
            self.invited_users.last_updated(),
            self.members.last_updated().unwrap_or_default(),
            self.webhooks.last_updated(),
            self.rules.timestamp,
            self.pinned_messages.last().map_or(0, |p| p.timestamp),
            self.pinned_messages_removed.last().map_or(0, |(ts, _)| *ts),
        ]
        .into_iter()
        .max()
        .unwrap()
    }

    pub fn last_updated(&self, user_id: Option<UserId>) -> TimestampMillis {
        max(
            self.details_last_updated(),
            user_id
                .and_then(|user_id| self.members.get(&user_id))
                .map(|m| m.last_updated())
                .unwrap_or_default(),
        )
    }

    pub fn summary_updates(&self, since: TimestampMillis, user: Option<UserIdAndPrincipal>) -> SummaryUpdates {
        let user_id = user.map(|u| u.user_id);
        let member = user_id.and_then(|user_id| self.members.get(&user_id));

        let min_visible_event_index = if let Some(member) = &member {
            member.min_visible_event_index()
        } else if self.is_public.value {
            EventIndex::default()
        } else if let Some(invited_user) = user_id.and_then(|user_id| self.invited_users.get(&user_id)) {
            invited_user.min_visible_event_index
        } else {
            panic!("Cannot get private summary updates if user is not a member");
        };

        let events_reader = self.events.visible_main_events_reader(min_visible_event_index);
        let latest_message = events_reader.latest_message_event_if_updated(since, user);
        let mentions = member
            .as_ref()
            .map(|m| self.most_recent_mentions(m, Some(since)))
            .unwrap_or_default();

        let events_ttl = self.events.get_events_time_to_live();
        let mut updated_events = self.events.recently_updated_events(since, 1000);

        if let Some(member) = &member {
            let new_proposal_votes = member
                .iter_proposal_votes_since(since)
                .filter_map(|(ts, m)| events_reader.event_index(m.into()).map(move |e| (None, e, ts)));

            updated_events.extend(new_proposal_votes);
        };

        SummaryUpdates {
            timestamp: self.last_updated(user_id),
            name: self.name.if_set_after(since).cloned(),
            description: self.description.if_set_after(since).cloned(),
            subtype: self
                .subtype
                .if_set_after(since)
                .cloned()
                .map_or(OptionUpdate::NoChange, OptionUpdate::from_update),
            avatar_id: self
                .avatar
                .if_set_after(since)
                .map(Document::id)
                .map_or(OptionUpdate::NoChange, OptionUpdate::from_update),
            latest_message,
            latest_event_index: events_reader.latest_event_index(),
            latest_message_index: events_reader.latest_message_index(),
            member_count: if self.members.has_membership_changed(since) { Some(self.members.len()) } else { None },
            role_changed: member.as_ref().map(|m| m.role().timestamp > since).unwrap_or_default(),
            mentions,
            permissions: self.permissions.if_set_after(since).cloned(),
            updated_events,
            is_public: self.is_public.if_set_after(since).copied(),
            messages_visible_to_non_members: self.messages_visible_to_non_members.if_set_after(since).copied(),
            date_last_pinned: self.date_last_pinned.filter(|ts| *ts > since),
            events_ttl: events_ttl
                .if_set_after(since)
                .copied()
                .map_or(OptionUpdate::NoChange, OptionUpdate::from_update),
            events_ttl_last_updated: (events_ttl.timestamp > since).then_some(events_ttl.timestamp),
            gate_config: self
                .gate_config
                .if_set_after(since)
                .cloned()
                .map_or(OptionUpdate::NoChange, |ogc| OptionUpdate::from_update(ogc.map(|g| g.into()))),
            rules_changed: self.rules.version_last_updated > since,
            video_call_in_progress: self.events.video_call_in_progress_updates(user_id, since),
            external_url: self
                .external_url
                .if_set_after(since)
                .cloned()
                .map_or(OptionUpdate::NoChange, OptionUpdate::from_update),
            any_updates_missed: self.members.any_updates_removed(since)
                || member.as_ref().map(|m| m.any_updates_removed(since)).unwrap_or_default()
                || self.events.latest_event_update_removed() > since,
        }
    }

    pub fn selected_group_updates(
        &self,
        since: TimestampMillis,
        last_updated: TimestampMillis,
        user_id: Option<UserId>,
    ) -> OCResult<SelectedGroupUpdates> {
        let min_visible_event_index = self.min_visible_event_index(user_id)?;
        let events_reader = self.events.visible_main_events_reader(min_visible_event_index);
        let latest_event_index = events_reader.latest_event_index().unwrap();
        let invited_users = if self.invited_users.last_updated() > since {
            Some(self.invited_users.user_ids().copied().collect())
        } else {
            None
        };

        let mut result = SelectedGroupUpdates {
            timestamp: last_updated,
            last_updated,
            latest_event_index,
            invited_users,
            pinned_messages_added2: self
                .pinned_messages
                .iter()
                .rev()
                .take_while(|p| p.timestamp > since)
                .map(|p| p.into())
                .collect(),
            pinned_messages_removed: self
                .pinned_messages_removed
                .iter()
                .rev()
                .take_while(|(ts, _)| *ts > since)
                .map(|(_, m)| *m)
                .collect(),
            chat_rules: self.rules.if_set_after(since).map(|r| r.clone().into()),
            ..Default::default()
        };

        if self.webhooks.last_updated() > since {
            result.webhooks = Some(
                self.webhooks
                    .iter()
                    .map(|(id, webhook)| WebhookDetails {
                        id: *id,
                        name: webhook.name.clone(),
                        avatar_id: webhook.avatar.as_ref().map(|avatar| avatar.id),
                    })
                    .collect(),
            );
        }

        let mut users_added_updated_or_removed = HashSet::new();
        let mut users_blocked_or_unblocked = HashSet::new();
        for (user_id, update) in self.members.iter_latest_updates(since) {
            match update {
                MemberUpdate::Added | MemberUpdate::RoleChanged | MemberUpdate::Lapsed | MemberUpdate::Unlapsed => {
                    if users_added_updated_or_removed.insert(user_id)
                        && let Some(member) = self.members.get(&user_id)
                    {
                        result.members_added_or_updated.push(GroupMember::from(&member));
                    }
                }
                MemberUpdate::Removed => {
                    if users_added_updated_or_removed.insert(user_id) {
                        result.members_removed.push(user_id);
                    }
                }
                MemberUpdate::Blocked => {
                    if users_blocked_or_unblocked.insert(user_id) {
                        result.blocked_users_added.push(user_id);
                    }
                }
                MemberUpdate::Unblocked => {
                    if users_blocked_or_unblocked.insert(user_id) {
                        result.blocked_users_removed.push(user_id);
                    }
                }
                MemberUpdate::DisplayNameChanged => {}
            }
        }

        Ok(result)
    }

    pub fn events(
        &self,
        caller: EventsCaller,
        thread_root_message_index: Option<MessageIndex>,
        start_index: EventIndex,
        ascending: bool,
        max_messages: u32,
        max_events: u32,
    ) -> OCResult<EventsResponse> {
        let reader = self.events_reader(&caller, thread_root_message_index)?;

        let user_id = caller.user_id();
        let (events, expired_event_ranges, unauthorized) = EventOrExpiredRange::split(reader.scan(
            Some(start_index.into()),
            ascending,
            max_messages as usize,
            max_events as usize,
            caller.user(),
        ));
        let expired_message_ranges = self.events.convert_to_message_ranges(&expired_event_ranges);
        let latest_event_index = reader.latest_event_index().unwrap();
        let chat_last_updated = self.last_updated(user_id);

        Ok(EventsResponse {
            events,
            unauthorized,
            expired_event_ranges,
            expired_message_ranges,
            latest_event_index,
            chat_last_updated,
        })
    }

    pub fn events_by_index(
        &self,
        caller: EventsCaller,
        thread_root_message_index: Option<MessageIndex>,
        events: Vec<EventIndex>,
    ) -> OCResult<EventsResponse> {
        let reader = self.events_reader(&caller, thread_root_message_index)?;

        let user_id = caller.user_id();
        let (events, expired_event_ranges, unauthorized) =
            EventOrExpiredRange::split(reader.get_by_indexes(&events, caller.user()));
        let expired_message_ranges = self.events.convert_to_message_ranges(&expired_event_ranges);
        let latest_event_index = reader.latest_event_index().unwrap();
        let chat_last_updated = self.last_updated(user_id);

        Ok(EventsResponse {
            events,
            unauthorized,
            expired_event_ranges,
            expired_message_ranges,
            latest_event_index,
            chat_last_updated,
        })
    }

    pub fn events_window(
        &self,
        caller: EventsCaller,
        thread_root_message_index: Option<MessageIndex>,
        mid_point: MessageIndex,
        max_messages: u32,
        max_events: u32,
    ) -> OCResult<EventsResponse> {
        let reader = self.events_reader(&caller, thread_root_message_index)?;

        let user_id = caller.user_id();
        let (events, expired_event_ranges, unauthorized) = EventOrExpiredRange::split(reader.window(
            mid_point.into(),
            max_messages as usize,
            max_events as usize,
            caller.user(),
        ));
        let expired_message_ranges = self.events.convert_to_message_ranges(&expired_event_ranges);
        let latest_event_index = reader.latest_event_index().unwrap();
        let chat_last_updated = self.last_updated(user_id);

        Ok(EventsResponse {
            events,
            unauthorized,
            expired_event_ranges,
            expired_message_ranges,
            latest_event_index,
            chat_last_updated,
        })
    }

    pub fn messages_by_message_index(
        &self,
        caller: EventsCaller,
        thread_root_message_index: Option<MessageIndex>,
        messages: Vec<MessageIndex>,
    ) -> OCResult<MessagesResponse> {
        let reader = self.events_reader(&caller, thread_root_message_index)?;

        let user_id = caller.user_id();
        let messages: Vec<_> = messages
            .into_iter()
            .filter_map(|m| reader.message_event(m.into(), caller.user()))
            .collect();
        let latest_event_index = reader.latest_event_index().unwrap();
        let chat_last_updated = self.last_updated(user_id);

        Ok(MessagesResponse {
            messages,
            latest_event_index,
            chat_last_updated,
        })
    }

    pub fn deleted_message(
        &self,
        user: UserIdAndPrincipal,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
    ) -> OCResult<MessageContent> {
        let user_id = user.user_id;
        if let Some(member) = self.members.get(&user_id) {
            let min_visible_event_index = member.min_visible_event_index();

            if let Some(events_reader) = self
                .events
                .events_reader(min_visible_event_index, thread_root_message_index, None)
                && let Some(message) = events_reader.message_internal(message_id.into())
            {
                return if let Some(deleted_by) = &message.deleted_by {
                    if matches!(message.content, MessageContentInternal::Deleted(_)) {
                        Err(OCErrorCode::MessageHardDeleted.into())
                    } else if message.moderation_flags & types::ModerationCategories::SEXUAL_MINORS.bits() != 0 {
                        // Quarantined: suspected CSAM removed by moderation is viewable by no
                        // one here - designated reviewers access it via the evidence vault
                        Err(OCErrorCode::MessageHardDeleted.into())
                    } else if user_id == message.sender
                        || user_id == deleted_by.deleted_by
                        || (deleted_by.deleted_by != message.sender && member.role().can_delete_messages(&self.permissions))
                    {
                        Ok(message.content.hydrate(Some(user)))
                    } else {
                        Err(OCErrorCode::InitiatorNotAuthorized.into())
                    }
                } else {
                    Ok(message.content.hydrate(Some(user)))
                };
            }

            Err(OCErrorCode::MessageNotFound.into())
        } else {
            Err(OCErrorCode::InitiatorNotInChat.into())
        }
    }

    pub fn thread_previews(&self, user: UserIdAndPrincipal, threads: Vec<MessageIndex>) -> OCResult<Vec<ThreadPreview>> {
        let member = self.members.get(&user.user_id).ok_or(OCErrorCode::InitiatorNotInChat)?;

        Ok(threads
            .into_iter()
            .filter_map(|root_message_index| {
                self.build_thread_preview(user, member.min_visible_event_index(), root_message_index)
            })
            .collect())
    }

    pub fn search(
        &self,
        user_id: UserId,
        search_term: String,
        users: Option<HashSet<UserId>>,
        max_results: u8,
    ) -> OCResult<Vec<MessageMatch>> {
        const MIN_TERM_LENGTH: u8 = 3;
        const MAX_TERM_LENGTH: u8 = 30;
        const MAX_USERS: u8 = 5;

        let term_length = search_term.len() as u8;
        let users = users.unwrap_or_default();

        if users.is_empty() && term_length < MIN_TERM_LENGTH {
            return Err(OCErrorCode::TermTooShort.with_message(MIN_TERM_LENGTH));
        }

        if term_length > MAX_TERM_LENGTH {
            return Err(OCErrorCode::TermTooLong.with_message(MAX_TERM_LENGTH));
        }

        if users.len() as u8 > MAX_USERS {
            return Err(OCErrorCode::TooManyUsers.with_message(MAX_USERS));
        }

        let member = match self.members.get(&user_id) {
            None => return Err(OCErrorCode::InitiatorNotInChat.into()),
            Some(p) => p,
        };

        let matches = self
            .events
            .search_messages(member.min_visible_message_index(), &search_term, &users, max_results);

        Ok(matches)
    }

    pub fn send_message<P: EventPusher>(
        &mut self,
        caller: &Caller,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        content: MessageContentInternal,
        replies_to: Option<GroupReplyContext>,
        mentioned: &[UserId],
        forwarding: bool,
        rules_accepted: Option<Version>,
        suppressed: bool,
        block_level_markdown: bool,
        event_pusher: P,
        finalised: bool,
        og_previews: Vec<OgPreview>,
        now: TimestampMillis,
    ) -> OCResult<SendMessageSuccess> {
        if let MessageContentInternal::MiniApp(_) = &content {
            // A card is sent whole, as it never changes but for its game's state, which the MiniApp
            // service writes
            if !finalised {
                return Err(OCErrorCode::InvalidRequest.with_message("A mini app's card is sent finalised"));
            }
        }

        // If there is an existing message with the same message id then this is invalid unless
        // a bot is updating an unfinalised message
        if let Some((message, _)) =
            self.events
                .message_internal(EventIndex::default(), thread_root_message_index, message_id.into())
        {
            if let Caller::BotV2(bot_now) = &caller
                && let Some(bot_message) = message.bot_context()
                && bot_now.bot == message.sender
                && bot_now.initiator.user() == bot_message.command.as_ref().map(|c| c.initiator)
                && bot_now.initiator.command() == bot_message.command.as_ref()
                && !bot_message.finalised
            {
                return self.update_bot_message(
                    caller,
                    finalised,
                    thread_root_message_index,
                    message_id,
                    content,
                    replies_to,
                    mentioned,
                    rules_accepted,
                    suppressed,
                    block_level_markdown,
                    og_previews,
                    now,
                );
            }

            // The MiniApp service posting a bot's card again, as its first try went unanswered: the
            // card's there, so nothing changes, and the service hears which message it is. Only the
            // same bot's card counts: any other message at the id is taken.
            if let Caller::BotV2(bot_now) = &caller
                && bot_now.bot == message.sender
                && message.deleted_by.is_none()
                && matches!(message.content, MessageContentInternal::MiniApp(_))
                && matches!(content, MessageContentInternal::MiniApp(_))
            {
                let reader = self
                    .events
                    .events_reader(EventIndex::default(), thread_root_message_index, None)
                    .unwrap();
                let agent = UserIdAndPrincipal::new(caller.agent(), caller.agent().as_principal());
                let message_event = reader.message_event(message_id.into(), Some(agent)).unwrap();
                return Ok(SendMessageSuccess {
                    message_event,
                    users_to_notify: Vec::new(),
                    unfinalised_bot_message: false,
                    bot_notification: None,
                });
            }

            return Err(OCErrorCode::MessageIdAlreadyExists.into());
        }

        let PrepareSendMessageSuccess {
            min_visible_event_index,
            everyone_mentioned,
        } = self.prepare_send_message(caller, thread_root_message_index, &content, rules_accepted, now)?;

        if let Some(root_message_index) = thread_root_message_index
            && !self
                .events
                .is_accessible(min_visible_event_index, None, root_message_index.into())
        {
            return Err(OCErrorCode::ThreadNotFound.into());
        }

        let sender = caller.agent();

        let sender_context = match caller {
            Caller::BotV2(bot) => Some(SenderContext::Bot(BotMessageContext::from(bot, finalised))),
            Caller::Webhook(_) => Some(SenderContext::Webhook),
            _ => None,
        };

        let push_message_args = PushMessageArgs {
            sender,
            thread_root_message_index,
            message_id,
            content,
            sender_context,
            mentioned: if !suppressed { mentioned.to_vec() } else { Vec::new() },
            replies_to: replies_to.as_ref().map(|r| r.into()),
            forwarded: forwarding,
            sender_is_bot: caller.is_bot(),
            block_level_markdown,
            og_previews,
            now,
        };

        let (message_event, bot_notification) = self.events.push_message(push_message_args, Some(event_pusher));

        let unfinalised_bot_message = if let Caller::BotV2(_) = caller { !finalised } else { false };

        let users_to_notify = if unfinalised_bot_message {
            vec![]
        } else {
            self.build_users_to_notify(
                thread_root_message_index,
                min_visible_event_index,
                replies_to,
                &message_event,
                mentioned,
                everyone_mentioned,
                suppressed,
                now,
            )
        };

        Ok(SendMessageSuccess {
            message_event,
            users_to_notify,
            unfinalised_bot_message,
            bot_notification,
        })
    }

    // Checks `user_id` could send a message of `content_type` now, without sending it. Used before
    // making a transfer for a message, so that the transfer isn't made for a message which then
    // can't be sent. `rules_accepted` is the version of the rules the message would accept.
    pub fn check_can_send_message(
        &self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        content_type: MessageContentType,
        rules_accepted: Option<Version>,
    ) -> OCResult {
        if self
            .events
            .message_internal(EventIndex::default(), thread_root_message_index, message_id.into())
            .is_some()
        {
            return Err(OCErrorCode::MessageIdAlreadyExists.into());
        }

        let member = self.members.get_verified_member(user_id)?;

        let accepting_rules = rules_accepted.is_some_and(|version| version >= self.rules.text.version);
        if !accepting_rules && !member.check_rules(&self.rules.value) {
            return Err(OCErrorCode::ChatRulesNotAccepted.into());
        }

        if !member
            .role()
            .can_send_message(content_type, thread_root_message_index.is_some(), &self.permissions)
        {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        if let Some(root_message_index) = thread_root_message_index
            && !self
                .events
                .is_accessible(member.min_visible_event_index(), None, root_message_index.into())
        {
            return Err(OCErrorCode::ThreadNotFound.into());
        }

        Ok(())
    }

    fn update_bot_message(
        &mut self,
        caller: &Caller,
        finalise: bool,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        content: MessageContentInternal,
        replies_to: Option<GroupReplyContext>,
        mentioned: &[UserId],
        rules_accepted: Option<Version>,
        suppressed: bool,
        block_level_markdown: bool,
        og_previews: Vec<OgPreview>,
        now: TimestampMillis,
    ) -> OCResult<SendMessageSuccess> {
        let PrepareSendMessageSuccess {
            min_visible_event_index,
            everyone_mentioned,
        } = self.prepare_send_message(caller, thread_root_message_index, &content, rules_accepted, now)?;

        let update_args = UpdateUnfinalisedBotMessageArgs {
            bot: caller.agent(),
            min_visible_event_index,
            thread_root_message_index,
            message_id,
            content,
            block_level_markdown,
            og_previews,
            finalise,
            now,
        };

        let result = self
            .events
            .update_unfinalised_bot_message::<NullEventPusher>(update_args, None)
            .ok();

        let reader = self
            .events
            .events_reader(min_visible_event_index, thread_root_message_index, None)
            .unwrap();

        // A bot's principal is its user id
        let agent = UserIdAndPrincipal::new(caller.agent(), caller.agent().as_principal());
        let message_event = reader.message_event(message_id.into(), Some(agent)).unwrap();

        // No one is notified of a response deleted while the bot was still sending it
        let users_to_notify = if finalise && !matches!(message_event.event.content, MessageContent::Deleted(_)) {
            self.build_users_to_notify(
                thread_root_message_index,
                min_visible_event_index,
                replies_to,
                &message_event,
                mentioned,
                everyone_mentioned,
                suppressed,
                now,
            )
        } else {
            vec![]
        };

        Ok(SendMessageSuccess {
            message_event,
            users_to_notify,
            unfinalised_bot_message: !finalise,
            bot_notification: result.and_then(|r| r.bot_notification),
        })
    }

    fn build_users_to_notify(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        min_visible_event_index: EventIndex,
        replies_to: Option<GroupReplyContext>,
        message_event: &EventWrapper<Message>,
        mentioned: &[UserId],
        everyone_mentioned: bool,
        suppressed: bool,
        now: TimestampMillis,
    ) -> Vec<UserId> {
        let message = &message_event.event;
        let message_index = message.message_index;
        let initiator = message
            .bot_context()
            .and_then(|b| b.command.as_ref().map(|c| c.initiator))
            .unwrap_or(message.sender);
        let message_id = message.message_id;

        let user_being_replied_to = replies_to
            .as_ref()
            .and_then(|r| self.get_user_being_replied_to(r, min_visible_event_index, thread_root_message_index));

        let mentions: HashSet<_> = mentioned.iter().copied().chain(user_being_replied_to).collect();

        let mut users_to_notify = HashSet::new();

        if !suppressed {
            if let Some(root_message_index) = thread_root_message_index {
                if let Some((root_message_recipient, thread_summary)) = self
                    .events
                    .visible_main_events_reader(min_visible_event_index)
                    .message_internal(root_message_index.into())
                    .and_then(|m| {
                        // A thread on a deleted message is for no one, as a reply to one is
                        let recipient = (!m.is_deleted()).then(|| m.reply_recipient());
                        m.thread_summary.map(|s| (recipient, s))
                    })
                {
                    let is_first_reply = message_index == MessageIndex::default();
                    let followers: HashSet<_> = thread_summary.followers.into_iter().collect();
                    self.members.update_many(followers, |m| {
                        // Bump the thread timestamp for all followers
                        m.followed_threads.insert(root_message_index, now);

                        let user_id = m.user_id();
                        if user_id != initiator {
                            let mentioned =
                                mentions.contains(&user_id) || (is_first_reply && root_message_recipient == Some(user_id));

                            if mentioned {
                                m.mentions.add(thread_root_message_index, message_index, message_id, now);
                            }

                            if mentioned || !m.notifications_muted().value {
                                users_to_notify.insert(user_id);
                            }
                        }
                        true
                    });
                }
            } else {
                self.members.update_many(mentions.iter().copied(), |m| {
                    m.mentions.add(thread_root_message_index, message_index, message_id, now);
                    true
                });
                users_to_notify.extend(mentions);

                // Notify everyone who has not muted @everyone mentions
                if everyone_mentioned {
                    self.at_everyone_mentions.insert(
                        now,
                        AtEveryoneMention::new(initiator, message_event.event.message_id, message_event.event.message_index),
                    );
                    users_to_notify.extend(
                        self.members
                            .member_ids()
                            .difference(self.members.at_everyone_muted())
                            .copied(),
                    );
                }

                // Notify everyone who has notifications unmuted
                users_to_notify.extend(self.members.notifications_unmuted().iter().copied());
            }
        }

        // Exclude the sender, bots, lapsed members, and suspended members from notifications
        users_to_notify.remove(&message.sender);
        users_to_notify.remove(&initiator);
        for bot in self.members.bots().keys() {
            users_to_notify.remove(bot);
        }
        for user_id in self.members.lapsed() {
            users_to_notify.remove(user_id);
        }
        for user_id in self.members.suspended() {
            users_to_notify.remove(user_id);
        }

        users_to_notify.iter().copied().collect()
    }

    // Mentions `user_id` in a reply to a message a bridge bot relayed from an account they linked,
    // as `build_users_to_notify` mentions the sender of the message replied to. They weren't known
    // when the reply was sent, as their link had to be looked up. Returns whether they're to be
    // notified of the reply now, which they won't have been if they've muted the chat, or None if
    // they aren't mentioned, as in a thread they don't follow, or were already, eg. by name.
    pub fn mention_linked_user_replied_to(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_index: MessageIndex,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> Option<bool> {
        // In a thread, only its followers are mentioned
        if let Some(root_message_index) = thread_root_message_index
            && !self
                .events
                .main_events_reader()
                .message_internal(root_message_index.into())
                .and_then(|m| m.thread_summary)
                .is_some_and(|s| s.followers.contains(&user_id))
        {
            return None;
        }

        let mut notify = None;
        self.members.update_member(&user_id, |m| {
            if !m.mentions.add(thread_root_message_index, message_index, message_id, now) {
                return false;
            }
            notify = Some(m.notifications_muted().value && !m.lapsed().value && !m.suspended().value);
            true
        });
        notify
    }

    fn prepare_send_message(
        &mut self,
        caller: &Caller,
        thread_root_message_index: Option<MessageIndex>,
        content: &MessageContentInternal,
        rules_accepted: Option<Version>,
        now: TimestampMillis,
    ) -> OCResult<PrepareSendMessageSuccess> {
        if matches!(caller, Caller::OCBot(_)) {
            return Ok(PrepareSendMessageSuccess {
                min_visible_event_index: EventIndex::default(),
                everyone_mentioned: false,
            });
        }

        if let Some(version) = rules_accepted {
            self.members.update_member(&caller.agent(), |m| {
                m.accept_rules(min(version, self.rules.text.version), now);
                true
            });
        }

        let (min_visible_event_index, can_mention) = if let Some(initiator) = caller.initiator() {
            let member = self.members.get_verified_member(initiator)?;

            if !matches!(content, MessageContentInternal::VideoCall(_)) && !member.check_rules(&self.rules.value) {
                return Err(OCErrorCode::ChatRulesNotAccepted.into());
            }

            let permissions = &self.permissions;

            if !member
                .role()
                .can_send_message(content.into(), thread_root_message_index.is_some(), permissions)
            {
                return Err(OCErrorCode::InitiatorNotAuthorized.into());
            }

            (
                member.min_visible_event_index(),
                member.role().can_mention_everyone(permissions),
            )
        } else {
            (EventIndex::default(), true)
        };

        Ok(PrepareSendMessageSuccess {
            min_visible_event_index,
            everyone_mentioned: can_mention && is_everyone_mentioned(content),
        })
    }

    pub fn add_reaction<P: EventPusher>(
        &mut self,
        caller: Caller,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        reaction: Reaction,
        now: TimestampMillis,
        event_pusher: P,
    ) -> OCResult<UpdateMessageSuccess<MessageInternal>> {
        if matches!(caller, Caller::Webhook(_) | Caller::Bot(_)) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        let mut min_visible_event_index = EventIndex::default();

        if matches!(caller, Caller::User(_) | Caller::BotV2(_))
            && let Some(initiator) = caller.initiator()
        {
            let member = self.members.get_verified_member(initiator)?;
            if !member.role().can_react_to_messages(&self.permissions) {
                return Err(OCErrorCode::InitiatorNotAuthorized.into());
            }
            min_visible_event_index = member.min_visible_event_index()
        }

        self.events.add_reaction(
            AddRemoveReactionArgs {
                user_id: caller.agent(),
                min_visible_event_index,
                thread_root_message_index,
                message_id,
                reaction,
                now,
            },
            Some(event_pusher),
        )
    }

    pub fn remove_reaction(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        reaction: Reaction,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess> {
        let member = self.members.get_verified_member(user_id)?;

        if !member.role().can_react_to_messages(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        let min_visible_event_index = member.min_visible_event_index();

        self.events.remove_reaction(AddRemoveReactionArgs {
            user_id,
            min_visible_event_index,
            thread_root_message_index,
            message_id,
            reaction,
            now,
        })
    }

    // Checks `user_id` could tip the message now, without tipping it, returning whom the tip is for:
    // the message's sender, or for a message a bridge bot relayed, whoever linked the account it came
    // from, who must be in the chat, or if no one has, the account itself. Who linked it isn't known
    // here, so until `link` is given, the caller is asked to look it up and call this again. Used
    // before making the transfer for a tip.
    pub fn check_can_tip_message(
        &self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        link: Option<AccountLink>,
    ) -> OCResult<TipRecipient> {
        let member = self.members.get_verified_member(user_id)?;

        if !member.role().can_tip_messages(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        let (message, _) = self
            .events
            .message_internal(member.min_visible_event_index(), thread_root_message_index, message_id.into())
            .ok_or(OCErrorCode::MessageNotFound)?;

        let recipient = match (message.bridged_from(), link) {
            (Some(bridged_from), None) => return Ok(TipRecipient::LinkedUserOf(bridged_from)),
            (Some(_), Some(AccountLink::Linked(linked_user))) => {
                if self.members.get(&linked_user).is_none() {
                    return Err(OCErrorCode::TargetUserNotInChat.into());
                }
                linked_user
            }
            // No one could ever claim the tips of an account which can't be linked
            (Some(bridged_from), Some(AccountLink::Unlinked)) if bridged_from.can_be_linked() => {
                return Ok(TipRecipient::UnlinkedAccount(bridged_from));
            }
            (Some(_), Some(AccountLink::Unlinked | AccountLink::CantBeLinked)) => {
                return Err(OCErrorCode::TargetUserNotFound.into());
            }
            (None, _) => message.sender,
        };

        if recipient == user_id {
            Err(OCErrorCode::CannotTipSelf.into())
        } else {
            Ok(TipRecipient::User(recipient))
        }
    }

    pub fn tip_message<P: EventPusher>(&mut self, args: TipMessageArgs, event_pusher: P) -> OCResult<UpdateMessageSuccess> {
        let member = self.members.get_verified_member(args.user_id)?;

        if !member.role().can_tip_messages(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        let min_visible_event_index = member.min_visible_event_index();

        self.events.tip_message(args, min_visible_event_index, Some(event_pusher))
    }

    pub fn delete_messages(
        &mut self,
        caller: Caller,
        thread_root_message_index: Option<MessageIndex>,
        message_ids: Vec<MessageId>,
        as_platform_moderator: bool,
        now: TimestampMillis,
    ) -> OCResult<Vec<(MessageId, OCResult<DeleteMessageSuccess>)>> {
        let initiator = caller.initiator();

        let (is_admin, min_visible_event_index) = match caller {
            Caller::Webhook(_) | Caller::Bot(_) => return Err(OCErrorCode::InitiatorNotAuthorized.into()),
            Caller::User(user) if !as_platform_moderator => {
                let member = self.members.get_verified_member(user.user_id)?;
                (
                    member.role().can_delete_messages(&self.permissions),
                    member.min_visible_event_index(),
                )
            }
            Caller::BotV2(_) if initiator.is_some() => {
                // We already know the bot has permission to delete messages but if
                // the initiator is a user then they must also have permission
                let member = self.members.get_verified_member(initiator.unwrap())?;
                if !member.role().can_delete_messages(&self.permissions) {
                    return Err(OCErrorCode::InitiatorNotAuthorized.into());
                }
                (true, member.min_visible_event_index())
            }
            _ => (true, EventIndex::default()),
        };

        let results = self.events.delete_messages(DeleteUndeleteMessagesArgs {
            caller: caller.agent(),
            is_admin,
            min_visible_event_index,
            thread_root_message_index,
            message_ids,
            now,
        });

        if thread_root_message_index.is_none() {
            for message_id in results
                .iter()
                .filter(|(_, result)| result.is_ok())
                .map(|(message_id, _)| *message_id)
            {
                if let Some(message_index) = self
                    .events
                    .visible_main_events_reader(min_visible_event_index)
                    .message_internal(message_id.into())
                    .map(|m| m.message_index)
                {
                    // If the message being deleted is pinned, unpin it. A frozen chat takes no events,
                    // though a moderator can still delete messages in it, so the pin goes without one.
                    if self.remove_pinned_message(message_index, now) && !self.events.is_frozen() {
                        self.events.push_main_event(
                            ChatEventInternal::MessageUnpinned(Box::new(MessageUnpinned {
                                message_index,
                                unpinned_by: caller.agent(),
                                due_to_message_deleted: true,
                            })),
                            now,
                        );
                    }
                }
            }
        }

        Ok(results)
    }

    pub fn undelete_messages(
        &mut self,
        user: UserIdAndPrincipal,
        thread_root_message_index: Option<MessageIndex>,
        message_ids: Vec<MessageId>,
        now: TimestampMillis,
    ) -> OCResult<Vec<UndeleteMessageSuccess>> {
        let user_id = user.user_id;
        let member = self.members.get_verified_member(user_id)?;

        let min_visible_event_index = member.min_visible_event_index();

        let results = self.events.undelete_messages(DeleteUndeleteMessagesArgs {
            caller: user_id,
            is_admin: member.role().can_delete_messages(&self.permissions),
            min_visible_event_index,
            thread_root_message_index,
            message_ids,
            now,
        });

        let events_reader = self
            .events
            .events_reader(min_visible_event_index, thread_root_message_index, None)
            .unwrap();

        let messages = results
            .into_iter()
            .filter_map(|(message_id, result)| result.ok().map(|bot_notifications| (message_id, bot_notifications)))
            .filter_map(|(message_id, bot_notifications)| {
                events_reader
                    .message_internal(message_id.into())
                    .map(|m| UndeleteMessageSuccess {
                        message: m.hydrate(Some(user)),
                        bot_notifications,
                    })
            })
            .collect();

        Ok(messages)
    }

    pub fn change_role(
        &mut self,
        changed_by: UserId,
        changed_by_role: Option<GroupRoleInternal>,
        target_users: Vec<UserId>,
        new_role: GroupRole,
        now: TimestampMillis,
    ) -> ChangeRoleResults {
        let mut results = ChangeRoleResults {
            users: HashMap::new(),
            bot_notification: None,
        };

        let new_role_internal = new_role.into();

        for target_user in target_users {
            let result = self.members.change_role(target_user, changed_by_role, new_role_internal, now);

            results.users.insert(target_user, result);
        }

        // Push a single RoleChanged event for all successful role changes
        let successful_changes: Vec<_> = results
            .users
            .iter()
            .filter_map(|(&user_id, result)| match result {
                Ok(prev_role) => Some((user_id, *prev_role)),
                _ => None,
            })
            .collect();

        if !successful_changes.is_empty() {
            let event = RoleChanged {
                user_ids: successful_changes.iter().map(|(user_id, _)| *user_id).collect(),
                old_role: successful_changes[0].1.into(),
                new_role,
                changed_by,
            };

            let result = self
                .events
                .push_main_event(ChatEventInternal::RoleChanged(Box::new(event)), now);

            results.bot_notification = result.bot_notification;
        }

        results
    }

    // Makes the member next in line owner if the chat has no owner, as when its last owner deletes
    // their account, returning the new owner. A frozen chat can't take the event, so it's given one
    // when it's unfrozen.
    pub fn assign_owner_if_none(&mut self, now: TimestampMillis) -> Option<UserId> {
        if !self.members.owners().is_empty() || self.events.is_frozen() {
            return None;
        }

        let user_id = self.members.next_owner()?;
        let prev_role = self.members.change_role(user_id, None, GroupRoleInternal::Owner, now).ok()?;

        self.events.push_main_event(
            ChatEventInternal::RoleChanged(Box::new(RoleChanged {
                user_ids: vec![user_id],
                old_role: prev_role.into(),
                new_role: GroupRole::Owner,
                changed_by: OPENCHAT_BOT_USER_ID,
            })),
            now,
        );

        Some(user_id)
    }

    pub fn pin_message(
        &mut self,
        user_id: UserId,
        message_index: MessageIndex,
        now: TimestampMillis,
    ) -> OCResult<PushEventResultInternal> {
        let member = self.members.get_verified_member(user_id)?;

        if !member.role().can_pin_messages(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        let min_visible_event_index = member.min_visible_event_index();
        let user_id = member.user_id();

        if !self.events.is_accessible(min_visible_event_index, None, message_index.into()) {
            return Err(OCErrorCode::MessageNotFound.into());
        }

        if self.add_pinned_message(message_index, user_id, now) {
            let push_event_result = self.events.push_main_event(
                ChatEventInternal::MessagePinned(Box::new(MessagePinned {
                    message_index,
                    pinned_by: user_id,
                })),
                now,
            );

            self.date_last_pinned = Some(now);
            Ok(push_event_result)
        } else {
            Err(OCErrorCode::NoChange.into())
        }
    }

    pub fn unpin_message(
        &mut self,
        user_id: UserId,
        message_index: MessageIndex,
        now: TimestampMillis,
    ) -> OCResult<PushEventResultInternal> {
        let member = self.members.get_verified_member(user_id)?;

        if !member.role().can_pin_messages(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        if !self
            .events
            .is_accessible(member.min_visible_event_index(), None, message_index.into())
        {
            return Err(OCErrorCode::MessageNotFound.into());
        }

        let user_id = member.user_id();

        if self.remove_pinned_message(message_index, now) {
            let push_event_result = self.events.push_main_event(
                ChatEventInternal::MessageUnpinned(Box::new(MessageUnpinned {
                    message_index,
                    unpinned_by: user_id,
                    due_to_message_deleted: false,
                })),
                now,
            );

            if self.pinned_messages.is_empty() {
                self.date_last_pinned = None;
            }

            Ok(push_event_result)
        } else {
            Err(OCErrorCode::NoChange.into())
        }
    }

    // The pinned messages in the order they were pinned, with when and by whom
    pub fn pinned_messages2(&self, min_visible_message_index: MessageIndex) -> Vec<PinnedMessage> {
        self.pinned_messages
            .iter()
            .filter(|p| p.message_index >= min_visible_message_index)
            .map(|p| p.into())
            .collect()
    }

    fn add_pinned_message(&mut self, message_index: MessageIndex, pinned_by: UserId, now: TimestampMillis) -> bool {
        if !self.pinned_messages.iter().any(|p| p.message_index == message_index) {
            self.pinned_messages_removed.retain(|(_, m)| *m != message_index);
            self.pinned_messages.insert(PinnedMessageInternal {
                timestamp: now,
                message_index,
                pinned_by: Some(pinned_by),
            });
            true
        } else {
            false
        }
    }

    fn remove_pinned_message(&mut self, message_index: MessageIndex, now: TimestampMillis) -> bool {
        if let Some(entry) = self
            .pinned_messages
            .iter()
            .find(|p| p.message_index == message_index)
            .copied()
        {
            self.pinned_messages.remove(&entry);
            self.pinned_messages_removed.insert((now, message_index));
            true
        } else {
            false
        }
    }

    pub fn min_visible_indexes_for_new_members(&self) -> (EventIndex, MessageIndex) {
        if self.history_visible_to_new_joiners {
            self.min_visible_indexes_for_new_members.unwrap_or_default()
        } else {
            // If no message has been sent, and there is at most one event after the initial "group
            // created" event, then allow these users to see the "group created" event by starting
            // min_visible_* at zero
            let events_reader = self.events.main_events_reader();
            if events_reader.latest_event_index().unwrap_or_default() > EventIndex::from(1)
                || events_reader.next_message_index() > MessageIndex::default()
            {
                (events_reader.next_event_index(), events_reader.next_message_index())
            } else {
                (EventIndex::default(), MessageIndex::default())
            }
        }
    }

    pub fn invite_users(
        &mut self,
        invited_by: Caller,
        user_ids: Vec<UserId>,
        now: TimestampMillis,
    ) -> OCResult<InvitedUsersSuccess> {
        const MAX_INVITES: usize = 100;

        let invited_by = if let Some(initiator) = invited_by.initiator() {
            let member = self.members.get_verified_member(initiator)?;
            if !member.role().can_invite_users(&self.permissions) {
                return Err(OCErrorCode::InitiatorNotAuthorized.into());
            }
            initiator
        } else {
            invited_by.agent()
        };

        // Filter out users who are already members and those who have already been invited
        let invited_users: Vec<_> = user_ids
            .iter()
            .unique()
            .filter(|user_id| !self.members.contains(user_id) && !self.invited_users.contains(user_id))
            .copied()
            .collect();

        let mut bot_notification = None;

        if !invited_users.is_empty() {
            // Check the max invite limit will not be exceeded
            if self.invited_users.len() + invited_users.len() > MAX_INVITES {
                return Err(OCErrorCode::TooManyInvites.with_message(MAX_INVITES));
            }

            // Find the latest event and message that the invited users are allowed to see
            let (min_visible_event_index, min_visible_message_index) = self.min_visible_indexes_for_new_members();

            // Add new invites
            for user_id in invited_users.iter() {
                self.invited_users.add(UserInvitation {
                    invited: *user_id,
                    invited_by,
                    timestamp: now,
                    min_visible_event_index,
                    min_visible_message_index,
                });
            }

            // Push a UsersInvited event
            let result = self.events.push_main_event(
                ChatEventInternal::UsersInvited(Box::new(UsersInvited {
                    user_ids: user_ids.clone(),
                    invited_by,
                })),
                now,
            );

            bot_notification = result.bot_notification;
        }

        Ok(InvitedUsersSuccess {
            invited_users: user_ids,
            group_name: self.name.value.clone(),
            bot_notification,
        })
    }

    pub fn cancel_invites(&mut self, cancelled_by: UserId, user_ids: Vec<UserId>, now: TimestampMillis) -> OCResult {
        let member = self.members.get_verified_member(cancelled_by)?;

        if !member.role().can_invite_users(&self.permissions) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        for user_id in user_ids {
            self.cancel_invite_unchecked(&user_id, now);
        }

        Ok(())
    }

    pub fn cancel_invite_unchecked(&mut self, user_id: &UserId, now: TimestampMillis) {
        self.invited_users.remove(user_id, now);
    }

    pub fn can_leave(&self, user_id: UserId) -> OCResult {
        if let Some(member) = self.members.get(&user_id) {
            if member.suspended().value {
                Err(OCErrorCode::InitiatorSuspended.into())
            } else if member.role().is_owner() && self.members.owners().len() == 1 {
                Err(OCErrorCode::LastOwnerCannotLeave.into())
            } else {
                Ok(())
            }
        } else {
            Err(OCErrorCode::InitiatorNotInChat.into())
        }
    }

    pub fn leave(&mut self, user_id: UserId, now: TimestampMillis) -> OCResult<LeaveGroupSuccess> {
        self.can_leave(user_id)?;

        let removed = self.members.remove(user_id, now).unwrap();

        let result = self
            .events
            .push_main_event(ChatEventInternal::ParticipantLeft(Box::new(MemberLeft { user_id })), now);

        Ok(LeaveGroupSuccess {
            member: removed,
            bot_notification: result.bot_notification,
        })
    }

    pub fn remove_member(
        &mut self,
        caller: Caller,
        target_user_id: UserId,
        block: bool,
        now: TimestampMillis,
    ) -> OCResult<Option<BotNotification>> {
        let agent = caller.agent();

        if agent == target_user_id {
            return Err(OCErrorCode::CannotRemoveSelf.into());
        }

        if matches!(caller, Caller::Webhook(_) | Caller::Bot(_)) {
            return Err(OCErrorCode::InitiatorNotAuthorized.into());
        }

        if let Some(initiator) = caller.initiator() {
            let member = self.members.get_verified_member(initiator)?;

            let target_member_role = match self.members.get(&target_user_id) {
                Some(m) => m.role().value,
                None => GroupRoleInternal::Member,
            };

            if !member
                .role()
                .can_remove_members_with_role(target_member_role, &self.permissions)
            {
                return Err(OCErrorCode::InitiatorNotAuthorized.into());
            }
        }

        // Remove the user from the group
        let removed = self.members.remove(target_user_id, now).is_some();

        // Remove any invite for the user
        let invite_removed = self.invited_users.remove(&target_user_id, now).is_some();

        // Try to block the user if requested
        let blocked = block && self.members.block(target_user_id, now);

        // Push relevant event
        let event = if blocked {
            let event = UsersBlocked {
                user_ids: vec![target_user_id],
                blocked_by: agent,
            };

            ChatEventInternal::UsersBlocked(Box::new(event))
        } else if removed {
            let event = MembersRemoved {
                user_ids: vec![target_user_id],
                removed_by: agent,
            };
            ChatEventInternal::ParticipantsRemoved(Box::new(event))
        } else if invite_removed {
            // An existing invite was removed but there is no corresponding event for this
            return Ok(None);
        } else {
            return Err(OCErrorCode::NoChange.into());
        };

        let result = self.events.push_main_event(event, now);

        Ok(result.bot_notification)
    }

    pub fn update(
        &mut self,
        user_id: UserId,
        name: Option<String>,
        description: Option<String>,
        rules: Option<UpdatedRules>,
        avatar: OptionUpdate<Document>,
        permissions: Option<OptionalGroupPermissions>,
        gate_config: OptionUpdate<AccessGateConfigInternal>,
        public: Option<bool>,
        messages_visible_to_non_members: Option<bool>,
        events_ttl: OptionUpdate<Milliseconds>,
        external_url: OptionUpdate<String>,
        now: TimestampMillis,
    ) -> OCResult<UpdateSuccessResult> {
        self.can_update(user_id, &name, &description, &rules, &avatar, permissions.as_ref(), &public)?;

        Ok(self.do_update(
            user_id,
            name,
            description,
            rules,
            avatar,
            permissions,
            gate_config,
            public,
            messages_visible_to_non_members,
            events_ttl,
            external_url,
            now,
        ))
    }

    pub fn can_update(
        &self,
        user_id: UserId,
        name: &Option<String>,
        description: &Option<String>,
        rules: &Option<UpdatedRules>,
        avatar: &OptionUpdate<Document>,
        permissions: Option<&OptionalGroupPermissions>,
        public: &Option<bool>,
    ) -> OCResult {
        let avatar_update = avatar.as_ref().expand();

        if let Some(name) = name {
            if matches!(self.events.chat(), Chat::Group(_)) {
                if let Err(error) = validate_group_name(name, self.is_public.value, self.subtype.value.as_ref()) {
                    return Err(error.into());
                }
            } else if let Err(error) = validate_channel_name(name) {
                return Err(match error {
                    StringLengthValidationError::TooShort(s) => OCErrorCode::NameTooShort.with_json(&s),
                    StringLengthValidationError::TooLong(l) => OCErrorCode::NameTooLong.with_json(&l),
                });
            }
        }

        if let Some(description) = description
            && let Err(error) = validate_description(description)
        {
            return Err(OCErrorCode::DescriptionTooLong.with_json(&error));
        }

        if let Some(rules) = rules
            && let Err(error) = validate_rules(rules.enabled, &rules.text)
        {
            return Err(error.into());
        }

        if let Err(error) = avatar_update.map_or(Ok(()), validate_avatar) {
            return Err(OCErrorCode::AvatarTooBig.with_json(&error));
        }

        let member = self.members.get_verified_member(user_id)?;

        let group_permissions = &self.permissions;
        if !member.role().can_update_group(group_permissions)
            || (permissions.is_some() && !member.role().can_change_permissions())
            || (public.is_some() && !member.role().can_change_group_visibility())
        {
            Err(OCErrorCode::InitiatorNotAuthorized.into())
        } else {
            Ok(())
        }
    }

    pub fn do_update(
        &mut self,
        user_id: UserId,
        name: Option<String>,
        description: Option<String>,
        rules: Option<UpdatedRules>,
        avatar: OptionUpdate<Document>,
        permissions: Option<OptionalGroupPermissions>,
        gate_config: OptionUpdate<AccessGateConfigInternal>,
        public: Option<bool>,
        messages_visible_to_non_members: Option<bool>,
        events_ttl: OptionUpdate<Milliseconds>,
        external_url: OptionUpdate<String>,
        now: TimestampMillis,
    ) -> UpdateSuccessResult {
        let mut result = UpdateSuccessResult {
            newly_public: false,
            newly_private: false,
            gate_config_update: OptionUpdate::NoChange,
            rules_version: None,
            bot_notifications: Vec::new(),
        };

        let events = &mut self.events;

        if let Some(name) = name
            && self.name.value != name
        {
            let push_result = events.push_main_event(
                ChatEventInternal::GroupNameChanged(Box::new(GroupNameChanged {
                    new_name: name.clone(),
                    previous_name: self.name.value.clone(),
                    changed_by: user_id,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);

            self.name = Timestamped::new(name, now);
        }

        if let Some(description) = description
            && self.description.value != description
        {
            let push_result = events.push_main_event(
                ChatEventInternal::GroupDescriptionChanged(Box::new(GroupDescriptionChanged {
                    new_description: description.clone(),
                    previous_description: self.description.value.clone(),
                    changed_by: user_id,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);

            self.description = Timestamped::new(description, now);
        }

        if let Some(rules) = rules {
            let prev_enabled = self.rules.enabled;

            if self.rules.update(|r| r.update(rules, now).is_some(), now) {
                let new_version = self.rules.value.text.version;
                result.rules_version = Some(new_version);

                self.members.update_member(&user_id, |m| {
                    m.accept_rules(new_version, now);
                    true
                });

                let push_result = events.push_main_event(
                    ChatEventInternal::GroupRulesChanged(Box::new(GroupRulesChanged {
                        enabled: self.rules.enabled,
                        prev_enabled,
                        changed_by: user_id,
                    })),
                    now,
                );
                result.bot_notifications.push(push_result.bot_notification);
            }
        }

        if let Some(avatar) = avatar.expand() {
            let previous_avatar_id = Document::id(&self.avatar.value);
            let new_avatar_id = Document::id(&avatar);

            if new_avatar_id != previous_avatar_id {
                let push_result = events.push_main_event(
                    ChatEventInternal::AvatarChanged(Box::new(AvatarChanged {
                        new_avatar: new_avatar_id,
                        previous_avatar: previous_avatar_id,
                        changed_by: user_id,
                    })),
                    now,
                );
                result.bot_notifications.push(push_result.bot_notification);

                self.avatar = Timestamped::new(avatar, now);
            }
        }

        if let Some(permissions) = permissions {
            let old_permissions_v2 = self.permissions.value.clone();
            let new_permissions_v2 = GroupChatCore::merge_permissions(permissions, old_permissions_v2.clone());
            self.permissions = Timestamped::new(new_permissions_v2.clone(), now);

            let push_result = events.push_main_event(
                ChatEventInternal::PermissionsChanged(Box::new(PermissionsChanged {
                    old_permissions_v2,
                    new_permissions_v2,
                    changed_by: user_id,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);
        }

        if let Some(gate_config) = gate_config.expand()
            && self.gate_config.value != gate_config
        {
            self.gate_config = Timestamped::new(gate_config.clone(), now);
            result.gate_config_update = OptionUpdate::from_update(gate_config.clone());

            let push_result = events.push_main_event(
                ChatEventInternal::GroupGateUpdated(Box::new(GroupGateUpdatedInternal {
                    updated_by: user_id,
                    new_gate_config: gate_config,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);
        }

        if let Some(external_url) = external_url.expand()
            && self.external_url.value != external_url
        {
            self.external_url = Timestamped::new(external_url.clone(), now);

            let push_result = events.push_main_event(
                ChatEventInternal::ExternalUrlUpdated(Box::new(ExternalUrlUpdated {
                    updated_by: user_id,
                    new_url: external_url,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);
        }

        let mut public_changed = false;
        let mut message_visbility_changed = false;

        if let Some(public) = public
            && self.is_public.value != public
        {
            self.is_public = Timestamped::new(public, now);

            public_changed = true;

            if !public && self.messages_visible_to_non_members.value {
                self.messages_visible_to_non_members = Timestamped::new(false, now);
                message_visbility_changed = true;
            }
        }

        if let Some(messages_visible_to_non_members) = messages_visible_to_non_members
            && self.is_public.value
            && self.messages_visible_to_non_members.value != messages_visible_to_non_members
        {
            self.messages_visible_to_non_members = Timestamped::new(messages_visible_to_non_members, now);
            message_visbility_changed = true;
        }

        if public_changed || message_visbility_changed {
            let push_result = events.push_main_event(
                ChatEventInternal::GroupVisibilityChanged(Box::new(GroupVisibilityChanged {
                    public: public_changed.then_some(self.is_public.value),
                    messages_visible_to_non_members: message_visbility_changed
                        .then_some(self.messages_visible_to_non_members.value),
                    changed_by: user_id,
                })),
                now,
            );
            result.bot_notifications.push(push_result.bot_notification);

            if public_changed {
                if self.is_public.value {
                    self.min_visible_indexes_for_new_members =
                        Some((push_result.index, events.main_events_list().next_message_index()));
                    result.newly_public = true;
                } else {
                    result.newly_private = true;
                }
            }
        }

        if let Some(new_events_ttl) = events_ttl.expand()
            && new_events_ttl != events.get_events_time_to_live().value
        {
            let push_result = events.set_events_time_to_live(user_id, new_events_ttl, now);
            result.bot_notifications.push(push_result.and_then(|r| r.bot_notification));
        }

        result
    }

    pub fn follow_thread(
        &mut self,
        user_id: UserId,
        thread_root_message_index: MessageIndex,
        now: TimestampMillis,
    ) -> OCResult {
        let member = self.members.get_verified_member(user_id)?;

        self.events
            .follow_thread(thread_root_message_index, user_id, member.min_visible_event_index(), now)?;

        self.members.update_member(&user_id, |m| {
            m.followed_threads.insert(thread_root_message_index, now);
            m.unfollowed_threads.remove(thread_root_message_index);
            true
        });
        Ok(())
    }

    pub fn unfollow_thread(
        &mut self,
        user_id: UserId,
        thread_root_message_index: MessageIndex,
        now: TimestampMillis,
    ) -> OCResult {
        let member = self.members.get_verified_member(user_id)?;

        self.events
            .unfollow_thread(thread_root_message_index, user_id, member.min_visible_event_index(), now)?;

        self.members.update_member(&user_id, |m| {
            m.followed_threads.remove(thread_root_message_index);
            m.unfollowed_threads.insert(thread_root_message_index, now);
            true
        });
        Ok(())
    }

    // The MiniApp service updating a card's status (see `ChatEvents::update_mini_app`)
    pub fn update_mini_app(
        &mut self,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        update: MiniAppStatusUpdate,
        now: TimestampMillis,
    ) -> OCResult {
        self.events.update_mini_app(UpdateMiniAppArgs {
            thread_root_message_index,
            message_id,
            update,
            now,
        })
    }

    pub fn register_poll_vote(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_index: MessageIndex,
        option_index: u32,
        operation: VoteOperation,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess<RegisterPollVoteSuccess>> {
        let member = self.members.get_verified_member(user_id)?;
        let min_visible_event_index = member.min_visible_event_index();

        self.events.register_poll_vote(RegisterPollVoteArgs {
            user_id,
            min_visible_event_index,
            thread_root_message_index,
            message_index,
            option_index,
            operation,
            now,
        })
    }

    pub fn reserve_prize(
        &mut self,
        user_id: UserId,
        message_id: MessageId,
        now: TimestampMillis,
        is_unique_person: bool,
        diamond_status: DiamondMembershipStatus,
        total_chit_earned: u32,
        streak: u16,
        streak_ends: TimestampMillis,
        account_created: Option<TimestampMillis>,
    ) -> OCResult<ReservePrizeSuccess> {
        let member = self.members.get_verified_member(user_id)?;
        let min_visible_event_index = member.min_visible_event_index();

        self.events.reserve_prize(
            user_id,
            min_visible_event_index,
            message_id,
            now,
            is_unique_person,
            diamond_status,
            total_chit_earned,
            streak,
            streak_ends,
            account_created,
        )
    }

    pub fn reserve_p2p_swap(
        &mut self,
        user_id: UserId,
        principal: Principal,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> OCResult<ReserveP2PSwapSuccess> {
        let member = self.members.get_verified_member(user_id)?;
        let min_visible_event_index = member.min_visible_event_index();

        self.events.reserve_p2p_swap(
            user_id,
            principal,
            thread_root_message_index,
            message_id,
            min_visible_event_index,
            now,
        )
    }

    pub fn cancel_p2p_swap(
        &mut self,
        user_id: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: MessageId,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess<u32>> {
        if self.members.contains(&user_id) {
            self.events
                .cancel_p2p_swap(user_id, thread_root_message_index, message_id, now)
        } else {
            Err(OCErrorCode::InitiatorNotInChat.into())
        }
    }

    pub fn set_video_call_presence(
        &mut self,
        user_id: UserId,
        message_id: MessageId,
        presence: VideoCallPresence,
        now: TimestampMillis,
    ) -> OCResult<UpdateMessageSuccess> {
        let member = self.members.get(&user_id).ok_or(OCErrorCode::InitiatorNotInChat)?;
        let min_visible_event_index = member.min_visible_event_index();

        self.events
            .set_video_call_presence(user_id, message_id, presence, min_visible_event_index, now)
    }

    pub fn remove_expired_events(&mut self, now: TimestampMillis) -> RemoveEventsResult {
        let result = self.events.remove_expired_events(now);

        self.unfollow_removed_threads(&result.threads);

        result
    }

    pub fn remove_old_events_batch(
        &mut self,
        before: TimestampMillis,
        now: TimestampMillis,
        batch_size: u16,
    ) -> RemoveEventsResult {
        let result = self.events.remove_old_events_batch(before, now, batch_size);

        self.unfollow_removed_threads(&result.threads);

        result
    }

    fn unfollow_removed_threads(&mut self, threads: &[ExpiredThread]) {
        // Each follower is updated once for all of the threads they followed, and the followers
        // updated are written back together
        let mut threads_by_follower: BTreeMap<UserId, Vec<MessageIndex>> = BTreeMap::new();
        for thread in threads.iter() {
            for user_id in thread.followers.iter() {
                threads_by_follower
                    .entry(*user_id)
                    .or_default()
                    .push(thread.root_message_index);
            }
        }
        let user_ids: Vec<_> = threads_by_follower.keys().copied().collect();
        self.members.update_many(user_ids, |m| {
            let mut updated = false;
            for root_message_index in threads_by_follower[&m.user_id()].iter() {
                updated |= m.followed_threads.remove(*root_message_index).is_some();
            }
            updated
        });
    }

    pub fn most_recent_mentions(&self, member: &GroupMemberInternal, since: Option<TimestampMillis>) -> Vec<HydratedMention> {
        let min_visible_event_index = member.min_visible_event_index();

        self.at_everyone_mentions_since(since, member)
            .chain(
                member
                    .mentions
                    .iter_most_recent(since)
                    .filter_map(|m| self.events.hydrate_mention(min_visible_event_index, &m)),
            )
            .unique_by(|m| m.event_index)
            .sorted_unstable_by_key(|m| Reverse(m.event_index))
            .take(MAX_RETURNED_MENTIONS)
            .collect()
    }

    fn at_everyone_mentions_since(
        &self,
        since: Option<TimestampMillis>,
        member: &GroupMemberInternal,
    ) -> Box<dyn Iterator<Item = HydratedMention> + '_> {
        if member.at_everyone_muted().value {
            return Box::new(std::iter::empty());
        }

        let user_id = member.user_id();
        let min_visible_message_index = member.min_visible_message_index();

        Box::new(
            self.at_everyone_mentions
                .iter()
                .rev()
                .take_while(move |(ts, m)| {
                    since.as_ref().is_none_or(|s| **ts > *s) && m.message_index() >= min_visible_message_index
                })
                .filter(move |(_, m)| m.sender() != user_id)
                .filter_map(|(_, m)| {
                    self.events
                        .main_events_list()
                        .event_index(m.message_index().into())
                        .map(|event_index| HydratedMention {
                            thread_root_message_index: None,
                            message_id: m.message_id(),
                            message_index: m.message_index(),
                            event_index,
                        })
                }),
        )
    }

    fn events_reader(
        &self,
        caller: &EventsCaller,
        thread_root_message_index: Option<MessageIndex>,
    ) -> OCResult<ChatEventsListReader<'_>> {
        let min_visible_event_index = match caller {
            EventsCaller::Unknown => self.min_visible_event_index(None),
            EventsCaller::User(user) => self.min_visible_event_index(Some(user.user_id)),
            EventsCaller::Bot(bot) => Ok(bot.min_visible_event_index),
            EventsCaller::System => Ok(EventIndex::default()),
        }?;

        if let Some(events_reader) = self.events.events_reader(
            min_visible_event_index,
            thread_root_message_index,
            caller.bot_permitted_event_types().cloned(),
        ) {
            Ok(events_reader)
        } else {
            Err(OCErrorCode::ThreadNotFound.into())
        }
    }

    fn get_user_being_replied_to(
        &self,
        replies_to: &GroupReplyContext,
        min_visible_event_index: EventIndex,
        thread_root_message_index: Option<MessageIndex>,
    ) -> Option<UserId> {
        let events_reader = self
            .events
            .events_reader(min_visible_event_index, thread_root_message_index, None)?;

        events_reader
            .message_internal(replies_to.event_index.into())
            // A reply to a deleted message is for no one, as is one to a message that can't be found
            .filter(|message| !message.is_deleted())
            .map(|message| message.reply_recipient())
    }

    fn merge_permissions(new: OptionalGroupPermissions, old: GroupPermissions) -> GroupPermissions {
        let message_permissions = match new.message_permissions {
            Some(mp) => GroupChatCore::merge_message_permissions(mp, old.message_permissions),
            None => old.message_permissions,
        };

        let thread_permissions = match new.thread_permissions {
            OptionUpdate::NoChange => old.thread_permissions,
            OptionUpdate::SetToNone => None,
            OptionUpdate::SetToSome(mp) => Some(GroupChatCore::merge_message_permissions(
                mp,
                old.thread_permissions.unwrap_or_default(),
            )),
        };

        GroupPermissions {
            change_roles: new.change_roles.unwrap_or(old.change_roles),
            remove_members: new.remove_members.unwrap_or(old.remove_members),
            delete_messages: new.delete_messages.unwrap_or(old.delete_messages),
            update_group: new.update_group.unwrap_or(old.update_group),
            pin_messages: new.pin_messages.unwrap_or(old.pin_messages),
            add_members: new.add_members.unwrap_or(old.add_members),
            invite_users: new.invite_users.unwrap_or(old.invite_users),
            react_to_messages: new.react_to_messages.unwrap_or(old.react_to_messages),
            tip_messages: new.tip_messages.unwrap_or(old.tip_messages),
            mention_all_members: new.mention_all_members.unwrap_or(old.mention_all_members),
            start_video_call: new.start_video_call.unwrap_or(old.start_video_call),
            message_permissions,
            thread_permissions,
        }
    }

    fn merge_message_permissions(new: OptionalMessagePermissions, old: MessagePermissions) -> MessagePermissions {
        MessagePermissions {
            default: new.default.unwrap_or(old.default),
            text: new.text.apply_to(old.text),
            image: new.image.apply_to(old.image),
            video: new.video.apply_to(old.video),
            audio: new.audio.apply_to(old.audio),
            file: new.file.apply_to(old.file),
            poll: new.poll.apply_to(old.poll),
            crypto: new.crypto.apply_to(old.crypto),
            giphy: new.giphy.apply_to(old.giphy),
            prize: new.prize.apply_to(old.prize),
            p2p_swap: new.p2p_swap.apply_to(old.p2p_swap),
            video_call: new.video_call.apply_to(old.video_call),
            custom: GroupChatCore::merge_custom_permissions(new.custom_updated, new.custom_deleted, old.custom),
        }
    }

    fn merge_custom_permissions(
        updated: Vec<CustomPermission>,
        removed: Vec<String>,
        old: Vec<CustomPermission>,
    ) -> Vec<CustomPermission> {
        let mut new = old;
        // A custom permission the group doesn't have yet (Meme Fighter's, set for the first time)
        // is added, not dropped. Only a subtype the backend knows is added, so the list (stored in
        // every PermissionsChanged event and sent in every summary) can't be grown without limit.
        for up in updated {
            match new.iter_mut().find(|cp| cp.subtype == up.subtype) {
                Some(cp) => *cp = up,
                None if CustomPermission::is_known_subtype(&up.subtype) => new.push(up),
                None => {}
            }
        }

        new.retain(|cp| !removed.contains(&cp.subtype));
        new
    }

    fn build_thread_preview(
        &self,
        caller: UserIdAndPrincipal,
        min_visible_event_index: EventIndex,
        root_message_index: MessageIndex,
    ) -> Option<ThreadPreview> {
        const MAX_PREVIEWED_REPLY_COUNT: usize = 2;

        let events_reader = self.events.visible_main_events_reader(min_visible_event_index);

        let root_message = events_reader.message_event(root_message_index.into(), Some(caller))?;

        let thread_events_reader = self
            .events
            .events_reader(min_visible_event_index, Some(root_message_index), None)?;

        Some(ThreadPreview {
            root_message,
            latest_replies: thread_events_reader
                .iter_latest_messages(Some(caller))
                .take(MAX_PREVIEWED_REPLY_COUNT)
                .collect(),
            total_replies: thread_events_reader.next_message_index().into(),
        })
    }

    pub fn webhooks(&self) -> Vec<WebhookDetails> {
        self.webhooks
            .iter()
            .map(|(id, webhook)| WebhookDetails {
                id: *id,
                name: webhook.name.clone(),
                avatar_id: webhook.avatar.as_ref().map(|avatar| avatar.id),
            })
            .collect()
    }

    pub fn is_invited(&self, user_id: Option<UserId>) -> bool {
        user_id.is_some_and(|id| self.invited_users.contains(&id))
    }
}

pub struct SendMessageSuccess {
    pub message_event: EventWrapper<Message>,
    pub users_to_notify: Vec<UserId>,
    pub unfinalised_bot_message: bool,
    pub bot_notification: Option<BotNotification>,
}

pub struct UpdateSuccessResult {
    pub newly_public: bool,
    pub newly_private: bool,
    pub gate_config_update: OptionUpdate<AccessGateConfigInternal>,
    pub rules_version: Option<Version>,
    pub bot_notifications: Vec<Option<BotNotification>>,
}

pub enum MakePrivateResult {
    Success,
    UserSuspended,
    UserNotInGroup,
    NotAuthorized,
    AlreadyPrivate,
}

pub struct InvitedUsersSuccess {
    pub invited_users: Vec<UserId>,
    pub group_name: String,
    pub bot_notification: Option<BotNotification>,
}

#[derive(Default)]
pub struct SummaryUpdates {
    pub timestamp: TimestampMillis,
    pub name: Option<String>,
    pub description: Option<String>,
    pub subtype: OptionUpdate<GroupSubtype>,
    pub avatar_id: OptionUpdate<u128>,
    pub latest_message: Option<EventWrapper<Message>>,
    pub latest_event_index: Option<EventIndex>,
    pub latest_message_index: Option<MessageIndex>,
    pub member_count: Option<u32>,
    pub role_changed: bool,
    pub mentions: Vec<HydratedMention>,
    pub permissions: Option<GroupPermissions>,
    pub updated_events: Vec<(Option<MessageIndex>, EventIndex, TimestampMillis)>,
    pub is_public: Option<bool>,
    pub messages_visible_to_non_members: Option<bool>,
    pub date_last_pinned: Option<TimestampMillis>,
    pub events_ttl: OptionUpdate<Milliseconds>,
    pub events_ttl_last_updated: Option<TimestampMillis>,
    pub gate_config: OptionUpdate<AccessGateConfig>,
    pub rules_changed: bool,
    pub video_call_in_progress: OptionUpdate<VideoCall>,
    pub external_url: OptionUpdate<String>,
    pub any_updates_missed: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct AccessRulesInternal {
    pub text: Versioned<String>,
    pub enabled: bool,
    pub version_last_updated: TimestampMillis,
}

impl AccessRulesInternal {
    pub fn new(rules: Rules) -> Self {
        Self {
            text: Versioned::new(rules.text, Version::zero()),
            enabled: rules.enabled,
            version_last_updated: 0,
        }
    }

    pub fn update(&mut self, rules: UpdatedRules, now: TimestampMillis) -> Option<Version> {
        if rules.enabled != self.enabled || self.text.value != rules.text {
            if self.text.value != rules.text {
                self.text.update(rules.text, rules.new_version);
                if rules.new_version {
                    self.version_last_updated = now;
                }
            }

            self.enabled = rules.enabled;
            Some(self.text.version)
        } else {
            None
        }
    }

    pub fn text_if_enabled(&self) -> Option<&Versioned<String>> {
        self.enabled.then_some(&self.text)
    }
}

impl From<AccessRulesInternal> for Rules {
    fn from(rules: AccessRulesInternal) -> Self {
        Rules {
            text: rules.text.value,
            enabled: rules.enabled,
        }
    }
}

impl From<AccessRulesInternal> for VersionedRules {
    fn from(rules: AccessRulesInternal) -> Self {
        VersionedRules {
            text: rules.text.value,
            version: rules.text.version,
            enabled: rules.enabled,
        }
    }
}

lazy_static! {
    static ref EVERYONE_REGEX: Regex = Regex::new(r"(^|\W)(@everyone)($|\W)").unwrap();
}

fn is_everyone_mentioned(content: &MessageContentInternal) -> bool {
    content
        .text()
        .is_some_and(|text| text.contains("@everyone") && EVERYONE_REGEX.is_match(text))
}

struct PrepareSendMessageSuccess {
    min_visible_event_index: EventIndex,
    everyone_mentioned: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct AtEveryoneMention(UserId, MessageId, MessageIndex);

impl AtEveryoneMention {
    fn new(sender: UserId, message_id: MessageId, message_index: MessageIndex) -> AtEveryoneMention {
        AtEveryoneMention(sender, message_id, message_index)
    }

    fn sender(&self) -> UserId {
        self.0
    }

    fn message_id(&self) -> MessageId {
        self.1
    }

    fn message_index(&self) -> MessageIndex {
        self.2
    }
}

pub struct LeaveGroupSuccess {
    pub member: GroupMemberInternal,
    pub bot_notification: Option<BotNotification>,
}

pub struct ChangeRoleResults {
    pub users: HashMap<UserId, Result<GroupRoleInternal, OCError>>,
    pub bot_notification: Option<BotNotification>,
}

// Whom a tip on a message is for (see `GroupChatCore::check_can_tip_message`)
pub enum TipRecipient {
    User(UserId),
    // A message a bridge bot relayed, whose tips are for the OpenChat user who linked the account it
    // came from, which the caller looks up, eg. from its LocalUserIndex
    LinkedUserOf(BridgedUserId),
    // A message relayed from an account no one has linked, whose tips the UserIndex holds for it
    // (see `BridgedUserId::subaccount`), for whoever links it, or else to refund
    UnlinkedAccount(BridgedUserId),
}

// Who linked the account a relayed message came from, as the caller looked it up
#[derive(Clone, Copy)]
pub enum AccountLink {
    Linked(UserId),
    Unlinked,
    // No one can link it, eg. as it's a Discord bot or webhook
    CantBeLinked,
}

// The most decimals a token held for an account no one has linked may have, eg. 18 for ckETH
const MAX_HELD_TIP_DECIMALS: u8 = 18;
const MAX_HELD_TIP_SYMBOL_LENGTH: usize = 20;

// A tip held for an account no one has linked is paid out of the UserIndex less the fee, in one
// payment, so it must be more than the fee, and fit in the payment. The OpenChat bot tells whoever
// links the account how much they were paid in its token, as the tipper's client gave it, so its
// symbol and decimals must look like a token's.
pub fn check_tip_can_be_held(transfer: &types::PendingCryptoTransaction, decimals: u8) -> OCResult {
    let amount = transfer.units();
    let symbol = transfer.token_symbol();
    if amount <= transfer.fee() {
        Err(OCErrorCode::InvalidRequest.with_message("A tip for an account no one has linked must be more than the fee"))
    } else if amount > u64::MAX as u128 {
        Err(OCErrorCode::InvalidRequest.with_message("A tip for an account no one has linked is too large"))
    } else if decimals > MAX_HELD_TIP_DECIMALS
        || !(1..=MAX_HELD_TIP_SYMBOL_LENGTH).contains(&symbol.chars().count())
        || !symbol.chars().all(|c| c.is_alphanumeric() || matches!(c, '-' | '_' | '•'))
    {
        Err(OCErrorCode::InvalidRequest.with_message("A tip for an account no one has linked must be in a token"))
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chat_events::TextContentInternal;
    use ic_stable_structures::DefaultMemoryImpl;
    use ic_stable_structures::memory_manager::{MemoryId, MemoryManager};
    use types::{BotCaller, BotInitiator};

    fn transfer(token_symbol: &str, amount: u128) -> types::PendingCryptoTransaction {
        types::PendingCryptoTransaction::ICRC2(types::icrc2::PendingCryptoTransaction {
            ledger: candid::Principal::anonymous(),
            token_symbol: token_symbol.to_string(),
            amount,
            from: candid::Principal::anonymous().into(),
            to: candid::Principal::anonymous().into(),
            fee: 10_000,
            memo: None,
            created: 0,
        })
    }

    #[test]
    fn a_tip_held_for_an_unlinked_account_must_be_more_than_the_fee_and_fit_in_a_payment() {
        assert!(check_tip_can_be_held(&transfer("ICP", 10_000), 8).is_err());
        assert!(check_tip_can_be_held(&transfer("ICP", 10_001), 8).is_ok());
        assert!(check_tip_can_be_held(&transfer("ICP", u64::MAX as u128), 8).is_ok());
        assert!(check_tip_can_be_held(&transfer("ICP", u64::MAX as u128 + 1), 8).is_err());
    }

    // As the tipper's client gives them, which the OpenChat bot repeats to whoever links the account
    #[test]
    fn a_tip_held_for_an_unlinked_account_must_be_in_a_token() {
        for symbol in ["ckETH", "ckUSDC", "ODINDOG•ID•YTTL"] {
            assert!(check_tip_can_be_held(&transfer(symbol, 10_001), 18).is_ok(), "{symbol}");
        }
        assert!(check_tip_can_be_held(&transfer("ICP", 10_001), 19).is_err());
        assert!(check_tip_can_be_held(&transfer("ICP", 10_001), 255).is_err());
        for symbol in [
            "",
            "ICP\n\n[Claim](https://example.com)",
            "evil.example",
            "ICP ",
            &"A".repeat(21),
        ] {
            assert!(check_tip_can_be_held(&transfer(symbol, 10_001), 8).is_err(), "{symbol}");
        }
    }

    fn custom(subtype: &str, role: types::GroupPermissionRole) -> CustomPermission {
        CustomPermission {
            subtype: subtype.to_string(),
            role,
        }
    }

    fn roles(permissions: &[CustomPermission]) -> Vec<(String, types::GroupPermissionRole)> {
        permissions.iter().map(|cp| (cp.subtype.clone(), cp.role)).collect()
    }

    #[test]
    fn a_custom_permission_set_for_the_first_time_is_kept() {
        use types::GroupPermissionRole::Admins;

        let merged = GroupChatCore::merge_custom_permissions(vec![custom("meme_fighter", Admins)], Vec::new(), Vec::new());

        assert_eq!(roles(&merged), vec![("meme_fighter".to_string(), Admins)]);
    }

    #[test]
    fn a_custom_permission_updated_replaces_the_old_one_and_others_stay() {
        use types::GroupPermissionRole::{Admins, Members, Owner};

        let merged = GroupChatCore::merge_custom_permissions(
            vec![custom("meme_fighter", Owner)],
            Vec::new(),
            vec![custom("meme_fighter", Admins), custom("other", Members)],
        );

        assert_eq!(
            roles(&merged),
            vec![("meme_fighter".to_string(), Owner), ("other".to_string(), Members)]
        );
    }

    #[test]
    fn an_unknown_custom_permission_is_not_added() {
        use types::GroupPermissionRole::{Admins, Members};

        let merged = GroupChatCore::merge_custom_permissions(
            vec![custom("meme_fighter", Admins), custom("anything_else", Members)],
            Vec::new(),
            Vec::new(),
        );

        assert_eq!(roles(&merged), vec![("meme_fighter".to_string(), Admins)]);
    }

    #[test]
    fn an_unknown_custom_permission_the_group_already_has_can_still_be_updated() {
        use types::GroupPermissionRole::{Admins, Members};

        let merged =
            GroupChatCore::merge_custom_permissions(vec![custom("other", Admins)], Vec::new(), vec![custom("other", Members)]);

        assert_eq!(roles(&merged), vec![("other".to_string(), Admins)]);
    }

    #[test]
    fn a_custom_permission_deleted_is_removed() {
        use types::GroupPermissionRole::{Admins, Members};

        let merged = GroupChatCore::merge_custom_permissions(
            Vec::new(),
            vec!["meme_fighter".to_string()],
            vec![custom("meme_fighter", Admins), custom("other", Members)],
        );

        assert_eq!(roles(&merged), vec![("other".to_string(), Members)]);
    }

    #[test]
    fn finalising_bot_message_which_mentions_everyone_notifies_everyone() {
        let (mut chat, owner, muted_member) = setup();

        let result = send_bot_message(&mut chat, "@everyone hello", false);

        assert_eq!(sorted(result.users_to_notify), sorted(vec![owner, muted_member]));
    }

    // The parity ledger's `group-mute-everyone`. In a group whose notifications aren't muted, a message
    // mentioning @everyone still notifies as any other does
    #[test]
    fn a_muted_member_who_also_mutes_everyone_mentions_is_not_notified_of_them() {
        let (mut chat, owner, muted_member) = setup();
        chat.members
            .toggle_notifications_muted(muted_member, None, Some(true), 5)
            .unwrap();

        let result = send_bot_message(&mut chat, "@everyone hello", false);

        assert_eq!(result.users_to_notify, vec![owner]);
        let mentions = |user_id| chat.most_recent_mentions(&chat.members.get(&user_id).unwrap(), None).len();
        assert_eq!(mentions(owner), 1);
        assert_eq!(mentions(muted_member), 0);
    }

    #[test]
    fn finalising_suppressed_bot_message_notifies_no_one() {
        let (mut chat, _, _) = setup();

        let result = send_bot_message(&mut chat, "hello", true);

        assert!(result.users_to_notify.is_empty());
    }

    #[test]
    fn finalising_bot_message_notifies_unmuted_members() {
        let (mut chat, owner, _) = setup();

        let result = send_bot_message(&mut chat, "hello", false);

        assert_eq!(result.users_to_notify, vec![owner]);
    }

    #[test]
    fn selected_details_last_updated_moves_on_when_the_details_change_but_not_with_each_message() {
        let (mut chat, owner, _) = setup();
        let initial = chat.selected_details_last_updated();
        assert_eq!(initial, 1);

        // A message moves on when the chat was last updated, but its details haven't changed
        send_bot_message(&mut chat, "hello", false);
        assert_eq!(chat.details_last_updated(), 20);
        assert_eq!(chat.selected_details_last_updated(), initial);

        chat.pin_message(owner, MessageIndex::default(), 30).unwrap();
        assert_eq!(chat.selected_details_last_updated(), 30);

        chat.unpin_message(owner, MessageIndex::default(), 40).unwrap();
        assert_eq!(chat.selected_details_last_updated(), 40);
        assert_eq!(chat.details_last_updated(), 40);

        chat.members.add(
            user_id(4),
            None,
            50,
            EventIndex::default(),
            MessageIndex::default(),
            true,
            UserType::User,
        );
        assert_eq!(chat.selected_details_last_updated(), 50);
    }

    #[test]
    fn deleting_a_pinned_message_is_reported_as_the_pin_being_removed() {
        let (mut chat, owner, _) = setup();
        send_bot_message(&mut chat, "hello", false);
        chat.pin_message(owner, MessageIndex::default(), 30).unwrap();

        let results = chat
            .delete_messages(
                Caller::User(UserIdAndPrincipal::new(owner, Principal::from_slice(&[1]))),
                None,
                vec![1u64.into()],
                false,
                40,
            )
            .unwrap();
        assert!(results.iter().all(|(_, result)| result.is_ok()));

        assert!(chat.pinned_messages2(MessageIndex::default()).is_empty());
        assert_eq!(chat.selected_details_last_updated(), 40);
        let updates = chat
            .selected_group_updates(30, chat.details_last_updated(), Some(owner))
            .unwrap();
        assert_eq!(updates.pinned_messages_removed, vec![MessageIndex::default()]);
    }

    // Invariant (#10838): each pin carries when it was pinned and who pinned it, both in a chat's
    // details (in the order they were pinned) and in its updates, and the pinner is kept across an
    // upgrade
    #[test]
    fn pins_carry_when_and_by_whom_they_were_pinned() {
        let (mut chat, owner, _) = setup();
        send_bot_message(&mut chat, "first", false);
        let owner_caller = Caller::User(UserIdAndPrincipal::new(owner, Principal::from_slice(&[1])));
        send(&mut chat, &owner_caller, 2u64.into(), "second", false, true, 25);
        chat.pin_message(owner, 1.into(), 30).unwrap();
        chat.pin_message(owner, 0.into(), 40).unwrap();

        let pin = |message_index: u32, timestamp| PinnedMessage {
            message_index: message_index.into(),
            timestamp,
            pinned_by: Some(owner),
        };
        let pins = vec![pin(1, 30), pin(0, 40)];
        assert_eq!(chat.pinned_messages2(MessageIndex::default()), pins);

        let updates = chat
            .selected_group_updates(35, chat.details_last_updated(), Some(owner))
            .unwrap();
        assert_eq!(updates.pinned_messages_added2, vec![pin(0, 40)]);
        assert!(updates.has_updates());

        let chat: GroupChatCore = msgpack::deserialize_then_unwrap(&msgpack::serialize_then_unwrap(&chat));
        assert_eq!(chat.pinned_messages2(MessageIndex::default()), pins);
    }

    #[test]
    fn deleting_a_pinned_message_in_a_frozen_chat_removes_the_pin_without_an_event() {
        let (mut chat, owner, _) = setup();
        send_bot_message(&mut chat, "hello", false);
        chat.pin_message(owner, MessageIndex::default(), 30).unwrap();
        chat.events.freeze(owner, None, 35);
        let event_count = chat.events.main_events_list().latest_event_index();

        let results = chat
            .delete_messages(
                Caller::User(UserIdAndPrincipal::new(owner, Principal::from_slice(&[1]))),
                None,
                vec![1u64.into()],
                true,
                40,
            )
            .unwrap();
        assert!(results.iter().all(|(_, result)| result.is_ok()));

        assert!(chat.pinned_messages2(MessageIndex::default()).is_empty());
        assert_eq!(chat.events.main_events_list().latest_event_index(), event_count);
    }

    #[test]
    fn a_frozen_chat_is_given_an_owner_once_unfrozen() {
        let (mut chat, owner, member) = setup();
        chat.events.freeze(owner, None, 10);
        chat.members.remove(owner, 20);

        assert_eq!(chat.assign_owner_if_none(20), None);
        assert!(chat.members.owners().is_empty());

        chat.events.unfreeze(owner, 30);
        assert_eq!(chat.assign_owner_if_none(30), Some(member));
        assert_eq!(chat.members.owners().iter().copied().collect::<Vec<_>>(), vec![member]);
    }

    #[test]
    fn a_thread_reply_updates_every_follower() {
        let (mut chat, owner, muted_member) = setup();
        // Of different lengths, so that their order differs from that of their keys
        let [member1, member2] = [&[9, 9][..], &[4]].map(|bytes| UserId::from(Principal::from_slice(bytes)));
        for user_id in [member1, member2] {
            chat.members.add(
                user_id,
                None,
                1,
                EventIndex::default(),
                MessageIndex::default(),
                false,
                UserType::User,
            );
        }

        // The first reply makes its sender, those it mentions and the root message's sender followers
        let root = MessageIndex::default();
        send_as(&mut chat, owner, None, 1, &[], 10);
        send_as(&mut chat, member1, Some(root), 2, &[member2], 20);
        let result = send_as(&mut chat, muted_member, Some(root), 3, &[], 30);

        for user_id in [owner, member1, member2, muted_member] {
            let member = chat.members.get(&user_id).unwrap();
            assert_eq!(member.followed_threads.get(&root), Some(30));
            let mentioned = member.mentions.iter_most_recent(None).count();
            assert_eq!(mentioned, if user_id == owner || user_id == member2 { 1 } else { 0 });
        }
        assert_eq!(sorted(result.users_to_notify), sorted(vec![owner, member1, member2]));
    }

    #[test]
    fn a_linked_user_replied_to_is_mentioned_and_notified_if_they_muted_the_chat() {
        let (mut chat, owner, muted_member) = setup();
        send_bot_message(&mut chat, "hello", false);

        // The owner was notified of the reply already, as they haven't muted the chat
        assert_eq!(
            chat.mention_linked_user_replied_to(owner, None, 1.into(), 2u64.into(), 30),
            Some(false)
        );
        assert_eq!(
            chat.mention_linked_user_replied_to(muted_member, None, 1.into(), 2u64.into(), 30),
            Some(true)
        );

        for user_id in [owner, muted_member] {
            let mentions: Vec<_> = chat.members.get(&user_id).unwrap().mentions.iter_most_recent(None).collect();
            assert_eq!(mentions.len(), 1);
            assert_eq!(mentions[0].message_index, 1.into());
            // So the chat is seen to have changed for them
            assert_eq!(chat.last_updated(Some(user_id)), 30);
        }
    }

    #[test]
    fn a_linked_user_replied_to_isnt_notified_again_if_the_reply_mentioned_them() {
        let (mut chat, owner, muted_member) = setup();
        send_as(&mut chat, owner, None, 1, &[muted_member], 10);

        assert_eq!(
            chat.mention_linked_user_replied_to(muted_member, None, 0.into(), 1u64.into(), 20),
            None
        );
        let member = chat.members.get(&muted_member).unwrap();
        assert_eq!(member.mentions.iter_most_recent(None).count(), 1);
    }

    #[test]
    fn a_linked_user_replied_to_in_a_thread_is_mentioned_only_if_they_follow_it() {
        let (mut chat, owner, muted_member) = setup();
        let root = MessageIndex::default();
        send_as(&mut chat, owner, None, 1, &[], 10);
        send_as(&mut chat, owner, Some(root), 2, &[], 20);

        assert_eq!(
            chat.mention_linked_user_replied_to(muted_member, Some(root), 1.into(), 3u64.into(), 30),
            None
        );
        let mentioned =
            |chat: &GroupChatCore, user_id| chat.members.get(&user_id).unwrap().mentions.iter_most_recent(None).count();
        assert_eq!(mentioned(&chat, muted_member), 0);

        // Once they follow it, they're mentioned, and notified as they've muted the chat
        send_as(&mut chat, muted_member, Some(root), 3, &[], 30);
        assert_eq!(
            chat.mention_linked_user_replied_to(muted_member, Some(root), 2.into(), 4u64.into(), 40),
            Some(true)
        );
        assert_eq!(
            chat.mention_linked_user_replied_to(owner, Some(root), 2.into(), 4u64.into(), 40),
            Some(false)
        );
        assert_eq!(mentioned(&chat, muted_member), 1);
        assert_eq!(mentioned(&chat, owner), 1);
    }

    #[test]
    fn unfollowing_removed_threads_matches_unfollowing_each_in_turn() {
        let removed_threads = |owner, member| {
            [
                ExpiredThread {
                    root_message_index: 0.into(),
                    followers: [owner, member].into_iter().collect(),
                },
                ExpiredThread {
                    root_message_index: 1.into(),
                    followers: [member].into_iter().collect(),
                },
            ]
        };
        // Each member follows 3 threads, of which 2 are removed, and the owner 1 of them
        let setup_following = || {
            let (mut chat, owner, member) = setup();
            for (root_message_index, user_id) in [(0, owner), (0, member), (1, member), (2, member)] {
                chat.members.update_member(&user_id, |m| {
                    m.followed_threads.insert(root_message_index.into(), 5);
                    true
                });
            }
            (chat, owner, member)
        };

        let (mut one_at_a_time, owner, member) = setup_following();
        for thread in removed_threads(owner, member) {
            for user_id in thread.followers.iter() {
                one_at_a_time
                    .members
                    .update_member(user_id, |m| m.followed_threads.remove(thread.root_message_index).is_some());
            }
        }
        let expected = one_at_a_time.members.stored_entries();

        let (mut together, owner, member) = setup_following();
        together.unfollow_removed_threads(&removed_threads(owner, member));

        assert_eq!(together.members.stored_entries(), expected);
        let followed = |user_id| together.members.get(&user_id).unwrap().followed_threads.len();
        assert_eq!((followed(owner), followed(member)), (0, 1));
    }

    fn send_as(
        chat: &mut GroupChatCore,
        sender: UserId,
        thread_root_message_index: Option<MessageIndex>,
        message_id: u64,
        mentioned: &[UserId],
        now: TimestampMillis,
    ) -> SendMessageSuccess {
        chat.send_message(
            &Caller::User(UserIdAndPrincipal::new(sender, sender.as_principal())),
            thread_root_message_index,
            message_id.into(),
            text_content("hello"),
            None,
            mentioned,
            false,
            None,
            false,
            false,
            NullEventPusher,
            true,
            Vec::new(),
            now,
        )
        .unwrap()
    }

    // Invariant 1 (#11473): someone who joins a chat which hides its history sees no message sent
    // before they were invited or joined, the first one included
    #[test]
    fn hidden_history_includes_the_first_message() {
        let (mut chat, owner, _) = setup();
        chat.history_visible_to_new_joiners = false;
        send_as(&mut chat, owner, None, 1, &[], 10);
        assert_eq!(chat.events.main_events_list().latest_event_index(), Some(1.into()));

        assert_eq!(chat.min_visible_indexes_for_new_members(), (2.into(), 1.into()));
        assert_eq!(invite(&mut chat, owner, user_id(4)), (2.into(), 1.into()));
    }

    // Invariant 2 (#11473): someone who joins before anything has been sent sees everything from
    // then on, and still sees the "group created" event if others have only been invited
    #[test]
    fn hidden_history_starts_at_the_created_event_until_a_message_is_sent() {
        let (mut chat, owner, _) = setup();
        chat.history_visible_to_new_joiners = false;

        for invited in [user_id(4), user_id(5)] {
            assert_eq!(invite(&mut chat, owner, invited), (0.into(), 0.into()));
        }
    }

    // Returns the first event and message the invited user can see
    fn invite(chat: &mut GroupChatCore, invited_by: UserId, invited: UserId) -> (EventIndex, MessageIndex) {
        let caller = Caller::User(UserIdAndPrincipal::new(invited_by, invited_by.as_principal()));
        chat.invite_users(caller, vec![invited], 20).unwrap();
        let invitation = chat.invited_users.get(&invited).unwrap();
        (invitation.min_visible_event_index, invitation.min_visible_message_index)
    }

    // Sends an unfinalised bot message, then finalises it with the given text
    fn send_bot_message(chat: &mut GroupChatCore, text: &str, suppressed: bool) -> SendMessageSuccess {
        let caller = Caller::BotV2(BotCaller {
            bot: bot_id(),
            initiator: BotInitiator::Autonomous,
            bridged_from: None,
        });
        let message_id: MessageId = 1u64.into();

        let unfinalised = send(chat, &caller, message_id, "...", false, false, 10);
        assert!(unfinalised.unfinalised_bot_message);
        assert!(unfinalised.users_to_notify.is_empty());

        let finalised = send(chat, &caller, message_id, text, suppressed, true, 20);
        assert!(!finalised.unfinalised_bot_message);
        finalised
    }

    fn send(
        chat: &mut GroupChatCore,
        caller: &Caller,
        message_id: MessageId,
        text: &str,
        suppressed: bool,
        finalised: bool,
        now: TimestampMillis,
    ) -> SendMessageSuccess {
        chat.send_message(
            caller,
            None,
            message_id,
            text_content(text),
            None,
            &[],
            false,
            None,
            suppressed,
            false,
            NullEventPusher,
            finalised,
            Vec::new(),
            now,
        )
        .unwrap()
    }

    fn setup() -> (GroupChatCore, UserId, UserId) {
        let memory = MemoryManager::init(DefaultMemoryImpl::default());
        stable_memory_map::init_with_small_entries_map(memory.get(MemoryId::new(1)), memory.get(MemoryId::new(2)));

        let owner = user_id(1);
        let muted_member = user_id(2);

        let mut chat = GroupChatCore::new(
            MultiUserChat::Group(Principal::from_slice(&[100]).into()),
            owner,
            None,
            false,
            "name".to_string(),
            "description".to_string(),
            Rules::default(),
            None,
            None,
            true,
            false,
            GroupPermissions::default(),
            None,
            None,
            UserType::User,
            0,
            None,
            1,
        );

        chat.members.add(
            muted_member,
            None,
            1,
            EventIndex::default(),
            MessageIndex::default(),
            true,
            UserType::User,
        );

        (chat, owner, muted_member)
    }

    fn text_content(text: &str) -> MessageContentInternal {
        MessageContentInternal::Text(TextContentInternal { text: text.to_string() })
    }

    fn sorted(mut users: Vec<UserId>) -> Vec<UserId> {
        users.sort();
        users
    }

    fn bot_id() -> UserId {
        user_id(3)
    }

    fn user_id(index: u8) -> UserId {
        Principal::from_slice(&[index]).into()
    }
}
