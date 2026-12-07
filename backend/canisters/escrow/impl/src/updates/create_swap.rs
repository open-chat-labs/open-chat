use crate::model::swaps::latest_allowed_expiry;
use crate::timer_job_types::{ExpireSwapJob, TimerJob};
use crate::{Data, RuntimeState, deposit_address, mutate_state};
use candid::Principal;
use canister_api_macros::update;
use canister_tracing_macros::trace;
use constants::{DAY_IN_MS, P2P_SWAP_MAX_EXPIRY};
use escrow_canister::create_swap::{Response::*, *};
use types::TimestampMillis;

#[update(candid = true, msgpack = true)]
#[trace]
fn create_swap(args: Args) -> Response {
    mutate_state(|state| create_swap_impl(args, state))
}

fn create_swap_impl(args: Args, state: &mut RuntimeState) -> Response {
    let now = state.env.now();
    let caller = state.env.caller();

    if let Err(error) = validate_swap(&args, now, caller, &state.data) {
        return InvalidSwap(error);
    }

    let expires_at = args.expires_at;
    let token0_principal = args.token0_principal.unwrap_or(caller);
    let token1_principal = args.token1_principal;
    let id = state.data.swaps.push(caller, args, now);
    state
        .data
        .timer_jobs
        .enqueue_job(TimerJob::ExpireSwap(Box::new(ExpireSwapJob { swap_id: id })), expires_at, now);

    let escrow_canister_id = state.env.canister_id();

    Success(SuccessResult {
        id,
        token0_deposit_address: deposit_address(token0_principal, id, escrow_canister_id),
        token1_deposit_address: token1_principal.map(|principal| deposit_address(principal, id, escrow_canister_id)),
    })
}

fn validate_swap(args: &Args, now: TimestampMillis, caller: Principal, data: &Data) -> Result<(), String> {
    let offerer = args.token0_principal.unwrap_or(caller);

    if args.token0.ledger == args.token1.ledger {
        Err("Input token must be different to output token".to_string())
    } else if args.token0_amount == 0 {
        Err("Input amount cannot be 0".to_string())
    } else if args.token1_amount == 0 {
        Err("Output amount cannot be 0".to_string())
    } else if args.token0_amount.checked_add(args.token0.fee).is_none() {
        Err("Input amount is too large".to_string())
    } else if args.token1_amount.checked_add(args.token1.fee).is_none() {
        Err("Output amount is too large".to_string())
    } else if args.expires_at < now {
        Err("Expiry cannot be in the past".to_string())
    } else if args.expires_at > latest_allowed_expiry(now) {
        Err(format!(
            "Expiry cannot be more than {} days away",
            P2P_SWAP_MAX_EXPIRY / DAY_IN_MS
        ))
    } else if data.disabled_tokens.contains(&args.token0.ledger) {
        Err("Input token is disabled for swaps".to_string())
    } else if data.disabled_tokens.contains(&args.token1.ledger) {
        Err("Output token is disabled for swaps".to_string())
    } else if Some(offerer) == args.token1_principal {
        Err("The offerer cannot also be the accepter".to_string())
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use types::{CanisterId, Chat, P2PSwapLocation, TokenInfo};

    const FEE: u128 = 10_000;

    fn swap(token0_amount: u128, token1_amount: u128) -> Args {
        let token = |id: u8| TokenInfo {
            symbol: format!("T{id}"),
            ledger: CanisterId::from_slice(&[id]),
            decimals: 8,
            fee: FEE,
        };
        Args {
            location: P2PSwapLocation::from_message(Chat::Direct(Principal::from_slice(&[9]).into()), None, 0u64.into()),
            token0: token(1),
            token0_amount,
            token0_principal: None,
            token1: token(2),
            token1_amount,
            token1_principal: None,
            expires_at: 1000,
            additional_admins: Vec::new(),
            canister_to_notify: None,
            is_public: false,
        }
    }

    fn validate(args: &Args) -> Result<(), String> {
        let data = Data::new(Principal::anonymous(), Principal::anonymous(), true);
        validate_swap(args, 0, Principal::from_slice(&[8]), &data)
    }

    // Invariant: a swap's amount plus its ledger fee must be a valid token amount
    #[test]
    fn swap_amount_plus_fee_must_be_a_valid_amount() {
        assert!(validate(&swap(u128::MAX - FEE, 1)).is_ok());
        assert!(validate(&swap(u128::MAX - FEE + 1, 1)).is_err());
        assert!(validate(&swap(1, u128::MAX - FEE + 1)).is_err());
    }
}
