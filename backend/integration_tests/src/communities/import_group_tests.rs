use crate::env::ENV;
use crate::utils::{now_millis, now_nanos, tick_many, tick_until, wait_for_deleted_canister_to_be_uninstalled};
use crate::{CanisterIds, TestEnv, User, client};
use candid::Principal;
use constants::{HOUR_IN_MS, ICP_SYMBOL, ICP_TRANSFER_FEE, PRIZE_FEE_PERCENT};
use itertools::Itertools;
use local_user_index_canister::chat_events;
use local_user_index_canister::group_and_community_summary_updates_v2 as summary_updates;
use multi_user_canister::mark_read::{ChatMessagesRead, ThreadRead};
use oc_error_codes::OCErrorCode;
use pocket_ic::PocketIc;
use std::collections::HashMap;
use std::ops::Deref;
use std::time::Duration;
use testing::rng::{random_from_u128, random_string};
use types::{
    CanisterId, Chat, ChatEvent, ChatId, CommunityCanisterChannelSummary, CommunityId, CryptoTransaction, EventIndex,
    MessageContent, MessageContentInitial, MessageIndex, MultiUserChat, PendingCryptoTransaction, PrizeContentInitial,
    ReplyContext, Rules, TextContent, TimestampMillis, icrc1,
};

#[test]
fn import_group_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1,
        user2,
        user3,
        user4,
        group_id,
        group_name,
        community_id,
        default_channels,
    } = init_test_data(env, canister_ids, *controller);

    client::group::happy_path::block_user(env, user1.principal, group_id, user4.user_id);

    for i in 1..10 {
        let text = i.to_string().as_str().repeat(500);

        client::group::happy_path::send_text_message(env, &user1, group_id, None, text, None);
    }
    // Enough messages for the group to hold full chunks of its messages' event indexes in stable memory
    for i in 0..140 {
        client::group::happy_path::send_text_message(env, &user2, group_id, None, format!("message {i}"), None);
    }
    let user2_text_messages = client::group::happy_path::summary(env, user2.principal, group_id)
        .membership
        .unwrap()
        .my_metrics
        .text_messages;
    assert_eq!(user2_text_messages, 140);

    let import_group_response = client::community::happy_path::import_group(env, user1.principal, community_id, group_id);

    tick_many(env, 20);

    let expected_channel_names: Vec<_> = default_channels.into_iter().chain([group_name]).sorted().collect();

    let community_summary1 = client::community::happy_path::summary(env, user1.principal, community_id);
    assert_eq!(
        community_summary1.channels.into_iter().map(|c| c.name).sorted().collect_vec(),
        expected_channel_names
    );

    let community_summary2 = client::community::happy_path::summary(env, user2.principal, community_id);
    assert_eq!(
        community_summary2.channels.into_iter().map(|c| c.name).sorted().collect_vec(),
        expected_channel_names
    );

    let community_summary3 = client::community::happy_path::summary(env, user3.principal, community_id);
    assert_eq!(
        community_summary3.channels.into_iter().map(|c| c.name).sorted().collect_vec(),
        expected_channel_names
    );

    let initial_state1 = client::user::happy_path::initial_state(env, &user1);
    assert!(initial_state1.group_chats.summaries.is_empty());
    assert_eq!(initial_state1.communities.summaries.len(), 1);

    let initial_state2 = client::user::happy_path::initial_state(env, &user2);
    assert!(initial_state2.group_chats.summaries.is_empty());
    assert_eq!(initial_state2.communities.summaries.len(), 1);

    let selected_initial = client::community::happy_path::selected_initial(env, user1.principal, community_id);
    assert_eq!(selected_initial.blocked_users.len(), 1);

    let selected_channel_initial =
        client::community::happy_path::selected_channel_initial(env, &user1, community_id, import_group_response.channel_id);
    assert!(selected_channel_initial.blocked_users.is_empty());

    let events = client::community::happy_path::events(
        env,
        &user1,
        community_id,
        import_group_response.channel_id,
        EventIndex::default(),
        true,
        100,
        100,
    );
    assert!(events.events.len() > 10);

    // The users' metrics and the messages' event indexes were carried over from the group
    let channel_id = import_group_response.channel_id;
    let channel_summary = client::community::happy_path::channel_summary(env, &user2, community_id, channel_id);
    assert_eq!(
        channel_summary.membership.unwrap().my_metrics.text_messages,
        user2_text_messages
    );
    let message_indexes = [0u32, 9, 100, 148].map(MessageIndex::from);
    let response = client::community::messages_by_message_index(
        env,
        user1.principal,
        community_id.into(),
        &community_canister::messages_by_message_index::Args {
            channel_id,
            thread_root_message_index: None,
            messages: message_indexes.to_vec(),
            latest_known_update: None,
        },
    );
    let community_canister::messages_by_message_index::Response::Success(result) = response else {
        panic!("'messages_by_message_index' error: {response:?}");
    };
    assert_eq!(
        result.messages.iter().map(|m| m.event.message_index).collect_vec(),
        message_indexes.to_vec()
    );
    assert!(matches!(&result.messages[3].event.content, MessageContent::Text(t) if t.text == "message 139"));

    // Check that the group has been deleted, leaving its canister uninstalled
    wait_for_deleted_canister_to_be_uninstalled(env, group_id.into());
}

