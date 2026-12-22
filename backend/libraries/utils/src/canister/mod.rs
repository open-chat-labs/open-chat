use ic_cdk::call::{Error, RejectCode};
use std::cmp::Ordering;
use types::{BuildVersion, C2CError, C2CRetryPolicy, CanisterId, Milliseconds, UpgradesFilter};

mod canisters_requiring_upgrade;
mod chunk_store;
mod create;
mod delete;
mod deposit_cycles;
mod filtered_upgrades;
mod info;
mod install;
mod pool;
mod raw_rand;
mod start;
mod status;
mod stop;
mod uninstall;
mod update_settings;

pub use canisters_requiring_upgrade::*;
pub use chunk_store::*;
use constants::{MINUTE_IN_MS, SECOND_IN_MS};
pub use create::*;
pub use delete::*;
pub use deposit_cycles::*;
pub use filtered_upgrades::*;
pub use info::*;
pub use install::*;
pub use pool::*;
pub use raw_rand::*;
pub use start::*;
pub use status::*;
pub use stop::*;
pub use uninstall::*;
pub use update_settings::*;

pub fn is_out_of_cycles_error(reject_code: RejectCode, message: &str) -> bool {
    matches!(reject_code, RejectCode::SysTransient) && message.contains("out of cycles")
}

// The reject message for this case doesn't always include the `IC0512` code, so also match on
// the message text. Newer replicas reject a non-controller's `canister_status` with their own text.
pub fn is_invalid_controller_error(reject_code: RejectCode, message: &str) -> bool {
    matches!(reject_code, RejectCode::CanisterError)
        && (message.contains("IC0512")
            || message.contains("can control it")
            || message.contains("is not allowed to read the canister status"))
}

// Returns `Some(delay)` if the call should be retried, else `None`.
pub fn delay_if_should_retry_failed_c2c_call(error: &C2CError) -> Option<Milliseconds> {
    match error.retry_policy() {
        C2CRetryPolicy::DoNotRetry => None,
        C2CRetryPolicy::RetryImmediately => Some(0),
        C2CRetryPolicy::RetryAfterShortDelay => Some(10 * SECOND_IN_MS),
        C2CRetryPolicy::RetryAfterDelay => Some(5 * MINUTE_IN_MS),
    }
}

// For a call to a method which not every live version of the callee has yet. A missing method is
// otherwise not retried, but here it will appear once the callee is upgraded, so keep retrying until
// it has been.
pub fn delay_if_should_retry_failed_c2c_call_to_new_method(error: &C2CError) -> Option<Milliseconds> {
    if error.is_method_not_found() {
        Some(5 * MINUTE_IN_MS)
    } else {
        delay_if_should_retry_failed_c2c_call(error)
    }
}

// A canister which has been uninstalled still exists, so the call is not rejected with
// `DestinationInvalid` - it fails with `CanisterError`, which we otherwise cannot tell apart from
// the callee trapping. The `IC0537` code identifies it, but the IC does not expose the fine grained
// error codes to canisters, so it is only ever in the reject message at the replica's discretion.
// The reject text itself is "...contains no Wasm module.", so match on that too.
// The IC charges for executing a call before it looks for the Wasm module though, so a canister
// which has been uninstalled because it ran out of cycles fails the call as being out of cycles
// instead, which this cannot tell apart from one which is merely frozen.
pub fn is_target_canister_uninstalled_or_deleted(reject_code: RejectCode, message: &str) -> bool {
    match reject_code {
        RejectCode::DestinationInvalid => true,
        RejectCode::CanisterError => message.contains("IC0537") || message.contains("no Wasm module"),
        _ => false,
    }
}

// Whether a failed c2c call may have been run by the callee nonetheless, which only failures showing
// that it never was rule out. A callee which traps after awaiting has committed what it did before
// then (eg. a ledger which awaits the archiving of its blocks has made the transfer), and so has one
// whose response couldn't be decoded (a `CanisterError` too, see `canister_client::make_c2c_call`) or
// was lost (`SysUnknown`). A call which mustn't take effect twice is only safe to retry if this
// returns false.
pub fn callee_may_have_run(error: &C2CError) -> bool {
    let never_ran = match error.reject_code() {
        // The call couldn't be made, or the callee couldn't take it, eg. as it is out of cycles
        RejectCode::SysTransient | RejectCode::DestinationInvalid => true,
        // The callee is stopped (the only failure given `RetryAfterShortDelay`, see
        // `C2CRetryPolicy::from_cdk_error`), has no Wasm module, or has no such method
        RejectCode::CanisterError => {
            error.retry_policy() == C2CRetryPolicy::RetryAfterShortDelay
                || is_target_canister_uninstalled_or_deleted(error.reject_code(), error.message())
                || error.is_method_not_found()
        }
        _ => false,
    };
    !never_ran
}

