use crate::client::register_user_and_include_auth;
use crate::env::ENV;
use crate::{CanisterIds, TestEnv, client};
use candid::Principal;
use constants::NANOS_PER_MILLISECOND;
use itertools::Itertools;
use oc_error_codes::OCErrorCode;
use pocket_ic::PocketIc;
use rand::random;
use std::ops::Deref;
use std::time::Duration;
use test_case::test_case;
use testing::rng::{random_internet_identity_principal, random_string};
use types::{Delegation, Empty, SignedDelegation};

#[test_case(false)]
#[test_case(true)]
fn link_and_unlink_auth_identities(delay: bool) {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    let (user1, user1_auth) = register_user_and_include_auth(env, canister_ids);
    let (user2_auth_principal, user2_public_key) = random_internet_identity_principal();

    let session_key2 = random::<[u8; 32]>().to_vec();

    client::identity::happy_path::initiate_identity_link(
        env,
        user2_auth_principal,
        canister_ids.identity,
        user2_public_key,
        true,
        user1_auth.auth_principal(),
    );

    if delay {
        env.advance_time(Duration::from_secs(301));
    }

    let approve_identity_link_response = client::identity::approve_identity_link(
        env,
        user1_auth.auth_principal(),
        canister_ids.identity,
        &identity_canister::approve_identity_link::Args {
            delegation: user1_auth.auth_delegation.clone(),
            public_key: user1_auth.auth_delegation.delegation.pubkey.clone(),
            link_initiated_by: user2_auth_principal,
        },
    );

    match approve_identity_link_response {
        identity_canister::approve_identity_link::Response::Success if !delay => {
            let prepare_delegation_response = client::identity::happy_path::prepare_delegation(
                env,
                user2_auth_principal,
                canister_ids.identity,
                session_key2,
            );

            let oc_principal2 = Principal::self_authenticating(prepare_delegation_response.user_key);

            assert_eq!(user1.principal, oc_principal2);
        }
        identity_canister::approve_identity_link::Response::Error(e)
            if delay && e.matches_code(OCErrorCode::DelegationTooOld) => {}
        response => panic!("{response:?}"),
    };

    if delay {
        return;
    }

    let remove_identity_link_response = client::identity::remove_identity_link(
        env,
        user1_auth.auth_principal(),
        canister_ids.identity,
        &identity_canister::remove_identity_link::Args {
            linked_principal: user2_auth_principal,
        },
    );

    match remove_identity_link_response {
        identity_canister::remove_identity_link::Response::Success => {
            let response =
                client::identity::check_auth_principal_v2(env, user2_auth_principal, canister_ids.identity, &Empty {});

            assert!(matches!(
                response,
                identity_canister::check_auth_principal_v2::Response::NotFound
            ));
        }
        response => panic!("{response:?}"),
    }
}

#[test]
fn link_identities_via_qr_code() {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    let (_, user1_auth) = register_user_and_include_auth(env, canister_ids);
    let (user2_auth_principal, user2_public_key) = random_internet_identity_principal();
    let link_code = random();

    client::identity::happy_path::initiate_identity_link_via_qr_code(env, &user1_auth, canister_ids.identity, link_code);
    client::identity::happy_path::accept_identity_link_via_qr_code(
        env,
        user2_auth_principal,
        canister_ids.identity,
        link_code,
        user2_public_key,
        true,
    );

    let auth_principals =
        client::identity::happy_path::auth_principals(env, user1_auth.auth_principal(), canister_ids.identity);

    assert_eq!(auth_principals.len(), 2);
}

#[test_case(false)]
#[test_case(true)]
fn flag_ii_principal(is_ii_principal: bool) {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    let (auth_principal, public_key) = if is_ii_principal {
        random_internet_identity_principal()
    } else {
        let (a, p, _) = sign_in_with_email(env, canister_ids);
        (a, p)
    };

    let session_key = random::<[u8; 32]>().to_vec();

    client::identity::happy_path::create_identity(
        env,
        auth_principal,
        canister_ids.identity,
        public_key.clone(),
        session_key.clone(),
        is_ii_principal,
    );

    let auth_principals_response = client::identity::happy_path::auth_principals(env, auth_principal, canister_ids.identity);

    assert_eq!(auth_principals_response.len(), 1);
    assert_eq!(auth_principals_response.first().unwrap().is_ii_principal, is_ii_principal);
}