// The group's members who aren't members of the community are added to it a batch at a time (in
// test mode, 2 at a time)
#[test]
fn import_group_adds_its_members_to_the_community_a_batch_at_a_time() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let owner = client::register_diamond_user(env, canister_ids, *controller);
    let group_id = client::user::happy_path::create_group(env, &owner, &random_string(), true, true);
    let members: Vec<_> = (0..5).map(|_| client::register_user(env, canister_ids)).collect();
    for member in members.iter() {
        client::group::happy_path::join_group(env, member.principal, group_id);
    }
    let default_channels: Vec<_> = (0..2).map(|_| random_string()).collect();
    let community_id = client::user::happy_path::create_community(env, &owner, &random_string(), true, default_channels);
    tick_many(env, 3);

    let import_group_response = client::community::happy_path::import_group(env, owner.principal, community_id, group_id);

    // The batches are processed by timer jobs, so wait until every member has joined every channel.
    // (Before they join, they see the public community's public channels as a preview.)
    let in_every_channel = |env: &PocketIc, user: &User| {
        let args = community_canister::summary::Args {
            on_behalf_of: None,
            invite_code: None,
        };
        matches!(
            client::community::summary(env, user.principal, community_id.into(), &args),
            community_canister::summary::Response::Success(s) if s.membership.is_some() && s.channels.len() == 3
        )
    };
    for _ in 0..60 {
        if members.iter().all(|m| in_every_channel(env, m)) {
            break;
        }
        env.tick();
    }

    for member in members.iter() {
        // A member of the community, the imported channel and the community's other public channels
        let summary = client::community::happy_path::summary(env, member.principal, community_id);
        assert!(
            summary.membership.is_some(),
            "{} isn't a member of the community",
            member.user_id
        );
        assert_eq!(
            summary.channels.len(),
            3,
            "{} isn't a member of every channel",
            member.user_id
        );
        assert!(
            summary
                .channels
                .iter()
                .any(|c| c.channel_id == import_group_response.channel_id)
        );
    }
}

// The GroupIndex is told once a group's import is complete, which needs the channel, so the channel
// can't be deleted until then
#[test]
fn channel_cannot_be_deleted_until_the_group_import_is_complete() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let owner = client::register_diamond_user(env, canister_ids, *controller);
    let group_id = client::user::happy_path::create_group(env, &owner, &random_string(), true, true);
    // Enough members who aren't members of the community that they're added in several batches
    let members: Vec<_> = (0..5).map(|_| client::register_user(env, canister_ids)).collect();
    for member in members.iter() {
        client::group::happy_path::join_group(env, member.principal, group_id);
    }
    let community_id = client::user::happy_path::create_community(env, &owner, &random_string(), true, vec![random_string()]);
    tick_many(env, 3);

    let channel_id = client::community::happy_path::import_group(env, owner.principal, community_id, group_id).channel_id;

    let delete_channel = |env: &mut PocketIc| {
        client::community::delete_channel(
            env,
            owner.principal,
            community_id.into(),
            &community_canister::delete_channel::Args { channel_id },
        )
    };

    // The channel exists once the group's data has been imported, while its members are still being added
    let mut response = delete_channel(env);
    for _ in 0..50 {
        if !matches!(&response, community_canister::delete_channel::Response::Error(e) if e.matches_code(OCErrorCode::ChatNotFound))
        {
            break;
        }
        env.tick();
        response = delete_channel(env);
    }
    assert!(
        matches!(&response, community_canister::delete_channel::Response::Error(e) if e.matches_code(OCErrorCode::GroupAlreadyBeingImported)),
        "{response:?}"
    );

    // The import completes, so the group is deleted and replaced by the community in its members' lists
    wait_for_deleted_canister_to_be_uninstalled(env, group_id.into());
    tick_until(env, |env| {
        members.iter().all(|member| {
            let initial_state = client::user::happy_path::initial_state(env, member);
            initial_state.group_chats.summaries.is_empty() && initial_state.communities.summaries.len() == 1
        })
    });

    // Then the channel can be deleted
    client::community::happy_path::delete_channel(env, owner.principal, community_id, channel_id);
}