// Whether a call to a user's old id, which was a User canister's id, failed in a way it does once
// they have been migrated to a MultiUser canister: the old canister is uninstalled, then briefly
// installed with the cycles refunder, or the call relay if the user moves their funds out of it,
// neither of which has any of the User canister's methods, and then uninstalled again. A User
// canister uninstalled after running out of cycles, as a deleted user's may be, fails the call as
// being out of cycles instead. A caller finding any of these checks whether the user has been
// migrated, so that it can send the call on to them, or is no longer a user at all.
pub fn is_user_canister_possibly_migrated(error: &C2CError) -> bool {
    is_target_canister_uninstalled_or_deleted(error.reject_code(), error.message())
        || is_out_of_cycles_error(error.reject_code(), error.message())
        || error.is_method_not_found()
}

// Rejects an update call made while the canister is frozen. It traps rather than returning an
// error, since a trap is a `CanisterError`, which the queues sending events to the canister retry,
// whereas a reject from a guard is a `CanisterReject`, which they drop.
pub fn trap_if_frozen(is_frozen: bool) {
    if is_frozen {
        ic_cdk::trap("Canister is frozen");
    }
}

pub fn should_perform_upgrade(
    canister_id: CanisterId,
    current: BuildVersion,
    next: BuildVersion,
    filter: &UpgradesFilter,
    test_mode: bool,
) -> bool {
    match current.cmp(&next) {
        Ordering::Less => {}
        Ordering::Greater if test_mode => {}
        _ => return false,
    };

    if filter.exclude.contains(&canister_id) {
        false
    } else if filter.versions.is_empty() && filter.include.is_empty() {
        true
    } else {
        filter.versions.contains(&current) || filter.include.contains(&canister_id)
    }
}

pub fn convert_cdk_error(canister_id: CanisterId, method_name: &'static str, error: Error) -> C2CError {
    C2CError::from_cdk_error(canister_id, method_name, error)
}

#[cfg(test)]
mod tests {
    use super::*;

    // The reject text as the replica actually sends it, captured in
    // `frontend/openchat-agent/src/services/error.spec.ts`. The `IC0537` code sits in a separate
    // field which only the frontend sees, so a canister has nothing but this text to go on.
    const NO_WASM_MODULE_REJECT_MESSAGE: &str = "...contains no Wasm module.";

    #[test]
    fn uninstalled_target_is_detected_without_the_ic_error_code() {
        assert!(is_target_canister_uninstalled_or_deleted(
            RejectCode::CanisterError,
            NO_WASM_MODULE_REJECT_MESSAGE
        ));
        // Still detected if a replica does include the code
        assert!(is_target_canister_uninstalled_or_deleted(
            RejectCode::CanisterError,
            "IC0537: whatever"
        ));
    }

    #[test]
    fn invalid_controller_is_detected_from_either_replica_message() {
        assert!(is_invalid_controller_error(
            RejectCode::CanisterError,
            "Only the controllers of the canister x can control it."
        ));
        // As sent by newer replicas for `canister_status`
        assert!(is_invalid_controller_error(
            RejectCode::CanisterError,
            "Caller x is not allowed to read the canister status"
        ));
        assert!(!is_invalid_controller_error(
            RejectCode::CanisterError,
            "trapped explicitly: something went wrong"
        ));
    }

    #[test]
    fn deleted_target_is_detected_from_the_reject_code_alone() {
        assert!(is_target_canister_uninstalled_or_deleted(RejectCode::DestinationInvalid, ""));
    }

    #[test]
    fn a_trapping_target_is_not_mistaken_for_an_uninstalled_one() {
        assert!(!is_target_canister_uninstalled_or_deleted(
            RejectCode::CanisterError,
            "trapped explicitly: something went wrong"
        ));
        assert!(!is_target_canister_uninstalled_or_deleted(
            RejectCode::SysTransient,
            "Canister x is out of cycles"
        ));
    }

