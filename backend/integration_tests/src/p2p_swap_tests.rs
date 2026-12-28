use crate::env::ENV;
use crate::utils::{chat_token_info, icp_token_info, now_millis, tick_many, try_metrics, wait_for_direct_chat};
use crate::{TestEnv, User, client};
use constants::{CHAT_TRANSFER_FEE, DAY_IN_MS, ICP_TRANSFER_FEE, MINUTE_IN_MS};
use escrow_canister::deposit_subaccount;
use icrc_ledger_types::icrc1::account::Account;
use oc_error_codes::OCErrorCode;
use pocket_ic::PocketIc;
use std::ops::Deref;
use std::time::Duration;
use test_case::test_case;
use testing::rng::{random_from_u128, random_principal, random_string};
use types::{
    Chat, ChatEvent, MessageContent, MessageContentInitial, P2PSwapContentInitial, P2PSwapLocation, P2PSwapStatus, UserId,
    icrc1,
};

#[test]
fn p2p_swap_in_direct_chat_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user2, 11_000_000_000);
    // Each approves their canister to deposit their side of the swap from their wallet
    client::approve_user_canister(env, &user1, canister_ids.icp_ledger, 1_000_000_000 + 2 * ICP_TRANSFER_FEE);
    client::approve_user_canister(env, &user2, canister_ids.chat_ledger, 10_000_000_000 + 2 * CHAT_TRANSFER_FEE);

    let message_id = random_from_u128();

    let send_message_response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    assert!(matches!(
        send_message_response,
        multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)
    ));

    wait_for_direct_chat(env, &user2, user1.user_id);

    let accept_offer_response = client::user::accept_p2p_swap(
        env,
        user2.principal,
        user2.canister(),
        &multi_user_canister::accept_p2p_swap::Args {
            user_id: user1.user_id,
            thread_root_message_index: None,
            message_id,
            pin: None,
            from_account: None,
        },
    );

    assert!(matches!(
        accept_offer_response,
        multi_user_canister::accept_p2p_swap::Response::Success(_)
    ));

    tick_many(env, 10);

    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        10_000_000_000
    );

    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user2),
        1_000_000_000
    );

    let user1_event = client::user::happy_path::events_by_index(env, &user1, user2.user_id, vec![1.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        user1_event,
        |status| matches!(status, P2PSwapStatus::Completed(c) if c.accepted_by == user2.user_id),
    );

    let user2_event = client::user::happy_path::events_by_index(env, &user2, user1.user_id, vec![1.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        user2_event,
        |status| matches!(status, P2PSwapStatus::Completed(c) if c.accepted_by == user2.user_id),
    );
}

#[test]
fn p2p_swap_in_group_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let group_id = client::user::happy_path::create_group(env, &user1, &random_string(), true, true);
    client::group::happy_path::join_group(env, user2.principal, group_id);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user2, 11_000_000_000);

    let message_id = random_from_u128();

    let send_message_response = client::group::send_message_with_transfer(
        env,
        &user1,
        group_id,
        group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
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

    assert!(matches!(
        send_message_response,
        group_canister::send_message_v2::Response::Success(_)
    ));

    // user2 approves their canister to deposit their side of the swap from their wallet
    client::approve_user_canister(env, &user2, canister_ids.chat_ledger, 10_000_000_000 + 2 * CHAT_TRANSFER_FEE);

    let accept_offer_response = client::group::accept_p2p_swap(
        env,
        user2.principal,
        group_id.into(),
        &group_canister::accept_p2p_swap::Args {
            thread_root_message_index: None,
            message_id,
            pin: None,
            new_achievement: false,
            from_account: None,
        },
    );

    assert!(matches!(
        accept_offer_response,
        group_canister::accept_p2p_swap::Response::Success(_)
    ));

    tick_many(env, 10);

    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        10_000_000_000
    );

    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user2),
        1_000_000_000
    );

    let event = client::group::happy_path::events_by_index(env, &user1, group_id, vec![2.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        event,
        |status| matches!(status, P2PSwapStatus::Completed(c) if c.accepted_by == user2.user_id),
    );
}

