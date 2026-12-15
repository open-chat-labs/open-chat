use crate::guards::caller_is_openchat_user;
use crate::mutate_state;
use crate::updates::c2c_notify_low_balance::top_up_and_retry_if_out_of_cycles;
use canister_api_macros::update;
use canister_tracing_macros::trace;
use local_user_index_canister::join_channel::{Response::*, *};
use types::CanisterId;

#[update(guard = "caller_is_openchat_user", msgpack = true)]
#[trace]
async fn join_channel(args: Args) -> Response {
    let (user_details, previous_user_ids, referred_by) = mutate_state(|state| {
        let user_details = state.get_calling_user_and_process_credentials(args.verified_credential_args.as_ref());
        let previous_user_ids = state.data.migrated_user_ids.previous_ids(user_details.user_id);
        // A referral link may name the referrer by an id they had before being migrated to a
        // MultiUser canister, which the community no longer knows them by
        let referred_by = args.referred_by.map(|user_id| state.data.migrated_user_ids.latest(user_id));
        (user_details, previous_user_ids, referred_by)
    });

    let is_bot = user_details.user_type.is_bot();

    let c2c_args = community_canister::c2c_join_channel::Args {
        user_id: user_details.user_id,
        principal: user_details.principal,
        channel_id: args.channel_id,
        invite_code: args.invite_code,
        referred_by,
        is_platform_moderator: user_details.is_platform_moderator,
        user_type: user_details.user_type,
        diamond_membership_expires_at: user_details.diamond_membership_expires_at,
        verified_credential_args: args.verified_credential_args.clone(),
        unique_person_proof: user_details.unique_person_proof.clone(),
        total_chit_earned: user_details.chit.total_earned,
        composite_gate_index: args.composite_gate_index,
        previous_user_ids,
    };
    let canister_id = CanisterId::from(args.community_id);
    match top_up_and_retry_if_out_of_cycles(canister_id, || {
        community_canister_c2c_client::c2c_join_channel(canister_id, &c2c_args)
    })
    .await
    {
        Ok(response) => match response {
            community_canister::c2c_join_channel::Response::Success(s)
            | community_canister::c2c_join_channel::Response::AlreadyInChannel(s) => {
                if !is_bot {
                    mutate_state(|state| {
                        state.notify_user_joined_channel(user_details.user_id, args.community_id, &s, state.env.now())
                    });
                }
                Success(s)
            }
            community_canister::c2c_join_channel::Response::SuccessJoinedCommunity(s) => {
                if !is_bot {
                    mutate_state(|state| state.notify_user_joined_community(user_details.user_id, &s, state.env.now()));
                }
                SuccessJoinedCommunity(s)
            }
            community_canister::c2c_join_channel::Response::JoinedCommunityNotChannel(r) => {
                if !is_bot {
                    mutate_state(|state| {
                        state.notify_user_joined_community(user_details.user_id, &r.community, state.env.now())
                    });
                }
                JoinedCommunityNotChannel(r)
            }
            community_canister::c2c_join_channel::Response::GateCheckFailed(reason) => GateCheckFailed(reason),
            community_canister::c2c_join_channel::Response::Error(error) => Error(error),
        },
        Err(error) => Error(error.into()),
    }
}
