use crate::queries::selected_channel_initial::selected_channel_initial_impl;
use crate::{RuntimeState, read_state};
use canister_api_macros::query;
use community_canister::selected_channel_updates_v2::{Response::*, *};
use constants::MAX_MEMBERS_PER_QUERY;
use types::OCResult;

#[query(msgpack = true)]
fn selected_channel_updates_v2(args: Args) -> Response {
    read_state(|state| selected_channel_updates_impl(args, state)).unwrap_or_else(Error)
}

fn selected_channel_updates_impl(args: Args, state: &RuntimeState) -> OCResult<Response> {
    let channel = state.data.channels.get_or_err(&args.channel_id)?;
    let last_updated = channel.details_last_updated();

    if last_updated <= args.updates_since {
        return Ok(SuccessNoUpdates(last_updated));
    }

    // Only callers which pass `max_members` can read `SuccessSnapshot`. They're given it when some of
    // the updates since `updates_since` have been pruned, or when there are more updates to the
    // members since then than the page of members the details in full would hold, since those then
    // cost no more to read and return than the updates. A bulk change, such as many members being
    // migrated to new user ids, can leave more updates than can be read within the instruction limit.
    let members = &channel.chat.members;
    if let Some(max_members) = args.max_members
        && (members.any_updates_removed(args.updates_since)
            || members.more_updates_since_than(args.updates_since, max_members.min(MAX_MEMBERS_PER_QUERY)))
    {
        let args = community_canister::selected_channel_initial::Args {
            channel_id: args.channel_id,
            max_members: Some(max_members),
            invite_code: None,
        };
        return selected_channel_initial_impl(args, state).map(SuccessSnapshot);
    }

    let caller = state.env.caller();
    state.data.verify_is_accessible(caller, None)?;

    let user_id = state.data.members.lookup_user_id(caller);

    let updates = channel
        .chat
        .selected_group_updates(args.updates_since, last_updated, user_id)?;

    Ok(if updates.has_updates() { Success(updates) } else { SuccessNoUpdates(last_updated) })
}