// A swap where neither side spends from their OpenChat wallet - both deposits are pulled via ICRC-2
// against allowances the external wallets granted, under each user's spender subaccount. This is how
// swapping from an external wallet works. The proceeds still land in each user's OpenChat wallet,
// not back in the external one.
#[test]
fn p2p_swap_in_direct_chat_from_approved_accounts_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let user1_wallet = random_principal();
    let user2_wallet = random_principal();

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, user1_wallet, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, user2_wallet, 11_000_000_000);

    client::ledger::happy_path::approve(
        env,
        user1_wallet,
        canister_ids.icp_ledger,
        spender(&user1, user1.canister()),
        1_050_000_000,
    );
    client::ledger::happy_path::approve(
        env,
        user2_wallet,
        canister_ids.chat_ledger,
        spender(&user2, user2.canister()),
        10_500_000_000,
    );

    // A diamond user is funded with ICP to pay for their membership, so what we check afterwards is
    // that these balances are untouched, not that they are empty.
    let user1_icp_balance = client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1);
    let user2_chat_balance = client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user2);

    let message_id = random_from_u128();

    let send_message_response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: Some(user1_wallet.into()),
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    assert!(matches!(
        send_message_response,
        multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)
    ));

    wait_for_direct_chat(env, &user2, user1.user_id);

    let accept_offer_response = client::user::accept_p2p_swap(
        env,
        user2.principal,
        user2.canister(),
        &multi_user_canister::accept_p2p_swap::Args {
            user_id: user1.user_id,
            thread_root_message_index: None,
            message_id,
            pin: None,
            from_account: Some(user2_wallet.into()),
        },
    );

    assert!(matches!(
        accept_offer_response,
        multi_user_canister::accept_p2p_swap::Response::Success(_)
    ));

    tick_many(env, 10);

    // Each side is paid into their OpenChat wallet, having funded the swap from the external one.
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        10_000_000_000
    );
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user2),
        1_000_000_000
    );

    // Neither user's own wallet was ever debited.
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1),
        user1_icp_balance
    );
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user2),
        user2_chat_balance
    );

    let user1_event = client::user::happy_path::events_by_index(env, &user1, user2.user_id, vec![1.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        user1_event,
        |status| matches!(status, P2PSwapStatus::Completed(c) if c.accepted_by == user2.user_id),
    );
}

// The group path takes the deposit via `c2c_accept_p2p_swap` rather than `accept_p2p_swap`, so it
// needs covering separately.
#[test]
fn p2p_swap_in_group_from_approved_accounts_succeeds() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let group_id = client::user::happy_path::create_group(env, &user1, &random_string(), true, true);
    client::group::happy_path::join_group(env, user2.principal, group_id);

    let user1_wallet = random_principal();
    let user2_wallet = random_principal();

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, user1_wallet, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, user2_wallet, 11_000_000_000);

    // The group pulls user1's deposit, and user2's canister pulls theirs
    client::ledger::happy_path::approve(
        env,
        user1_wallet,
        canister_ids.icp_ledger,
        spender(&user1, group_id.into()),
        1_050_000_000,
    );
    client::ledger::happy_path::approve(
        env,
        user2_wallet,
        canister_ids.chat_ledger,
        spender(&user2, user2.canister()),
        10_500_000_000,
    );

    // A diamond user is funded with ICP to pay for their membership, so what we check afterwards is
    // that these balances are untouched, not that they are empty.
    let user1_icp_balance = client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1);
    let user2_chat_balance = client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user2);

    let message_id = random_from_u128();

    let send_message_response = client::group::send_message_with_transfer(
        env,
        &user1,
        group_id,
        group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: Some(user1_wallet.into()),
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

    assert!(matches!(
        send_message_response,
        group_canister::send_message_v2::Response::Success(_)
    ));

    let accept_offer_response = client::group::accept_p2p_swap(
        env,
        user2.principal,
        group_id.into(),
        &group_canister::accept_p2p_swap::Args {
            thread_root_message_index: None,
            message_id,
            pin: None,
            new_achievement: false,
            from_account: Some(user2_wallet.into()),
        },
    );

    assert!(matches!(
        accept_offer_response,
        group_canister::accept_p2p_swap::Response::Success(_)
    ));

    tick_many(env, 10);

    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        10_000_000_000
    );
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user2),
        1_000_000_000
    );
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1),
        user1_icp_balance
    );
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user2),
        user2_chat_balance
    );
}