#[test]
fn auth_principals_returns_all_linked_principals() {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    let (_, user_auth) = register_user_and_include_auth(env, canister_ids);

    let mut auth_principals = vec![user_auth.auth_principal()];

    for _ in 0..3 {
        let (auth_principal, public_key, _) = sign_in_with_email(env, canister_ids);

        client::identity::happy_path::initiate_identity_link(
            env,
            auth_principal,
            canister_ids.identity,
            public_key,
            false,
            user_auth.auth_principal(),
        );
        client::identity::happy_path::approve_identity_link(
            env,
            user_auth.auth_principal(),
            canister_ids.identity,
            user_auth.auth_delegation.clone(),
            user_auth.auth_public_key.clone(),
            auth_principal,
        );

        auth_principals.push(auth_principal);
    }

    for principal in [user_auth.oc_principal()].into_iter().chain(auth_principals.clone()) {
        let auth_principals_response = client::identity::happy_path::auth_principals(env, principal, canister_ids.identity);
        assert_eq!(
            auth_principals_response.into_iter().map(|p| p.principal).collect_vec(),
            auth_principals
        );
    }
}

// Invariant: an email given when registering isn't a way to sign in to the account. Only its owner
// can make it one, by signing in with it and linking it
#[test]
fn an_email_given_when_registering_is_not_linked_to_the_account() {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    let email = format!("{}@test.com", random_string());
    let (auth_principal, public_key) = random_internet_identity_principal();
    let identity = client::identity::happy_path::create_identity(
        env,
        auth_principal,
        canister_ids.identity,
        public_key,
        random::<[u8; 32]>().to_vec(),
        true,
    );
    let local_user_index = client::user_index::happy_path::user_registration_canister(env, canister_ids.user_index);
    let oc_principal = Principal::self_authenticating(&identity.user_key);
    let response = client::local_user_index::register_user(
        env,
        oc_principal,
        local_user_index,
        &local_user_index_canister::register_user::Args {
            username: random_string(),
            referral_code: None,
            public_key: identity.user_key,
            email: Some(email.clone()),
            multi_user_canister_id: None,
        },
    );
    assert!(matches!(
        response,
        local_user_index_canister::register_user::Response::Success(_)
    ));
    crate::utils::tick_many(env, 10);

    let (email_principal, ..) = sign_in_with_email_as(env, canister_ids, email);

    let response = client::identity::check_auth_principal_v2(env, email_principal, canister_ids.identity, &Empty {});
    assert!(matches!(
        response,
        identity_canister::check_auth_principal_v2::Response::NotFound
    ));
}

pub(crate) fn sign_in_with_email(env: &mut PocketIc, canister_ids: &CanisterIds) -> (Principal, Vec<u8>, SignedDelegation) {
    sign_in_with_email_as(env, canister_ids, format!("{}@test.com", random_string()))
}

fn sign_in_with_email_as(
    env: &mut PocketIc,
    canister_ids: &CanisterIds,
    email: String,
) -> (Principal, Vec<u8>, SignedDelegation) {
    let session_key = random::<[u8; 32]>().to_vec();

    let generate_magic_link_response = client::sign_in_with_email::generate_magic_link(
        env,
        Principal::anonymous(),
        canister_ids.sign_in_with_email,
        &sign_in_with_email_canister::generate_magic_link::Args {
            email: email.clone(),
            session_key: session_key.clone(),
            max_time_to_live: None,
        },
    );

    let sign_in_with_email_canister::generate_magic_link::Response::Success(generate_magic_link_success) =
        generate_magic_link_response
    else {
        panic!("{generate_magic_link_response:?}");
    };

    let magic_link = sign_in_with_email_test_utils::generate_magic_link(
        &email,
        session_key.clone(),
        generate_magic_link_success.created * NANOS_PER_MILLISECOND,
        generate_magic_link_success.expiration,
        generate_magic_link_success.code,
    );

    let handle_magic_link_response = client::sign_in_with_email::handle_magic_link(
        env,
        Principal::anonymous(),
        canister_ids.sign_in_with_email,
        &sign_in_with_email_canister::handle_magic_link::Args {
            link: format!("{}&c={}", magic_link.build_querystring(), magic_link.magic_link.code()),
        },
    );
    assert!(matches!(
        handle_magic_link_response,
        sign_in_with_email_canister::handle_magic_link::Response::Success
    ));

    let get_delegation_response = client::sign_in_with_email::get_delegation(
        env,
        Principal::anonymous(),
        canister_ids.sign_in_with_email,
        &sign_in_with_email_canister::get_delegation::Args {
            email: email.to_string(),
            session_key,
            expiration: generate_magic_link_success.expiration,
        },
    );

    let sign_in_with_email_canister::get_delegation::Response::Success(delegation) = get_delegation_response else {
        panic!("{get_delegation_response:?}");
    };

    let principal = Principal::self_authenticating(&generate_magic_link_success.user_key);
    let public_key = generate_magic_link_success.user_key;
    let delegation = SignedDelegation {
        delegation: Delegation {
            pubkey: delegation.delegation.pubkey,
            expiration: delegation.delegation.expiration,
        },
        signature: delegation.signature,
    };

    (principal, public_key, delegation)
}
