use crate::guards::caller_is_user_index_or_local_user_index;
use crate::model::channels::Channel;
use crate::model::members::CommunityMembers;
use crate::updates::c2c_join_community::join_community;
use crate::{RuntimeState, activity_notifications::handle_activity_notification, mutate_state, read_state};
use crate::{execute_update_async, jobs};
use canister_api_macros::update;
use canister_tracing_macros::trace;
use chat_events::ChatEventInternal;
use community_canister::c2c_join_channel::{Response::*, *};
use gated_groups::{
    CheckGateArgs, CheckIfPassesGateResult, CheckVerifiedCredentialGateArgs, GatePayment, check_if_passes_gate,
    check_if_passes_gate_synchronously,
};
use group_chat_core::{AddMemberSuccess, AddResult, MembersToAdd};
use group_community_common::{ExpiringMember, PaymentLockGuard};
use ic_principal::Principal;
use oc_error_codes::OCErrorCode;
use types::{
    AccessGateConfigInternal, ChannelId, EventIndex, JoinChannelFailure, MemberJoinedInternal, MessageIndex, TimestampMillis,
    UniquePersonProof, UserId, UserType, VerifiedCredentialGateArgs,
};

#[update(guard = "caller_is_user_index_or_local_user_index", msgpack = true)]
#[trace]
async fn c2c_join_channel(args: Args) -> Response {
    execute_update_async(|| c2c_join_channel_impl(args)).await
}

async fn c2c_join_channel_impl(mut args: Args) -> Response {
    if read_state(|state| {
        state
            .data
            .members
            .get_by_user_id(&args.user_id)
            .is_some_and(|member| !member.lapsed().value)
    }) {
        check_gate_then_join_channel(&args).await
    } else {
        match join_community(community_canister::c2c_join_community::Args {
            user_id: args.user_id,
            principal: args.principal,
            channel_id: Some(args.channel_id),
            invite_code: args.invite_code,
            referred_by: args.referred_by,
            is_platform_moderator: args.is_platform_moderator,
            user_type: args.user_type,
            diamond_membership_expires_at: args.diamond_membership_expires_at,
            verified_credential_args: args.verified_credential_args.clone(),
            unique_person_proof: args.unique_person_proof.clone(),
            total_chit_earned: args.total_chit_earned,
            composite_gate_index: None,
            previous_user_ids: args.previous_user_ids.clone(),
        })
        .await
        {
            community_canister::c2c_join_community::Response::Success(_) => {
                // In the case where we need to join community and channel, avoid using
                // `composite_gate_index` since it is only an optimisation, and we don't know which
                // level it applies to
                args.composite_gate_index = None;
                let response = check_gate_then_join_channel(&args).await;
                let summary = read_state(|state| {
                    let member = state.data.members.get_by_user_id(&args.user_id);
                    state.summary(member.as_ref(), None)
                });
                // They're in the community whether or not they got into the channel, so the caller
                // is told either way, to tell the user's canister
                let channel_failure = match response {
                    Success(_) | AlreadyInChannel(_) => return SuccessJoinedCommunity(Box::new(summary)),
                    GateCheckFailed(reason) => JoinChannelFailure::GateCheckFailed(reason),
                    Error(error) => JoinChannelFailure::Error(error),
                    SuccessJoinedCommunity(_) | JoinedCommunityNotChannel(_) => return response,
                };
                JoinedCommunityNotChannel(Box::new(types::JoinedCommunityNotChannel {
                    community: summary,
                    channel_failure,
                }))
            }
            community_canister::c2c_join_community::Response::AlreadyInCommunity(_) => {
                check_gate_then_join_channel(&args).await
            }
            community_canister::c2c_join_community::Response::GateCheckFailed(reason) => GateCheckFailed(reason),
            community_canister::c2c_join_community::Response::Error(error) => Error(error),
        }
    }
}

pub(crate) fn join_channel_synchronously(
    channel_id: ChannelId,
    user_principal: Principal,
    diamond_membership_expires_at: Option<TimestampMillis>,
    unique_person_proof: Option<UniquePersonProof>,
    total_chit_earned: i32,
    composite_gate_index: Option<u8>,
    explicit_join: bool,
) {
    let is_unique_person = unique_person_proof.is_some();

    match read_state(|state| {
        is_permitted_to_join(
            channel_id,
            user_principal,
            // Only the gates checked asynchronously look at these
            Vec::new(),
            diamond_membership_expires_at,
            unique_person_proof,
            None,
            total_chit_earned,
            composite_gate_index,
            state,
        )
    }) {
        Ok(None) => {}
        Ok(Some((gate_config, args))) => {
            if !check_if_passes_gate_synchronously(gate_config.gate, args)
                .map(|r| r.success())
                .unwrap_or_default()
            {
                return;
            }
        }
        _ => return,
    };

    mutate_state(|state| {
        commit(
            channel_id,
            user_principal,
            diamond_membership_expires_at,
            is_unique_person,
            total_chit_earned,
            Vec::new(),
            explicit_join,
            state,
        )
    });
}