// The website asks the community for updates only via the LocalUserIndex, which passes the request on
// only if it has been told of activity in the community since the website's copy was last updated
#[test]
fn members_with_the_community_already_loaded_are_told_of_an_imported_channel() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let owner = client::register_diamond_user(env, canister_ids, *controller);
    let member = client::register_user(env, canister_ids);

    let group_id = client::user::happy_path::create_group(env, &owner, &random_string(), false, true);
    client::local_user_index::happy_path::add_users_to_group(
        env,
        &owner,
        canister_ids.local_user_index(env, group_id),
        group_id,
        vec![(member.user_id, member.principal)],
    );
    let community_id = client::user::happy_path::create_community(env, &owner, &random_string(), false, vec![random_string()]);
    let local_user_index = canister_ids.local_user_index(env, community_id);
    client::local_user_index::happy_path::add_users_to_community(
        env,
        &owner,
        local_user_index,
        community_id,
        vec![(member.user_id, member.principal)],
    );
    tick_many(env, 3);

    let updates_since = client::community::happy_path::summary(env, member.principal, community_id).last_updated;

    env.advance_time(Duration::from_secs(10));
    let channel_id = client::community::happy_path::import_group(env, owner.principal, community_id, group_id).channel_id;
    tick_many(env, 30);

    let has_channel = |channels: &[CommunityCanisterChannelSummary]| channels.iter().any(|c| c.channel_id == channel_id);

    // The import has finished, and asked directly, the community has the channel for the member
    let direct = client::community::happy_path::summary_updates(env, member.principal, community_id, updates_since);
    assert!(direct.is_some_and(|u| has_channel(&u.channels_added)));

    let summary_updates::Response::Success(result) = client::local_user_index::group_and_community_summary_updates_v2(
        env,
        member.principal,
        local_user_index,
        &summary_updates::Args {
            requests: vec![summary_updates::SummaryUpdatesArgs {
                canister_id: community_id.into(),
                is_community: true,
                invite_code: None,
                updates_since: Some(updates_since),
            }],
            max_c2c_calls: 10,
        },
    );
    assert!(
        result.updates.iter().any(
            |u| matches!(u, summary_updates::SummaryUpdatesResponse::SuccessCommunityUpdates(s) if has_channel(&s.channels_added))
        ),
        "The LocalUserIndex didn't tell the member of the channel: {:?}",
        result.updates
    );
}

// The website drops a chat's events if they come with an earlier timestamp than the chat's summary
#[test]
fn events_of_converted_and_imported_channels_are_as_up_to_date_as_their_summaries() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let owner = client::register_diamond_user(env, canister_ids, *controller);
    let [to_convert, to_import] = [(); 2].map(|_| {
        let group_id = client::user::happy_path::create_group(env, &owner, &random_string(), false, true);
        client::group::happy_path::send_text_message(env, &owner, group_id, None, random_string(), None);
        group_id
    });
    env.advance_time(Duration::from_secs(10));

    let response = client::group::convert_into_community(
        env,
        owner.principal,
        to_convert.into(),
        &group_canister::convert_into_community::Args {
            rules: Rules::default(),
            permissions: None,
            primary_language: None,
            history_visible_to_new_joiners: true,
        },
    );
    let group_canister::convert_into_community::Response::Success(converted) = response else {
        panic!("'convert_into_community' error: {response:?}");
    };
    let community_id = converted.community_id;
    // The community is added to the user once the conversion is complete
    tick_until(env, |env| {
        let state = client::user::happy_path::initial_state(env, &owner);
        !state.communities.summaries.is_empty()
    });

    let imported = client::community::happy_path::import_group(env, owner.principal, community_id, to_import);
    tick_until(env, |env| {
        let state = client::user::happy_path::initial_state(env, &owner);
        state.group_chats.summaries.is_empty()
    });

    for channel_id in [converted.channel_id, imported.channel_id] {
        let summary = client::community::happy_path::channel_summary(env, &owner, community_id, channel_id);

        // The LocalUserIndex relays these to the community
        let criteria = [
            chat_events::EventsSelectionCriteria::Page(chat_events::EventsPageArgs {
                start_index: EventIndex::default(),
                ascending: true,
                max_messages: 10,
                max_events: 10,
            }),
            chat_events::EventsSelectionCriteria::ByIndex(chat_events::EventsByIndexArgs {
                events: vec![summary.latest_event_index],
            }),
            chat_events::EventsSelectionCriteria::Window(chat_events::EventsWindowArgs {
                mid_point: MessageIndex::default(),
                max_messages: 10,
                max_events: 10,
            }),
        ];
        let chat_events::Response::Success(result) = client::local_user_index::chat_events(
            env,
            owner.principal,
            canister_ids.local_user_index(env, community_id),
            &chat_events::Args {
                requests: criteria
                    .into_iter()
                    .map(|args| chat_events::EventsArgs {
                        context: chat_events::EventsContext::Channel(community_id, channel_id, None),
                        args,
                        latest_known_update: None,
                    })
                    .collect(),
            },
        );
        let mut timestamps: Vec<TimestampMillis> = result
            .responses
            .into_iter()
            .map(|response| match response {
                chat_events::EventsResponse::Success(result) => result.chat_last_updated,
                response => panic!("'chat_events' error: {response:?}"),
            })
            .collect();

        let response = client::community::messages_by_message_index(
            env,
            owner.principal,
            community_id.into(),
            &community_canister::messages_by_message_index::Args {
                channel_id,
                thread_root_message_index: None,
                messages: vec![MessageIndex::default()],
                latest_known_update: None,
            },
        );
        let community_canister::messages_by_message_index::Response::Success(result) = response else {
            panic!("'messages_by_message_index' error: {response:?}");
        };
        timestamps.push(result.chat_last_updated);

        assert!(
            timestamps.iter().all(|ts| *ts >= summary.last_updated),
            "By page, index, window and message index: {timestamps:?}, summary: {}",
            summary.last_updated
        );
    }
}

