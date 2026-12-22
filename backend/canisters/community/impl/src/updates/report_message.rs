use crate::activity_notifications::handle_activity_notification;
use crate::{RuntimeState, execute_update_async, mutate_state, read_state};
use canister_api_macros::update;
use canister_tracing_macros::trace;
use chat_events::Reader;
use community_canister::report_message::*;
use group_index_canister::c2c_report_message;
use oc_error_codes::OCErrorCode;
use types::{Caller, CanisterId, MultiUserChat, OCResult, UserIdAndPrincipal};

#[update(msgpack = true)]
#[trace]
async fn report_message(args: Args) -> Response {
    execute_update_async(|| report_message_impl(args)).await
}

async fn report_message_impl(args: Args) -> Response {
    let (c2c_args, reporter, group_index_canister) = match read_state(|state| build_c2c_args(&args, state)) {
        Ok(ok) => ok,
        Err(error) => return Response::Error(error),
    };

    match group_index_canister_c2c_client::c2c_report_message(group_index_canister, &c2c_args).await {
        Ok(result) => {
            if args.delete {
                mutate_state(|state| delete_message(&args, reporter, state));
            }

            match result {
                c2c_report_message::Response::Success => Response::Success,
                c2c_report_message::Response::AlreadyReported => Response::Error(OCErrorCode::AlreadyReported.into()),
                c2c_report_message::Response::InternalError(error) => Response::Error(OCErrorCode::Unknown.with_message(error)),
                c2c_report_message::Response::Error(error) => Response::Error(error),
            }
        }
        Err(error) => Response::Error(error.into()),
    }
}

// Returns the reporter too, to act as if the message is deleted once the report has been made
fn build_c2c_args(args: &Args, state: &RuntimeState) -> OCResult<(c2c_report_message::Args, UserIdAndPrincipal, CanisterId)> {
    let member = state.get_calling_member(None, true)?;
    let user_id = member.user_id;
    let channel = state.data.channels.get_or_err(&args.channel_id)?;
    let chat = &channel.chat;
    let channel_member = chat.members.get_verified_member(user_id)?;

    if args.delete && !channel_member.role().can_delete_messages(&chat.permissions) {
        return Err(OCErrorCode::InitiatorNotAuthorized.into());
    }

    let events_reader = channel
        .chat
        .events
        .events_reader(channel_member.min_visible_event_index(), args.thread_root_message_index, None)
        .ok_or(OCErrorCode::MessageNotFound)?;

    let message = events_reader
        .message(args.message_id.into(), Some(member.user()))
        .ok_or(OCErrorCode::MessageNotFound)?;

    Ok((
        c2c_report_message::Args {
            reporter: user_id,
            chat_id: MultiUserChat::Channel(state.env.canister_id().into(), args.channel_id),
            thread_root_message_index: args.thread_root_message_index,
            message,
            already_deleted: args.delete,
            is_public: channel.chat.is_public.value && state.data.is_public.value,
            csam: args.csam,
            reason: args.reason,
        },
        member.user(),
        state.data.group_index_canister_id,
    ))
}

fn delete_message(args: &Args, reporter: UserIdAndPrincipal, state: &mut RuntimeState) {
    let now = state.env.now();
    if let Some(channel) = state.data.channels.get_mut(&args.channel_id)
        && let Ok(results) = channel.chat.delete_messages(
            Caller::User(reporter),
            args.thread_root_message_index,
            vec![args.message_id],
            false,
            now,
        )
    {
        let deleted: Vec<_> = results.into_iter().filter_map(|(_, r)| r.ok()).collect();
        if !deleted.is_empty() {
            state.push_bot_notifications(deleted.into_iter().flat_map(|d| d.bot_notifications));
            handle_activity_notification(state);
        }
    }
}
