use crate::env::ENV;
use crate::utils::{now_millis, tick_many};
use crate::{CanisterIds, TestEnv, User, client};
use candid::Principal;
use pocket_ic::PocketIc;
use std::ops::Deref;
use std::time::Duration;
use testing::rng::random_string;
use types::{ChatEvent, ChatId};

#[test]
fn join_public_group_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1: _,
        user2,
        group_id,
    } = init_test_data(env, canister_ids, *controller, true);

    client::group::happy_path::join_group(env, user2.principal, group_id);

    tick_many(env, 3);

    let initial_state = client::user::happy_path::initial_state(env, &user2);

    assert!(initial_state.group_chats.summaries.iter().any(|c| c.chat_id == group_id));
}

#[test]
fn join_private_group_with_invitation_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData { user1, user2, group_id } = init_test_data(env, canister_ids, *controller, false);

    client::local_user_index::happy_path::invite_users_to_group(
        env,
        &user1,
        canister_ids.local_user_index(env, group_id),
        group_id,
        vec![user2.user_id],
    );

    client::group::happy_path::join_group(env, user2.principal, group_id);

    tick_many(env, 10);

    let initial_state = client::user::happy_path::initial_state(env, &user2);

    assert!(initial_state.group_chats.summaries.iter().any(|c| c.chat_id == group_id));
}

#[test]
fn join_private_group_using_invite_code_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData { user1, user2, group_id } = init_test_data(env, canister_ids, *controller, false);

    let invite_code_response = client::group::enable_invite_code(
        env,
        user1.principal,
        group_id.into(),
        &group_canister::enable_invite_code::Args {},
    );

    let invite_code = if let group_canister::enable_invite_code::Response::Success(result) = invite_code_response {
        result.code
    } else {
        panic!()
    };

    let join_group_response = client::local_user_index::join_group(
        env,
        user2.principal,
        canister_ids.local_user_index(env, group_id),
        &local_user_index_canister::join_group::Args {
            chat_id: group_id,
            invite_code: Some(invite_code),
            verified_credential_args: None,
            composite_gate_index: None,
        },
    );

    assert!(
        matches!(
            join_group_response,
            local_user_index_canister::join_group::Response::Success(_)
        ),
        "{join_group_response:?}",
    );

    tick_many(env, 3);

    let initial_state = client::user::happy_path::initial_state(env, &user2);

    assert!(initial_state.group_chats.summaries.iter().any(|c| c.chat_id == group_id));
}

#[test]
fn join_leave_group_triggers_correct_updates() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1: _,
        user2,
        group_id,
    } = init_test_data(env, canister_ids, *controller, true);

    env.advance_time(Duration::from_secs(1));

    client::group::happy_path::join_group(env, user2.principal, group_id);

    tick_many(env, 3);

    let updates = client::user::happy_path::updates(env, &user2, now_millis(env) - 1);

    assert!(updates.unwrap().group_chats.added.iter().any(|c| c.chat_id == group_id));

    env.advance_time(Duration::from_secs(1));

    client::user::happy_path::leave_group(env, &user2, group_id);

    let updates = client::user::happy_path::updates(env, &user2, now_millis(env) - 1);

    assert!(updates.unwrap().group_chats.removed.contains(&group_id));
}

// Invariants (#11473): in a group which hides its history, someone who joins sees no message sent
// before they were invited, the first one included (1), while someone who joins before anything has
// been sent sees everything from then on (2)
#[test]
fn hidden_history_hides_the_first_message_from_those_invited_after_it() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let owner = client::register_diamond_user(env, canister_ids, *controller);
    let joiner = client::register_user(env, canister_ids);

    // Returns the events the joiner can see after a message is sent before or after they join
    let mut visible_events = |joins_first: bool| {
        let group_id = client::user::happy_path::create_group(env, &owner, &random_string(), false, false);
        let local_user_index = canister_ids.local_user_index(env, group_id);
        let users = vec![(joiner.user_id, joiner.principal)];

        if joins_first {
            client::local_user_index::happy_path::add_users_to_group(env, &owner, local_user_index, group_id, users);
            client::group::happy_path::send_text_message(env, &owner, group_id, None, "first", None);
        } else {
            client::group::happy_path::send_text_message(env, &owner, group_id, None, "first", None);
            client::local_user_index::happy_path::add_users_to_group(env, &owner, local_user_index, group_id, users);
        }

        let latest_message = client::group::happy_path::summary(env, joiner.principal, group_id).latest_message;
        let events = client::group::happy_path::events(env, &joiner, group_id, 0.into(), true, 10, 10).events;
        let has_message = events.iter().any(|e| matches!(e.event, ChatEvent::Message(_)));
        assert_eq!(latest_message.is_some(), has_message);
        (events[0].index, has_message)
    };

    // The first message is event 1, and the invitation event 2
    assert_eq!(visible_events(false), (2.into(), false));
    assert_eq!(visible_events(true), (0.into(), true));
}

fn init_test_data(env: &mut PocketIc, canister_ids: &CanisterIds, controller: Principal, public: bool) -> TestData {
    let user1 = client::register_diamond_user(env, canister_ids, controller);
    let user2 = client::register_user(env, canister_ids);

    let group_name = random_string();

    let group_id = client::user::happy_path::create_group(env, &user1, &group_name, public, true);

    TestData { user1, user2, group_id }
}

struct TestData {
    user1: User,
    user2: User,
    group_id: ChatId,
}