#[test]
fn read_up_to_data_maintained_after_import() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1,
        user2,
        group_id,
        community_id,
        ..
    } = init_test_data(env, canister_ids, *controller);

    for _ in 1..5 {
        client::group::happy_path::send_text_message(env, &user1, group_id, None, random_string(), None);
    }

    client::user::mark_read(
        env,
        user2.principal,
        user2.user_id.canister_id(),
        &multi_user_canister::mark_read::Args {
            messages_read: vec![ChatMessagesRead {
                chat_id: group_id,
                read_up_to: Some(4.into()),
                threads: vec![ThreadRead {
                    root_message_index: 1.into(),
                    read_up_to: 2.into(),
                }],
                date_read_pinned: None,
            }],
            community_messages_read: Vec::new(),
        },
    );

    let import_group_response = client::community::import_group(
        env,
        user1.principal,
        community_id.into(),
        &community_canister::import_group::Args { group_id },
    );

    let channel_id = match import_group_response {
        community_canister::import_group::Response::Success(result) => result.channel_id,
        response => panic!("{response:?}"),
    };

    tick_many(env, 20);

    let initial_state = client::user::happy_path::initial_state(env, &user2);

    let community = initial_state
        .communities
        .summaries
        .iter()
        .find(|c| c.community_id == community_id)
        .unwrap();

    let channel = community.channels.iter().find(|c| c.channel_id == channel_id).unwrap();
    assert_eq!(channel.read_by_me_up_to, Some(4.into()));
    assert_eq!(channel.threads_read, HashMap::from([(1.into(), 2.into())]));
}

#[test]
fn pending_prizes_transferred_to_community() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1,
        user2,
        user3,
        group_id,
        community_id,
        ..
    } = init_test_data(env, canister_ids, *controller);

    let fee = ICP_TRANSFER_FEE;
    let message_id = random_from_u128();
    let prizes = vec![100000; 2];
    let total = prizes.iter().sum::<u128>();
    let amount_to_transfer = total + fee * prizes.len() as u128 + total * PRIZE_FEE_PERCENT as u128 / 100;

    client::group::send_message_with_transfer(
        env,
        &user1,
        group_id,
        group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::Prize(PrizeContentInitial {
                prizes_v2: prizes,
                transfer: CryptoTransaction::Pending(PendingCryptoTransaction::ICRC1(icrc1::PendingCryptoTransaction {
                    ledger: canister_ids.icp_ledger,
                    token_symbol: ICP_SYMBOL.to_string(),
                    amount: amount_to_transfer,
                    to: CanisterId::from(group_id).into(),
                    fee,
                    memo: None,
                    created: now_nanos(env),
                })),
                end_date: now_millis(env) + HOUR_IN_MS,
                caption: None,
                diamond_only: false,
                lifetime_diamond_only: false,
                unique_person_only: false,
                streak_only: 0,
                min_chit_earned: 0,
                min_account_age: None,
                excluded_users: None,
            }),
            sender_name: user1.username(),
            sender_display_name: None,
            sender_avatar_id: None,
            replies_to: None,
            mentioned: Vec::new(),
            block_level_markdown: false,

            rules_accepted: None,
            message_filter_failed: None,
            forwarding: false,
            new_achievement: false,
            og_previews: Vec::new(),
        },
    );

    tick_many(env, 3);

    let import_group_response = client::community::import_group(
        env,
        user1.principal,
        community_id.into(),
        &community_canister::import_group::Args { group_id },
    );

    let channel_id = match import_group_response {
        community_canister::import_group::Response::Success(result) => result.channel_id,
        response => panic!("{response:?}"),
    };

    tick_many(env, 20);

    let community_balance = client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, Principal::from(community_id));
    // The group moves the unclaimed prizes and the fee for paying out each, less the fee for moving them
    assert_eq!(community_balance, total + fee);

    let local_user_index = canister_ids.local_user_index(env, community_id);

    client::local_user_index::happy_path::claim_prize(
        env,
        user2.principal,
        local_user_index,
        MultiUserChat::Channel(community_id, channel_id),
        message_id,
    );
    client::local_user_index::happy_path::claim_prize(
        env,
        user3.principal,
        local_user_index,
        MultiUserChat::Channel(community_id, channel_id),
        message_id,
    );

    let community_balance = client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, Principal::from(community_id));
    assert_eq!(community_balance, 0);
}