async fn check_gate_then_join_channel(args: &Args) -> Response {
    let payments = match read_state(|state| {
        is_permitted_to_join(
            args.channel_id,
            args.principal,
            args.previous_user_ids.clone(),
            args.diamond_membership_expires_at,
            args.unique_person_proof.clone(),
            args.verified_credential_args.clone(),
            args.total_chit_earned,
            args.composite_gate_index,
            state,
        )
    }) {
        Ok(Some((gate_config, check_gate_args))) => {
            // Prevent the same user having two gated-join payments in progress concurrently, which
            // would otherwise result in them being charged more than once but only joining a single
            // time. This is safe from races because there is no await point between checking the
            // user is permitted to join and acquiring the lock.
            let Some(_payment_lock) = PaymentLockGuard::acquire(args.user_id) else {
                return Error(OCErrorCode::AlreadyInProgress.into());
            };
            match check_if_passes_gate(gate_config.gate, check_gate_args).await {
                CheckIfPassesGateResult::Success(payments) => payments,
                CheckIfPassesGateResult::Failed(reason) => return GateCheckFailed(reason),
                CheckIfPassesGateResult::Error(error) => return Error(error),
            }
        }
        Ok(None) => Vec::new(),
        Err(response) => return response,
    };

    mutate_state(|state| {
        commit(
            args.channel_id,
            args.principal,
            args.diamond_membership_expires_at,
            args.unique_person_proof.is_some(),
            args.total_chit_earned,
            payments,
            true,
            state,
        )
    })
}

#[allow(clippy::too_many_arguments)]
fn is_permitted_to_join(
    channel_id: ChannelId,
    user_principal: Principal,
    previous_user_ids: Vec<UserId>,
    diamond_membership_expires_at: Option<TimestampMillis>,
    unique_person_proof: Option<UniquePersonProof>,
    verified_credential_args: Option<VerifiedCredentialGateArgs>,
    total_chit_earned: i32,
    composite_gate_index: Option<u8>,
    state: &RuntimeState,
) -> Result<Option<(AccessGateConfigInternal, CheckGateArgs)>, Response> {
    if let Some(member) = state.data.members.get(user_principal) {
        if member.suspended().value {
            return Err(Error(OCErrorCode::InitiatorSuspended.into()));
        }

        if let Some(channel) = state.data.channels.get(&channel_id) {
            if let Some(channel_member) = channel.chat.members.get(&member.user_id) {
                if !member.lapsed().value && !channel_member.lapsed().value {
                    return Err(AlreadyInChannel(Box::new(
                        channel
                            .summary(Some(member.user()), state.data.is_public.value, &state.data.members)
                            .unwrap(),
                    )));
                }
            } else if let Some(limit) = channel.chat.members.user_limit_reached() {
                return Err(Error(OCErrorCode::UserLimitReached.with_message(limit)));
            } else if channel.chat.members.is_blocked(&member.user_id) {
                return Err(Error(OCErrorCode::InitiatorBlocked.into()));
            } else if channel.chat.invited_users.get(&member.user_id).is_some() {
                return Ok(None);
            } else if !channel.chat.is_public.value {
                return Err(Error(OCErrorCode::NotInvited.into()));
            }

            Ok(channel.chat.gate_config.as_ref().map(|g| {
                (
                    g.clone(),
                    CheckGateArgs {
                        user: member.user(),
                        previous_user_ids,
                        diamond_membership_expires_at,
                        this_canister: state.env.canister_id(),
                        is_unique_person: unique_person_proof.is_some(),
                        verified_credential_args: verified_credential_args.map(|vc| CheckVerifiedCredentialGateArgs {
                            user_ii_principal: vc.user_ii_principal,
                            credential_jwts: vc.credential_jwts(),
                            ic_root_key: state.env.ic_root_key(),
                            ii_canister_id: state.data.internet_identity_canister_id,
                            ii_origin: vc.ii_origin,
                        }),
                        referred_by_member: false,
                        total_chit_earned,
                        composite_gate_index,
                        now: state.env.now(),
                        take_payment: true,
                    },
                )
            }))
        } else {
            Err(Error(OCErrorCode::ChatNotFound.into()))
        }
    } else {
        Err(Error(OCErrorCode::InitiatorNotFound.into()))
    }
}