// Spending from an account of the user's canister would need an approval it had granted itself, so it
// is rejected up front rather than left to fail at the ledger.
#[test]
fn p2p_swap_from_own_account_is_rejected() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);

    let send_message_response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id: random_from_u128(),
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: Some(user1.canister().into()),
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    assert!(matches!(
        send_message_response,
        multi_user_canister::send_message_v2::Response::Error(_)
    ));
}

#[test]
fn accept_p2p_swap_from_own_account_is_rejected() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user2, 11_000_000_000);

    client::approve_user_canister(env, &user1, canister_ids.icp_ledger, 1_000_000_000 + 2 * ICP_TRANSFER_FEE);

    let message_id = random_from_u128();

    client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    env.tick();

    let accept_offer_response = client::user::accept_p2p_swap(
        env,
        user2.principal,
        user2.canister(),
        &multi_user_canister::accept_p2p_swap::Args {
            user_id: user1.user_id,
            thread_root_message_index: None,
            message_id,
            pin: None,
            from_account: Some(user2.canister().into()),
        },
    );

    assert!(matches!(
        accept_offer_response,
        multi_user_canister::accept_p2p_swap::Response::Error(_)
    ));
}

#[test_case(true)]
#[test_case(false)]
fn cancel_p2p_swap_in_direct_chat_succeeds(delete_message: bool) {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let original_chat_balance = 11_000_000_000;

    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user1, original_chat_balance);
    client::approve_user_canister(env, &user1, canister_ids.chat_ledger, 10_000_000_000 + 2 * CHAT_TRANSFER_FEE);

    let message_id = random_from_u128();

    let send_message_response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: chat_token_info(),
                token0_amount: 10_000_000_000,
                token1: icp_token_info(),
                token1_amount: 1_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    assert!(matches!(
        send_message_response,
        multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)
    ));

    // user2's canister ignores the escrow canister's notification of the cancellation if it arrives
    // before the message, so wait for the message to get there first
    wait_for_direct_chat(env, &user2, user1.user_id);

    if delete_message {
        let delete_message_response = client::user::delete_messages(
            env,
            user1.principal,
            user1.canister(),
            &multi_user_canister::delete_messages::Args {
                user_id: user2.user_id,
                thread_root_message_index: None,
                message_ids: vec![message_id],
            },
        );

        assert!(matches!(
            delete_message_response,
            multi_user_canister::delete_messages::Response::Success
        ));

        env.advance_time(Duration::from_millis(5 * MINUTE_IN_MS));
    } else {
        let cancel_swap_response = client::user::cancel_p2p_swap(
            env,
            user1.principal,
            user1.canister(),
            &multi_user_canister::cancel_p2p_swap::Args {
                user_id: user2.user_id,
                message_id,
            },
        );

        assert!(matches!(
            cancel_swap_response,
            multi_user_canister::cancel_p2p_swap::Response::Success
        ));
    }

    tick_many(env, 10);

    // The deposit was refunded, less the fees for approving, depositing and refunding it
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        original_chat_balance - (3 * CHAT_TRANSFER_FEE)
    );

    if !delete_message {
        let user1_event = client::user::happy_path::events_by_index(env, &user1, user2.user_id, vec![1.into()])
            .events
            .pop()
            .unwrap()
            .event;

        verify_swap_status(
            user1_event,
            |status| matches!(status, P2PSwapStatus::Cancelled(c) if c.token0_txn_out.is_some()),
        );

        let user2_event = client::user::happy_path::events_by_index(env, &user2, user1.user_id, vec![1.into()])
            .events
            .pop()
            .unwrap()
            .event;

        verify_swap_status(
            user2_event,
            |status| matches!(status, P2PSwapStatus::Cancelled(c) if c.token0_txn_out.is_some()),
        );
    }
}

