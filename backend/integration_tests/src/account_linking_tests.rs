use crate::client::register_user_and_include_auth;
use crate::env::ENV;
use crate::utils::now_millis;
use crate::{TestEnv, client};
use constants::DAY_IN_MS;
use identity_canister::WebAuthnKey;
use identity_canister::check_auth_principal_v2::Response as CheckAuthPrincipalResponse;
use identity_canister::create_account_linking_code::Response as CreateAccountLinkingCodeResponse;
use identity_canister::finalise_account_linking_with_code::Response as FinaliseAccountLinkingWithCodeResponse;
use identity_canister::verify_account_linking_code::Response as VerifyAccountLinkingCodeResponse;
use oc_error_codes::OCErrorCode;
use rand::random;
use std::ops::Deref;
use std::time::Duration;
use testing::rng::{random_internet_identity_principal, random_principal, random_webauthn_principal};
use types::Empty;

#[test]
fn test_account_linking_create_link_code() {
    let mut wrapper = ENV.deref().get();
    let TestEnv { env, canister_ids, .. } = wrapper.env();

    // Original user that will create the linking code
    let (user, user_auth) = register_user_and_include_auth(env, canister_ids);

    //
    // ---- Create a linking code ----
    //
    let create_linking_code_response = client::identity::create_account_linking_code(
        env,
        user_auth.auth_principal(),
        canister_ids.identity,
        &identity_canister::create_account_linking_code::Args {},
    );

    let created_linking_code = match create_linking_code_response {
        CreateAccountLinkingCodeResponse::Success(code) => code,
        response => panic!("'create_account_linking_code' error: {response:?}"),
    };

    assert!(created_linking_code.value.len() == 6);
    assert!(created_linking_code.is_valid(now_millis(env)));
    assert_eq!(created_linking_code.user_id, user.user_id);

    //
    // ---- Fetch the linking code again to ensure it's the same ----
    //

    let repeated_linking_code_response = client::identity::create_account_linking_code(
        env,
        user_auth.auth_principal(),
        canister_ids.identity,
        &identity_canister::create_account_linking_code::Args {},
    );

    match repeated_linking_code_response {
        CreateAccountLinkingCodeResponse::Success(repeated_linking_code) => {
            assert_eq!(repeated_linking_code, created_linking_code)
        }
        response => panic!("'create_account_linking_code' error: {response:?}"),
    };

    //
    // ---- Verify account linking code ----
    //

    // Initialise temp principal for code verification
    let temp_key_principal = random_principal();

    let verify_response = client::identity::verify_account_linking_code(
        env,
        temp_key_principal,
        canister_ids.identity,
        &identity_canister::verify_account_linking_code::Args {
            code: created_linking_code.value.clone(),
        },
    );

    match verify_response {
        VerifyAccountLinkingCodeResponse::Success(username) => {
            assert_eq!(username, user.username());
        }
        VerifyAccountLinkingCodeResponse::Error(err) => panic!("Verify linking code failed: {err:#?}"),
    }

    //
    // ---- Finalise account linking ----
    //

    // A sign-in that isn't a passkey is refused, and leaves the code to be used
    let (other_principal, other_pub_key) = random_internet_identity_principal();
    let refused_response = client::identity::finalise_account_linking_with_code(
        env,
        temp_key_principal,
        canister_ids.identity,
        &identity_canister::finalise_account_linking_with_code::Args {
            principal: other_principal,
            public_key: other_pub_key,
            session_key: random::<[u8; 32]>().to_vec(),
            max_time_to_live: None,
            webauthn_key: None,
        },
    );
    assert!(matches!(
        refused_response,
        FinaliseAccountLinkingWithCodeResponse::Error(e) if e.matches_code(OCErrorCode::InvalidPublicKey)
    ));
    assert_eq!(
        client::identity::happy_path::auth_principals(env, user_auth.auth_principal(), canister_ids.identity).len(),
        1
    );

    // Initialise new identity: the passkey made on the device given the code
    let (new_principal, new_pub_key) = random_webauthn_principal();
    let session_key = random::<[u8; 32]>().to_vec();

    let finalise_response = client::identity::finalise_account_linking_with_code(
        env,
        temp_key_principal,
        canister_ids.identity,
        &identity_canister::finalise_account_linking_with_code::Args {
            principal: new_principal,
            public_key: new_pub_key.clone(),
            session_key,
            max_time_to_live: None,
            webauthn_key: Some(WebAuthnKey {
                public_key: new_pub_key,
                credential_id: random::<[u8; 32]>().to_vec(),
                origin: "oc.app".to_string(),
                cross_platform: false,
                aaguid: [0; 16],
            }),
        },
    );

    match finalise_response {
        FinaliseAccountLinkingWithCodeResponse::Success(_) => {}
        FinaliseAccountLinkingWithCodeResponse::Error(err) => panic!("Finalise linking accounts failed: {err:#?}"),
    }

    //
    // ---- Verify that the linking is successful by querying for it ----
    //
    let auth_principals_response = client::identity::happy_path::auth_principals(env, new_principal, canister_ids.identity);

    assert_eq!(auth_principals_response.len(), 2);
    assert!(auth_principals_response.first().unwrap().is_ii_principal);
    assert!(!auth_principals_response.last().unwrap().is_ii_principal);

    //
    // ---- The session signed in this way keeps calling as the temp key ----
    //
    // Well past the old 5 minute expiry
    env.advance_time(Duration::from_millis(2 * DAY_IN_MS));
    for _ in 0..3 {
        env.tick();
    }

    let check_response = client::identity::check_auth_principal_v2(env, temp_key_principal, canister_ids.identity, &Empty {});
    assert!(matches!(check_response, CheckAuthPrincipalResponse::Success(_)));

    //
    // ---- Once the new identity is unlinked, the temp key session is no longer found ----
    //
    client::identity::happy_path::remove_identity_link(env, user_auth.auth_principal(), canister_ids.identity, new_principal);

    let check_response = client::identity::check_auth_principal_v2(env, temp_key_principal, canister_ids.identity, &Empty {});
    assert!(matches!(check_response, CheckAuthPrincipalResponse::NotFound));
}