    #[test]
    fn a_user_canister_may_have_been_migrated_if_uninstalled_deleted_out_of_cycles_or_missing_the_method() {
        let error =
            |reject_code, message: &str| C2CError::new(CanisterId::anonymous(), "method", reject_code, message.to_string());

        assert!(is_user_canister_possibly_migrated(&error(
            RejectCode::CanisterError,
            NO_WASM_MODULE_REJECT_MESSAGE
        )));
        assert!(is_user_canister_possibly_migrated(&error(RejectCode::DestinationInvalid, "")));
        // As when the cycles refunder is installed in place of the User canister
        assert!(is_user_canister_possibly_migrated(&error(
            RejectCode::CanisterError,
            "Canister has no update method 'method_msgpack'"
        )));
        assert!(!is_user_canister_possibly_migrated(&error(
            RejectCode::CanisterError,
            "trapped explicitly: something went wrong"
        )));
        // As when the User canister was uninstalled after running out of cycles
        assert!(is_user_canister_possibly_migrated(&error(
            RejectCode::SysTransient,
            "IC0207: Canister x is out of cycles"
        )));
        assert!(!is_user_canister_possibly_migrated(&error(
            RejectCode::SysTransient,
            "Canister x is busy"
        )));
        assert!(!is_user_canister_possibly_migrated(&error(RejectCode::CanisterReject, "")));
    }

    // Which policy a given failure maps to is covered by the tests alongside
    // `C2CRetryPolicy::from_cdk_error` in the `types` crate
    #[test]
    fn delay_matches_retry_policy() {
        let error = |policy| {
            C2CError::new_with_retry_policy(CanisterId::anonymous(), "method", RejectCode::SysFatal, String::new(), policy)
        };

        assert_eq!(
            delay_if_should_retry_failed_c2c_call(&error(C2CRetryPolicy::DoNotRetry)),
            None
        );
        assert_eq!(
            delay_if_should_retry_failed_c2c_call(&error(C2CRetryPolicy::RetryImmediately)),
            Some(0)
        );
        assert_eq!(
            delay_if_should_retry_failed_c2c_call(&error(C2CRetryPolicy::RetryAfterShortDelay)),
            Some(10 * SECOND_IN_MS)
        );
        assert_eq!(
            delay_if_should_retry_failed_c2c_call(&error(C2CRetryPolicy::RetryAfterDelay)),
            Some(5 * MINUTE_IN_MS)
        );
    }

    #[test]
    fn a_missing_new_method_is_retried_until_the_callee_has_it() {
        let method_not_found = C2CError::new_with_retry_policy(
            CanisterId::anonymous(),
            "method",
            RejectCode::CanisterError,
            "Canister has no update method 'method_msgpack'".to_string(),
            C2CRetryPolicy::DoNotRetry,
        );
        assert_eq!(delay_if_should_retry_failed_c2c_call(&method_not_found), None);
        assert_eq!(
            delay_if_should_retry_failed_c2c_call_to_new_method(&method_not_found),
            Some(5 * MINUTE_IN_MS)
        );

        // Any other failure is treated as usual
        let rejected = C2CError::new(CanisterId::anonymous(), "method", RejectCode::CanisterReject, String::new());
        assert_eq!(delay_if_should_retry_failed_c2c_call_to_new_method(&rejected), None);
    }

    fn error(reject_code: RejectCode, message: &str, retry_policy: C2CRetryPolicy) -> C2CError {
        C2CError::new_with_retry_policy(
            CanisterId::anonymous(),
            "method",
            reject_code,
            message.to_string(),
            retry_policy,
        )
    }

    #[test]
    fn callee_may_have_run_if_the_failure_does_not_rule_it_out() {
        let lost = error(RejectCode::SysUnknown, "", C2CRetryPolicy::RetryImmediately);
        // As `canister_client::make_c2c_call` reports a response it can't decode
        let undecodable = error(
            RejectCode::CanisterError,
            "Deserialization error: ...",
            C2CRetryPolicy::DoNotRetry,
        );
        let trapped = error(RejectCode::CanisterError, "Canister trapped", C2CRetryPolicy::RetryAfterDelay);
        let rejected = error(RejectCode::CanisterReject, "", C2CRetryPolicy::DoNotRetry);

        for error in [lost, undecodable, trapped, rejected] {
            assert!(callee_may_have_run(&error), "{error:?}");
        }
    }

    #[test]
    fn callee_did_not_run_if_it_could_not_take_the_call() {
        let out_of_cycles = error(RejectCode::SysTransient, "", C2CRetryPolicy::RetryAfterDelay);
        let deleted = error(RejectCode::DestinationInvalid, "", C2CRetryPolicy::DoNotRetry);
        let stopped = error(
            RejectCode::CanisterError,
            "Canister x is stopped",
            C2CRetryPolicy::RetryAfterShortDelay,
        );
        let uninstalled = error(
            RejectCode::CanisterError,
            "...contains no Wasm module.",
            C2CRetryPolicy::RetryAfterDelay,
        );
        let no_such_method = error(
            RejectCode::CanisterError,
            "Canister has no update method 'icrc1_transfer'",
            C2CRetryPolicy::DoNotRetry,
        );

        for error in [out_of_cycles, deleted, stopped, uninstalled, no_such_method] {
            assert!(!callee_may_have_run(&error), "{error:?}");
        }
    }
}