#[test_case(true)]
#[test_case(false)]
fn cancel_p2p_swap_in_group_chat_succeeds(delete_message: bool) {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let group_id = client::user::happy_path::create_group(env, &user1, &random_string(), true, true);
    client::group::happy_path::join_group(env, user2.principal, group_id);

    let original_chat_balance = 11_000_000_000;

    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user1, original_chat_balance);

    let message_id = random_from_u128();

    let send_message_response = client::group::send_message_with_transfer(
        env,
        &user1,
        group_id,
        group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: chat_token_info(),
                token0_amount: 10_000_000_000,
                token1: icp_token_info(),
                token1_amount: 1_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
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

    assert!(matches!(
        send_message_response,
        group_canister::send_message_v2::Response::Success(_)
    ));

    tick_many(env, 3);

    if delete_message {
        let delete_message_response = client::group::delete_messages(
            env,
            user1.principal,
            group_id.into(),
            &group_canister::delete_messages::Args {
                thread_root_message_index: None,
                message_ids: vec![message_id],
                as_platform_moderator: None,
                new_achievement: false,
            },
        );

        assert!(matches!(
            delete_message_response,
            group_canister::delete_messages::Response::Success
        ));

        env.advance_time(Duration::from_millis(5 * MINUTE_IN_MS));
    } else {
        let cancel_swap_response = client::group::cancel_p2p_swap(
            env,
            user1.principal,
            group_id.into(),
            &group_canister::cancel_p2p_swap::Args {
                thread_root_message_index: None,
                message_id,
            },
        );

        assert!(matches!(
            cancel_swap_response,
            group_canister::cancel_p2p_swap::Response::Success
        ));
    }

    tick_many(env, 10);

    // The deposit was refunded, less the fees for approving, depositing and refunding it
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        original_chat_balance - (3 * CHAT_TRANSFER_FEE)
    );

    if !delete_message {
        let event = client::group::happy_path::events_by_index(env, &user1, group_id, vec![2.into()])
            .events
            .pop()
            .unwrap()
            .event;

        verify_swap_status(
            event,
            |status| matches!(status, P2PSwapStatus::Cancelled(c) if c.token0_txn_out.is_some()),
        );
    }
}

#[test]
fn deposit_refunded_if_swap_expires() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let original_chat_balance = 11_000_000_000;

    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user1, original_chat_balance);
    client::approve_user_canister(env, &user1, canister_ids.chat_ledger, 10_000_000_000 + 2 * CHAT_TRANSFER_FEE);

    let message_id = random_from_u128();

    let send_message_response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: user2.user_id,
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: chat_token_info(),
                token0_amount: 10_000_000_000,
                token1: icp_token_info(),
                token1_amount: 1_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
            }),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );

    assert!(matches!(
        send_message_response,
        multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)
    ));

    // Let the offer reach user2's canister before jumping ahead, else the call delivering it, which
    // is bounded wait, may still be in flight across subnets and so pass its deadline. user2's
    // canister would also then ignore the escrow canister's notification that the swap expired.
    wait_for_direct_chat(env, &user2, user1.user_id);

    env.advance_time(Duration::from_millis(DAY_IN_MS));
    // Long enough for the refund to be made and then user2's and user1's canisters to be notified,
    // even across subnets
    tick_many(env, 30);

    // The deposit was refunded, less the fees for approving, depositing and refunding it
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.chat_ledger, &user1),
        original_chat_balance - (3 * CHAT_TRANSFER_FEE)
    );

    let user1_event = client::user::happy_path::events_by_index(env, &user1, user2.user_id, vec![1.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        user1_event,
        |status| matches!(status, P2PSwapStatus::Expired(e) if e.token0_txn_out.is_some()),
    );

    let user2_event = client::user::happy_path::events_by_index(env, &user2, user1.user_id, vec![1.into()])
        .events
        .pop()
        .unwrap()
        .event;

    verify_swap_status(
        user2_event,
        |status| matches!(status, P2PSwapStatus::Expired(e) if e.token0_txn_out.is_some()),
    );

    // The clock was advanced by a day
    wrapper.discard();
}

#[test_case(false)]
#[test_case(true)]
fn p2p_swap_blocked_if_token_disabled(input_token: bool) {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user = client::register_diamond_user(env, canister_ids, *controller);
    client::user_index::happy_path::add_platform_operator(env, *controller, canister_ids.user_index, user.user_id);

    let group_id = client::user::happy_path::create_group(env, &user, &random_string(), true, true);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user, 1_100_000_000);

    let message_id = random_from_u128();

    client::registry::set_token_enabled(
        env,
        user.principal,
        canister_ids.registry,
        &registry_canister::set_token_enabled::Args {
            ledger_canister_id: if input_token { canister_ids.icp_ledger } else { canister_ids.chat_ledger },
            enabled: false,
        },
    );

    let send_message_response = client::group::send_message_with_transfer(
        env,
        &user,
        group_id,
        group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id,
            content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
                token0: icp_token_info(),
                token0_amount: 1_000_000_000,
                token1: chat_token_info(),
                token1_amount: 10_000_000_000,
                expires_in: DAY_IN_MS,
                caption: None,
                from_account: None,
            }),
            sender_name: user.username(),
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

    // Re-enable token so that other tests aren't affected
    client::registry::set_token_enabled(
        env,
        user.principal,
        canister_ids.registry,
        &registry_canister::set_token_enabled::Args {
            ledger_canister_id: if input_token { canister_ids.icp_ledger } else { canister_ids.chat_ledger },
            enabled: true,
        },
    );

    if let group_canister::send_message_v2::Response::Error(error) = send_message_response {
        assert!(
            error
                .message()
                .is_some_and(|m| m.contains(if input_token { "Input" } else { "Output" }))
        );
    } else {
        panic!("Unexpected response: {send_message_response:?}");
    }
}