#[test]
fn private_replies_to_group_updated_to_community() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let TestData {
        user1,
        user2,
        group_id,
        community_id,
        ..
    } = init_test_data(env, canister_ids, *controller);

    let send_message_response =
        client::group::happy_path::send_text_message(env, &user1, group_id, None, random_string(), None);

    client::user::send_message_v2(
        env,
        user2.principal,
        user2.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user1.user_id,
            thread_root_message_index: None,
            message_id: random_from_u128(),
            content: MessageContentInitial::Text(TextContent { text: random_string() }),
            replies_to: Some(ReplyContext {
                chat_if_other: Some((Chat::Group(group_id), None)),
                event_index: send_message_response.event_index,
            }),
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    let import_group_response = client::community::import_group(
        env,
        user1.principal,
        community_id.into(),
        &community_canister::import_group::Args { group_id },
    );

    let channel_id = match import_group_response {
        community_canister::import_group::Response::Success(result) => result.channel_id,
        response => panic!("{response:?}"),
    };

    tick_many(env, 20);

    let user1_event = client::user::happy_path::events(env, &user1, user2.user_id, EventIndex::default(), true, 10, 10)
        .events
        .pop()
        .unwrap()
        .event;

    if let ChatEvent::Message(m) = user1_event {
        if let Some(replies_to) = m.replies_to {
            assert_eq!(
                replies_to.chat_if_other,
                Some((Chat::Channel(community_id, channel_id), None))
            );
            assert_eq!(replies_to.event_index, send_message_response.event_index);
        } else {
            panic!();
        }
    } else {
        panic!();
    }

    let user2_event = client::user::happy_path::events(env, &user2, user1.user_id, EventIndex::default(), true, 10, 10)
        .events
        .pop()
        .unwrap()
        .event;

    if let ChatEvent::Message(m) = user2_event {
        if let Some(replies_to) = m.replies_to {
            assert_eq!(
                replies_to.chat_if_other,
                Some((Chat::Channel(community_id, channel_id), None))
            );
            assert_eq!(replies_to.event_index, send_message_response.event_index);
        } else {
            panic!();
        }
    } else {
        panic!();
    }
}

fn init_test_data(env: &mut PocketIc, canister_ids: &CanisterIds, controller: Principal) -> TestData {
    let user1 = client::register_diamond_user(env, canister_ids, controller);
    let user2 = client::register_user(env, canister_ids);
    let user3 = client::register_user(env, canister_ids);
    let user4 = client::register_user(env, canister_ids);

    let group_name = random_string();
    let community_name = random_string();

    let group_id = client::user::happy_path::create_group(env, &user1, &group_name, true, true);
    client::group::happy_path::join_group(env, user2.principal, group_id);

    let default_channels: Vec<_> = (1..5).map(|_| random_string()).collect();

    let community_id = client::user::happy_path::create_community(env, &user1, &community_name, true, default_channels.clone());
    client::community::happy_path::join_community(env, user3.principal, community_id);

    tick_many(env, 3);

    TestData {
        user1,
        user2,
        user3,
        user4,
        group_id,
        group_name,
        community_id,
        default_channels,
    }
}

struct TestData {
    user1: User,
    user2: User,
    user3: User,
    user4: User,
    group_id: ChatId,
    group_name: String,
    community_id: CommunityId,
    default_channels: Vec<String>,
}