#[expect(clippy::too_many_arguments)]
fn commit(
    channel_id: ChannelId,
    user_principal: Principal,
    diamond_membership_expires_at: Option<TimestampMillis>,
    is_unique_person: bool,
    total_chit_earned: i32,
    payments: Vec<GatePayment>,
    explicit_join: bool,
    state: &mut RuntimeState,
) -> Response {
    let Some(member) = state.data.members.get(user_principal) else {
        return Error(OCErrorCode::InitiatorNotInCommunity.into());
    };

    let user_id = member.user_id;
    let user = member.user();
    let Some(channel) = state.data.channels.get_mut(&channel_id) else {
        return Error(OCErrorCode::ChatNotFound.into());
    };

    let now = state.env.now();
    match join_channel_unchecked(
        member.user_id,
        member.user_type,
        channel,
        &mut state.data.members,
        state.data.is_public.value && channel.chat.is_public.value,
        explicit_join,
        now,
    ) {
        AddResult::Success(result) => {
            let summary = channel
                .summary(Some(user), state.data.is_public.value, &state.data.members)
                .unwrap();

            if let Some(gate_expiry) = channel.chat.gate_config.value.as_ref().and_then(|gc| gc.expiry()) {
                state.data.expiring_members.push(ExpiringMember {
                    expires: now + gate_expiry,
                    channel_id: Some(channel_id),
                    user_id,
                });
            }

            // If there is a payment gate on this channel then queue payments to *community* owner(s) and treasury
            for payment in payments {
                state.queue_access_gate_payments(payment);
            }

            if result.unlapse {
                state.data.update_lapsed(user_id, Some(channel_id), false, now);
            }

            state
                .data
                .user_cache
                .insert(user_id, diamond_membership_expires_at, is_unique_person, total_chit_earned);

            jobs::expire_members::start_job_if_required(state);

            state.push_bot_notification(result.bot_notification);
            handle_activity_notification(state);

            Success(Box::new(summary))
        }
        AddResult::AlreadyInGroup => {
            channel.chat.members.update_lapsed(user_id, false, now);

            let summary = channel
                .summary(Some(user), state.data.is_public.value, &state.data.members)
                .unwrap();

            // They were added to the channel, or are no longer lapsed, since their payment was started
            for payment in payments {
                state.queue_access_gate_payments(payment);
            }

            AlreadyInChannel(Box::new(summary))
        }
        AddResult::Blocked => Error(OCErrorCode::InitiatorBlocked.into()),
        AddResult::MemberLimitReached(limit) => Error(OCErrorCode::UserLimitReached.with_message(limit)),
    }
}

fn join_channel_unchecked(
    user_id: UserId,
    user_type: UserType,
    channel: &mut Channel,
    community_members: &mut CommunityMembers,
    notifications_muted: bool,
    explicit_join: bool,
    now: TimestampMillis,
) -> AddResult {
    // Read before joining, which removes the invitation
    let invited_by = channel.chat.invited_users.get(&user_id).map(|i| i.invited_by);

    let (_, mut result) = join_channel_unchecked_many(
        vec![(user_id, user_type)],
        channel,
        community_members,
        notifications_muted,
        now,
    )
    .pop()
    .unwrap();

    if let AddResult::Success(success) = &mut result
        && !success.unlapse
    {
        if channel.chat.is_public.value && !explicit_join {
            success.bot_notification = channel.chat.events.mark_members_added_to_public_channel(1, now);
        } else {
            let push_result = channel.chat.events.push_main_event(
                ChatEventInternal::ParticipantJoined(Box::new(MemberJoinedInternal { user_id, invited_by })),
                now,
            );
            success.bot_notification = push_result.bot_notification;
        }
    }

    result
}

// Joins the users to the channel in turn, as `join_channel_unchecked` does without pushing events,
// writing those added to stable memory together (see `GroupMembers::add_many`). Returns each one's
// result.
pub(crate) fn join_channel_unchecked_many(
    users: Vec<(UserId, UserType)>,
    channel: &mut Channel,
    community_members: &mut CommunityMembers,
    notifications_muted: bool,
    now: TimestampMillis,
) -> Vec<(UserId, AddResult)> {
    let mut members = MembersToAdd::default();
    for (user_id, user_type) in users {
        let (min_visible_event_index, min_visible_message_index) = min_visible_indexes_for_new_member(channel, user_id);
        members.push(
            user_id,
            None,
            min_visible_event_index,
            min_visible_message_index,
            notifications_muted,
            user_type,
        );
    }

    let mut results = channel.chat.members.add_many(members, now);

    for (user_id, result) in results.iter_mut() {
        match result {
            AddResult::Success(_) => {
                channel.chat.invited_users.remove(user_id, now);
                community_members.mark_member_joined_channel(*user_id, channel.id);
            }
            AddResult::AlreadyInGroup => {
                let member = channel.chat.members.get(user_id).unwrap();
                if member.lapsed().value {
                    *result = AddResult::Success(Box::new(AddMemberSuccess {
                        member,
                        unlapse: true,
                        bot_notification: None,
                    }));
                }
            }
            AddResult::MemberLimitReached(_) | AddResult::Blocked => {}
        }
    }

    results
}

fn min_visible_indexes_for_new_member(channel: &Channel, user_id: UserId) -> (EventIndex, MessageIndex) {
    if let Some(invitation) = channel.chat.invited_users.get(&user_id) {
        (invitation.min_visible_event_index, invitation.min_visible_message_index)
    } else if channel.chat.history_visible_to_new_joiners {
        channel.chat.min_visible_indexes_for_new_members.unwrap_or_default()
    } else {
        let events_reader = channel.chat.events.main_events_reader();
        (events_reader.next_event_index(), events_reader.next_message_index())
    }
}