// Offering a swap in a direct chat takes the user's funds, so it needs their PIN if they've set one
#[test]
fn offering_p2p_swap_in_direct_chat_requires_correct_pin() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);
    client::approve_user_canister(env, &user1, canister_ids.icp_ledger, 1_000_000_000 + 2 * ICP_TRANSFER_FEE);
    client::user::happy_path::set_pin_number(env, &user1, None, Some("1000".to_string()));
    let balance = |env: &PocketIc| client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1);
    let balance_before = balance(env);

    for (pin, expected_error) in [(None, OCErrorCode::PinRequired), (Some("2000"), OCErrorCode::PinIncorrect)] {
        let response =
            client::user::send_message_v2(env, user1.principal, user1.canister(), &direct_swap_offer(user2.user_id, pin));
        assert!(
            matches!(&response, multi_user_canister::send_message_v2::Response::Error(e) if e.matches_code(expected_error)),
            "{response:?}"
        );
    }
    assert_eq!(balance(env), balance_before);

    let response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &direct_swap_offer(user2.user_id, Some("1000")),
    );
    assert!(
        matches!(response, multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)),
        "{response:?}"
    );
}

// The swap is created in the Escrow canister before the deposit is made, so if the deposit fails the
// swap is cancelled, rather than left open with no message to cancel it from
#[test]
fn swap_cancelled_if_deposit_fails_in_direct_chat() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    let swaps = |env: &PocketIc, status: &str| {
        try_metrics(env, canister_ids.escrow).unwrap()["swaps"][status]
            .as_u64()
            .unwrap()
    };
    let total_before = swaps(env, "total");
    let cancelled_before = swaps(env, "cancelled");

    // User1 hasn't approved their canister to take the deposit
    let response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &direct_swap_offer(user2.user_id, None),
    );
    assert!(
        matches!(response, multi_user_canister::send_message_v2::Response::Error(_)),
        "{response:?}"
    );
    tick_many(env, 5);

    assert_eq!(swaps(env, "total"), total_before + 1);
    assert_eq!(swaps(env, "cancelled"), cancelled_before + 1);
}

// A failed call to take the deposit may still have taken it, so any deposit is refunded
#[test]
fn deposit_refunded_if_taking_it_fails_in_direct_chat() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);

    // The deposit reaches the account of the swap about to be created, whose id is the number of swaps
    // before it, but the call to take it fails as nothing is approved
    let swap_id = try_metrics(env, canister_ids.escrow).unwrap()["swaps"]["total"]
        .as_u64()
        .unwrap() as u32;
    let deposit_account = Account {
        owner: canister_ids.escrow,
        subaccount: Some(deposit_subaccount(user1.principal, swap_id)),
    };
    let deposit = 1_000_000_000 + ICP_TRANSFER_FEE;
    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, deposit_account, deposit);
    let balance = |env: &PocketIc| client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1);
    let balance_before = balance(env);

    let response = client::user::send_message_v2(
        env,
        user1.principal,
        user1.canister(),
        &direct_swap_offer(user2.user_id, None),
    );
    assert!(
        matches!(response, multi_user_canister::send_message_v2::Response::Error(_)),
        "{response:?}"
    );
    tick_many(env, 10);

    assert_eq!(balance(env), balance_before + deposit - ICP_TRANSFER_FEE);
}

fn direct_swap_offer(recipient: UserId, pin: Option<&str>) -> multi_user_canister::send_message_v2::Args {
    multi_user_canister::send_message_v2::Args {
        recipient,
        thread_root_message_index: None,
        message_id: random_from_u128(),
        content: MessageContentInitial::P2PSwap(P2PSwapContentInitial {
            token0: icp_token_info(),
            token0_amount: 1_000_000_000,
            token1: chat_token_info(),
            token1_amount: 10_000_000_000,
            expires_in: DAY_IN_MS,
            caption: None,
            from_account: None,
        }),
        replies_to: None,
        forwarding: false,
        block_level_markdown: false,
        message_filter_failed: None,
        pin: pin.map(|p| p.to_string().into()),
        og_previews: Vec::new(),
    }
}

#[test]
fn p2p_swap_rejected_for_non_diamond_user() {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let diamond_user = client::register_diamond_user(env, canister_ids, *controller);
    let user = client::register_user(env, canister_ids);

    // The Diamond check runs before any transfer, so the non-Diamond sender needs no funds
    let swap_content = || {
        MessageContentInitial::P2PSwap(P2PSwapContentInitial {
            token0: icp_token_info(),
            token0_amount: 1_000_000_000,
            token1: chat_token_info(),
            token1_amount: 10_000_000_000,
            expires_in: DAY_IN_MS,
            caption: None,
            from_account: None,
        })
    };

    // Direct chat
    let direct_response = client::user::send_message_v2(
        env,
        user.principal,
        user.canister(),
        &multi_user_canister::send_message_v2::Args {
            recipient: diamond_user.user_id,
            thread_root_message_index: None,
            message_id: random_from_u128(),
            content: swap_content(),
            replies_to: None,
            forwarding: false,
            block_level_markdown: false,
            message_filter_failed: None,
            pin: None,
            og_previews: Vec::new(),
        },
    );
    assert!(
        matches!(&direct_response, multi_user_canister::send_message_v2::Response::Error(e) if e.matches_code(OCErrorCode::NotDiamondMember)),
        "{direct_response:?}"
    );

    // Group
    let group_id = client::user::happy_path::create_group(env, &diamond_user, &random_string(), true, true);
    client::group::happy_path::join_group(env, user.principal, group_id);
    tick_many(env, 5);

    let group_response = client::group::send_message_v2(
        env,
        user.principal,
        group_id.into(),
        &group_canister::send_message_v2::Args {
            thread_root_message_index: None,
            message_id: random_from_u128(),
            content: swap_content(),
            sender_name: user.username(),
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
    assert!(
        matches!(&group_response, group_canister::send_message_v2::Response::Error(e) if e.matches_code(OCErrorCode::NotDiamondMember)),
        "{group_response:?}"
    );

    // Channel
    let community_id =
        client::user::happy_path::create_community(env, &diamond_user, &random_string(), true, vec![random_string()]);
    let channel_id = client::community::happy_path::summary(env, diamond_user.principal, community_id)
        .channels
        .first()
        .unwrap()
        .channel_id;
    client::community::happy_path::join_community(env, user.principal, community_id);
    tick_many(env, 5);

    let channel_response = client::community::send_message(
        env,
        user.principal,
        community_id.into(),
        &community_canister::send_message::Args {
            channel_id,
            thread_root_message_index: None,
            message_id: random_from_u128(),
            content: swap_content(),
            sender_name: user.username(),
            sender_display_name: None,
            sender_avatar_id: None,
            replies_to: None,
            mentioned: Vec::new(),
            block_level_markdown: false,
            community_rules_accepted: None,
            channel_rules_accepted: None,
            message_filter_failed: None,
            forwarding: false,
            new_achievement: false,
            og_previews: Vec::new(),
        },
    );
    assert!(
        matches!(&channel_response, community_canister::send_message::Response::Error(e) if e.matches_code(OCErrorCode::NotDiamondMember)),
        "{channel_response:?}"
    );
}

enum SwapChat {
    Direct,
    Group,
    Channel,
}

// Anyone can create a swap in the escrow canister naming any message as its location and the
// canister holding that message as the one to notify. Cancelling such a swap must leave the status
// of the swap actually on the message unchanged.
#[test_case(SwapChat::Direct)]
#[test_case(SwapChat::Group)]
#[test_case(SwapChat::Channel)]
fn cancelling_other_swap_naming_message_leaves_swap_unchanged(swap_chat: SwapChat) {
    let mut wrapper = ENV.deref().get();
    let TestEnv {
        env,
        canister_ids,
        controller,
        ..
    } = wrapper.env();

    let user1 = client::register_diamond_user(env, canister_ids, *controller);
    let user2 = client::register_user(env, canister_ids);
    let attacker = random_principal();

    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, &user1, 1_100_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.chat_ledger, &user2, 11_000_000_000);
    client::ledger::happy_path::transfer(env, *controller, canister_ids.icp_ledger, attacker, 100_000_000);

    client::approve_user_canister(env, &user1, canister_ids.icp_ledger, 1_000_000_000 + 2 * ICP_TRANSFER_FEE);

    let message_id = random_from_u128();
    let content = MessageContentInitial::P2PSwap(P2PSwapContentInitial {
        token0: icp_token_info(),
        token0_amount: 1_000_000_000,
        token1: chat_token_info(),
        token1_amount: 10_000_000_000,
        expires_in: DAY_IN_MS,
        caption: None,
        from_account: None,
    });

    let (chat, canister_to_notify) = match swap_chat {
        SwapChat::Direct => {
            let response = client::user::send_message_v2(
                env,
                user1.principal,
                user1.canister(),
                &multi_user_canister::send_message_v2::Args {
                    recipient: user2.user_id,
                    thread_root_message_index: None,
                    message_id,
                    content,
                    replies_to: None,
                    forwarding: false,
                    block_level_markdown: false,
                    message_filter_failed: None,
                    pin: None,
                    og_previews: Vec::new(),
                },
            );
            assert!(
                matches!(response, multi_user_canister::send_message_v2::Response::TransferSuccessV2(_)),
                "{response:?}"
            );
            (Chat::Direct(user2.user_id.into()), user1.canister())
        }
        SwapChat::Group => {
            let group_id = client::user::happy_path::create_group(env, &user1, &random_string(), true, true);
            client::group::happy_path::join_group(env, user2.principal, group_id);

            let response = client::group::send_message_with_transfer(
                env,
                &user1,
                group_id,
                group_canister::send_message_v2::Args {
                    thread_root_message_index: None,
                    message_id,
                    content,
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
            assert!(
                matches!(response, group_canister::send_message_v2::Response::Success(_)),
                "{response:?}"
            );
            (Chat::Group(group_id), group_id.into())
        }
        SwapChat::Channel => {
            let community_id =
                client::user::happy_path::create_community(env, &user1, &random_string(), true, vec![random_string()]);
            let channel_id = client::community::happy_path::summary(env, user1.principal, community_id)
                .channels
                .first()
                .unwrap()
                .channel_id;
            client::community::happy_path::join_community(env, user2.principal, community_id);

            let response = client::community::send_message_with_transfer(
                env,
                &user1,
                community_id,
                community_canister::send_message::Args {
                    channel_id,
                    thread_root_message_index: None,
                    message_id,
                    content,
                    sender_name: user1.username(),
                    sender_display_name: None,
                    sender_avatar_id: None,
                    replies_to: None,
                    mentioned: Vec::new(),
                    block_level_markdown: false,
                    community_rules_accepted: None,
                    channel_rules_accepted: None,
                    message_filter_failed: None,
                    forwarding: false,
                    new_achievement: false,
                    og_previews: Vec::new(),
                },
            );
            assert!(
                matches!(response, community_canister::send_message::Response::Success(_)),
                "{response:?}"
            );
            (Chat::Channel(community_id, channel_id), community_id.into())
        }
    };

    env.tick();

    // The attacker creates a swap naming the existing swap's message, offered on behalf of its
    // creator so that the notification is routed to their chat, then funds it so that cancelling it
    // triggers a refund and with it a notification
    let other_swap_amount = 10_000_000;
    let other_swap = client::escrow::create_swap(
        env,
        attacker,
        canister_ids.escrow,
        &escrow_canister::create_swap::Args {
            location: P2PSwapLocation::from_message(chat, None, message_id),
            token0: icp_token_info(),
            token0_amount: other_swap_amount,
            token0_principal: Some(user1.principal),
            token1: chat_token_info(),
            token1_amount: 10_000_000,
            token1_principal: None,
            expires_at: now_millis(env) + DAY_IN_MS,
            additional_admins: Vec::new(),
            canister_to_notify: Some(canister_to_notify),
            is_public: false,
        },
    );
    let escrow_canister::create_swap::Response::Success(other_swap) = other_swap else {
        panic!("'create_swap' error: {other_swap:?}");
    };

    client::ledger::happy_path::transfer(
        env,
        attacker,
        canister_ids.icp_ledger,
        icrc1::Account {
            owner: canister_ids.escrow,
            subaccount: Some(escrow_canister::deposit_subaccount(user1.principal, other_swap.id)),
        },
        other_swap_amount + icp_token_info().fee,
    );
    client::escrow::happy_path::notify_deposit(env, attacker, canister_ids.escrow, other_swap.id, Some(user1.principal));

    let user1_icp_balance = client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1);

    client::escrow::happy_path::cancel_swap(env, attacker, canister_ids.escrow, other_swap.id);

    tick_many(env, 10);

    // The refund is made before the notification is sent, so this confirms the attack ran
    assert_eq!(
        client::ledger::happy_path::balance_of(env, canister_ids.icp_ledger, &user1),
        user1_icp_balance + other_swap_amount
    );

    let swap_event = |env: &mut PocketIc, user: &User| {
        match chat {
            Chat::Direct(_) => {
                let other_user_id = if user.user_id == user1.user_id { user2.user_id } else { user1.user_id };
                client::user::happy_path::events_by_index(env, user, other_user_id, vec![1.into()])
            }
            Chat::Group(group_id) => client::group::happy_path::events_by_index(env, user, group_id, vec![2.into()]),
            Chat::Channel(community_id, channel_id) => {
                client::community::happy_path::events_by_index(env, user, community_id, channel_id, vec![2.into()])
            }
        }
        .events
        .pop()
        .unwrap()
        .event
    };

    for user in [&user1, &user2] {
        verify_swap_status(swap_event(env, user), |status| matches!(status, P2PSwapStatus::Open));
    }

    // The swap can still be accepted and completed, user2 having approved their canister to deposit
    // their side of it from their wallet
    client::approve_user_canister(env, &user2, canister_ids.chat_ledger, 10_000_000_000 + 2 * CHAT_TRANSFER_FEE);
    match chat {
        Chat::Direct(_) => {
            let response = client::user::accept_p2p_swap(
                env,
                user2.principal,
                user2.canister(),
                &multi_user_canister::accept_p2p_swap::Args {
                    user_id: user1.user_id,
                    thread_root_message_index: None,
                    message_id,
                    pin: None,
                    from_account: None,
                },
            );
            assert!(
                matches!(response, multi_user_canister::accept_p2p_swap::Response::Success(_)),
                "{response:?}"
            );
        }
        Chat::Group(group_id) => {
            let response = client::group::accept_p2p_swap(
                env,
                user2.principal,
                group_id.into(),
                &group_canister::accept_p2p_swap::Args {
                    thread_root_message_index: None,
                    message_id,
                    pin: None,
                    new_achievement: false,
                    from_account: None,
                },
            );
            assert!(
                matches!(response, group_canister::accept_p2p_swap::Response::Success(_)),
                "{response:?}"
            );
        }
        Chat::Channel(community_id, channel_id) => {
            let response = client::community::accept_p2p_swap(
                env,
                user2.principal,
                community_id.into(),
                &community_canister::accept_p2p_swap::Args {
                    channel_id,
                    thread_root_message_index: None,
                    message_id,
                    pin: None,
                    new_achievement: false,
                    from_account: None,
                },
            );
            assert!(
                matches!(response, community_canister::accept_p2p_swap::Response::Success(_)),
                "{response:?}"
            );
        }
    }

    tick_many(env, 10);

    for user in [&user1, &user2] {
        verify_swap_status(
            swap_event(env, user),
            |status| matches!(status, P2PSwapStatus::Completed(c) if c.accepted_by == user2.user_id),
        );
    }
}

pub(crate) fn verify_swap_status<F: FnOnce(&P2PSwapStatus) -> bool>(event: ChatEvent, predicate: F) {
    let ChatEvent::Message(m) = event else {
        panic!("Event is not a message. Event: {event:?}")
    };

    let MessageContent::P2PSwap(p) = m.content else {
        panic!("Message is not a P2PSwap. Message: {:?}", m.content)
    };

    assert!(predicate(&p.status), "{:?}", p.status);
}

// The account `canister_id` pulls from under the user's spender subaccount
fn spender(user: &User, canister_id: types::CanisterId) -> icrc_ledger_types::icrc1::account::Account {
    icrc_ledger_types::icrc1::account::Account {
        owner: canister_id,
        subaccount: Some(ledger_utils::spender_subaccount(user.principal)),
    }
}
