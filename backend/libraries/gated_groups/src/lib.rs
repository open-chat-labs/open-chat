use candid::Principal;
use std::cmp::min;
use std::collections::HashSet;
use std::iter::once;
// use ic_verifiable_credentials::issuer_api::{ArgumentValue, CredentialSpec};
// use ic_verifiable_credentials::VcFlowSigners;
use constants::{CHAT_LEDGER_CANISTER_ID, DAY_IN_MS, ICP_LEDGER_CANISTER_ID, MEMO_JOINING_FEE, NANOS_PER_MILLISECOND};
use group_community_common::{PaymentRecipient, PendingPayment, PendingPaymentReason};
use icrc_ledger_types::icrc2::transfer_from::TransferFromArgs;
use oc_error_codes::{OCError, OCErrorCode};
use sns_governance_canister::types::Neuron;
use sns_governance_canister::types::neuron::DissolveState;
use types::icrc2::TransferFromError;
use types::{
    AccessGate, AccessGateNonComposite, AccessGateScope, CanisterId, ChitEarnedGate, CompositeGate, GateCheckFailedReason,
    PaymentGate, SnsNeuronGate, TimestampMillis, TokenBalanceGate, UserId, UserIdAndPrincipal, VerifiedCredentialGate,
};

const SNS_FEE_SHARE_PERCENT: u128 = 2;

pub enum CheckIfPassesGateResult {
    Success(Vec<GatePayment>),
    Failed(GateCheckFailedReason),
    Error(OCError),
}

pub struct GatePayment {
    pub ledger_canister_id: CanisterId,
    pub amount: u128,
    pub fee: u128,
}

impl CheckIfPassesGateResult {
    pub fn success(&self) -> bool {
        matches!(self, CheckIfPassesGateResult::Success(_))
    }
}

#[derive(Clone)]
pub struct CheckGateArgs {
    pub user: UserIdAndPrincipal,
    // The ids the user had before being migrated to a MultiUser canister, ordered oldest first
    pub previous_user_ids: Vec<UserId>,
    pub diamond_membership_expires_at: Option<TimestampMillis>,
    pub this_canister: CanisterId,
    pub is_unique_person: bool,
    pub verified_credential_args: Option<CheckVerifiedCredentialGateArgs>,
    pub referred_by_member: bool,
    pub total_chit_earned: i32,
    pub composite_gate_index: Option<u8>,
    pub now: TimestampMillis,
    // Whether a payment gate may be passed by pulling its payment from the user's wallet. Only
    // when the user is joining, which is when they approve it, and when the payment is passed on
    // to the owners. A member's gate checked again as it expires is never paid, else any approval
    // they had left standing under their spender subaccount, such as one for a tip, could be spent.
    pub take_payment: bool,
}

#[derive(Clone)]
pub struct CheckVerifiedCredentialGateArgs {
    pub user_ii_principal: Principal,
    pub credential_jwts: Vec<String>,
    pub ic_root_key: Vec<u8>,
    pub ii_canister_id: CanisterId,
    pub ii_origin: String,
}

pub async fn check_if_passes_gate(gate: AccessGate, args: CheckGateArgs) -> CheckIfPassesGateResult {
    match AccessGateScope::from(gate) {
        AccessGateScope::Composite(gate) => check_composite_gate(gate, args).await,
        AccessGateScope::NonComposite(gate) => check_non_composite_gate(gate, args).await,
    }
}

// Checks the gate as `check_if_passes_gate` does, then if the user fails it, checks it again under
// each id they had before being migrated to a MultiUser canister, most recent first. A migrated
// user's tokens stay in their old canister's wallet until they next come online, so without this, a
// member who hasn't been online since would lapse from a token balance gate they still meet.
pub async fn check_if_passes_gate_under_any_id(gate: AccessGate, args: CheckGateArgs) -> CheckIfPassesGateResult {
    let mut result = check_if_passes_gate(gate.clone(), args.clone()).await;
    for &user_id in args.previous_user_ids.iter().rev() {
        if !matches!(result, CheckIfPassesGateResult::Failed(_)) {
            break;
        }
        let args = CheckGateArgs {
            user: UserIdAndPrincipal::new(user_id, args.user.principal),
            ..args.clone()
        };
        result = check_if_passes_gate(gate.clone(), args).await;
    }
    result
}

pub fn check_if_passes_gate_synchronously(gate: AccessGate, args: CheckGateArgs) -> Option<CheckIfPassesGateResult> {
    match AccessGateScope::from(gate) {
        AccessGateScope::Composite(gate) => check_composite_gate_synchronously(gate, args),
        AccessGateScope::NonComposite(gate) => check_non_composite_gate_synchronously(gate, args),
    }
}

async fn check_non_composite_gate(gate: AccessGateNonComposite, args: CheckGateArgs) -> CheckIfPassesGateResult {
    match gate {
        AccessGateNonComposite::DiamondMember => check_diamond_member_gate(args.diamond_membership_expires_at, args.now),
        AccessGateNonComposite::LifetimeDiamondMember => {
            check_lifetime_diamond_member_gate(args.diamond_membership_expires_at, args.now)
        }
        AccessGateNonComposite::UniquePerson => check_unique_person_gate(args.is_unique_person),
        AccessGateNonComposite::VerifiedCredential(g) => {
            check_verified_credential_gate(&g, args.verified_credential_args, args.now)
        }
        AccessGateNonComposite::SnsNeuron(g) => check_sns_neuron_gate(&g, &args.user, &args.previous_user_ids).await,
        AccessGateNonComposite::Payment(g) => {
            if args.take_payment {
                try_transfer_from(&g, args.user, args.this_canister, args.now).await
            } else {
                CheckIfPassesGateResult::Failed(GateCheckFailedReason::PaymentFailed(
                    TransferFromError::InsufficientAllowance { allowance: 0 },
                ))
            }
        }
        AccessGateNonComposite::TokenBalance(g) => check_token_balance_gate(&g, args.user).await,
        AccessGateNonComposite::Locked => CheckIfPassesGateResult::Failed(GateCheckFailedReason::Locked),
        AccessGateNonComposite::ReferredByMember => check_referred_by_member_gate(args.referred_by_member),
        AccessGateNonComposite::TotalChitEarned(g) => check_chit_earned_gate(&g, args.total_chit_earned),
    }
}

fn check_non_composite_gate_synchronously(
    gate: AccessGateNonComposite,
    args: CheckGateArgs,
) -> Option<CheckIfPassesGateResult> {
    match gate {
        AccessGateNonComposite::DiamondMember => Some(check_diamond_member_gate(args.diamond_membership_expires_at, args.now)),
        AccessGateNonComposite::LifetimeDiamondMember => Some(check_lifetime_diamond_member_gate(
            args.diamond_membership_expires_at,
            args.now,
        )),
        AccessGateNonComposite::UniquePerson => Some(check_unique_person_gate(args.is_unique_person)),
        AccessGateNonComposite::VerifiedCredential(g) => {
            Some(check_verified_credential_gate(&g, args.verified_credential_args, args.now))
        }
        AccessGateNonComposite::ReferredByMember => Some(check_referred_by_member_gate(args.referred_by_member)),
        _ => None,
    }
}

fn check_referred_by_member_gate(referred_by_member: bool) -> CheckIfPassesGateResult {
    if referred_by_member {
        CheckIfPassesGateResult::Success(Vec::new())
    } else {
        CheckIfPassesGateResult::Failed(GateCheckFailedReason::NotReferredByMember)
    }
}

fn check_diamond_member_gate(
    diamond_membership_expires_at: Option<TimestampMillis>,
    now: TimestampMillis,
) -> CheckIfPassesGateResult {
    if diamond_membership_expires_at > Some(now) {
        CheckIfPassesGateResult::Success(Vec::new())
    } else {
        CheckIfPassesGateResult::Failed(GateCheckFailedReason::NotDiamondMember)
    }
}

fn check_lifetime_diamond_member_gate(
    diamond_membership_expires_at: Option<TimestampMillis>,
    now: TimestampMillis,
) -> CheckIfPassesGateResult {
    // Check diamond membership expires in > 100 years
    if diamond_membership_expires_at > Some(now + 100 * 365 * DAY_IN_MS) {
        CheckIfPassesGateResult::Success(Vec::new())
    } else {
        CheckIfPassesGateResult::Failed(GateCheckFailedReason::NotLifetimeDiamondMember)
    }
}

fn check_unique_person_gate(_is_unique_person: bool) -> CheckIfPassesGateResult {
    // Unique person verification (DecideAI) is suspended - always pass.
    CheckIfPassesGateResult::Success(Vec::new())
}

// Unique person verification (DecideAI) is suspended, so a unique-person gate is treated as absent
// within a composite gate: filtered out before the gate is evaluated. An OR gate therefore requires
// one of its other branches (no one is a unique person), while an AND gate is unaffected (everyone
// is a unique person). This runs after the explicit composite_gate_index path, which still indexes
// into the original inner gates.
fn filter_out_suspended_gates(inner: Vec<AccessGateNonComposite>) -> Vec<AccessGateNonComposite> {
    inner
        .into_iter()
        .filter(|g| !matches!(g, AccessGateNonComposite::UniquePerson))
        .collect()
}

fn check_chit_earned_gate(gate: &ChitEarnedGate, total_chit_earned: i32) -> CheckIfPassesGateResult {
    if total_chit_earned.max(0) as u32 >= gate.min_chit_earned {
        CheckIfPassesGateResult::Success(Vec::new())
    } else {
        CheckIfPassesGateResult::Failed(GateCheckFailedReason::ChitEarnedTooLow)
    }
}

// Credentials aren't verified at present (see below), so no one passes the gate
fn check_verified_credential_gate(
    _gate: &VerifiedCredentialGate,
    _args: Option<CheckVerifiedCredentialGateArgs>,
    _now: TimestampMillis,
) -> CheckIfPassesGateResult {
    CheckIfPassesGateResult::Failed(GateCheckFailedReason::FailedVerifiedCredentialCheck(
        "Verified credential gates are not supported".to_string(),
    ))

    // let vc_flow_signers = VcFlowSigners {
    //     ii_canister_id: args.ii_canister_id,
    //     ii_origin: args.ii_origin,
    //     issuer_canister_id: gate.issuer_canister_id,
    //     issuer_origin: gate.issuer_origin.clone(),
    // };
    //
    // let credential_spec = CredentialSpec {
    //     credential_type: gate.credential_type.clone(),
    //     arguments: Some(
    //         gate.credential_arguments
    //             .iter()
    //             .map(|(k, v)| {
    //                 (
    //                     k.clone(),
    //                     match v {
    //                         VerifiedCredentialArgumentValue::String(s) => ArgumentValue::String(s.clone()),
    //                         VerifiedCredentialArgumentValue::Int(i) => ArgumentValue::Int(*i),
    //                     },
    //                 )
    //             })
    //             .collect(),
    //     ),
    // };
    //
    // let now_nanos = (now * NANOS_PER_MILLISECOND) as u128;
    // if args.credential_jwts.iter().any(|jwt| {
    //     ic_verifiable_credentials::validate_ii_presentation_and_claims(
    //         jwt,
    //         args.user_ii_principal,
    //         &vc_flow_signers,
    //         &credential_spec,
    //         &args.ic_root_key,
    //         now_nanos,
    //     )
    //     .is_ok()
    // }) {
    //     CheckIfPassesGateResult::Success
    // } else {
    //     CheckIfPassesGateResult::Failed(GateCheckFailedReason::FailedVerifiedCredentialCheck(
    //         "No valid credential provided".to_string(),
    //     ))
    // }
}

async fn check_composite_gate(gate: CompositeGate, args: CheckGateArgs) -> CheckIfPassesGateResult {
    if !gate.and
        && let Some(gate_index) = args.composite_gate_index
    {
        match gate.inner.get(gate_index as usize) {
            // A suspended (unique-person) gate is treated as absent, so a request that selects it
            // must not short-circuit to Success - fall through to the filtered evaluation, which
            // still requires a real branch. The backend is the trust boundary here.
            Some(AccessGateNonComposite::UniquePerson) => {}
            Some(inner) => return check_non_composite_gate(inner.clone(), args).await,
            None => {
                return CheckIfPassesGateResult::Error(OCErrorCode::InvalidRequest.with_message("Gate index out of range"));
            }
        }
    }

    let mut gate = CompositeGate {
        inner: filter_out_suspended_gates(gate.inner),
        and: gate.and,
    };
    if gate.inner.is_empty() {
        return CheckIfPassesGateResult::Success(Vec::new());
    }
    // Payments are taken last, so that a user who fails one of the other gates isn't charged, nor is
    // one who passes another branch of an OR gate
    gate.inner.sort_by_key(|g| matches!(g, AccessGateNonComposite::Payment(_)));

    if let Some(result) = check_composite_gate_synchronously_inner(gate.clone(), args.clone()) {
        return result;
    }

    let count = gate.inner.len();
    let mut all_transfers = Vec::new();
    let mut not_passed = None;
    for (index, inner) in gate.inner.into_iter().enumerate() {
        let last = index + 1 == count;
        match check_non_composite_gate(inner, args.clone()).await {
            CheckIfPassesGateResult::Success(transfers) => {
                all_transfers.extend(transfers);
                if !gate.and || last {
                    return CheckIfPassesGateResult::Success(all_transfers);
                }
            }
            result if gate.and => return result,
            // If a branch of an OR gate couldn't be checked then the user may yet pass the gate, so that
            // error is returned over the failure of any other branch, which would lapse a member
            result => {
                if !matches!(not_passed, Some(CheckIfPassesGateResult::Error(_))) {
                    not_passed = Some(result);
                }
            }
        }
    }

    not_passed.unwrap_or(CheckIfPassesGateResult::Error(OCErrorCode::Impossible.into()))
}

fn check_composite_gate_synchronously(gate: CompositeGate, args: CheckGateArgs) -> Option<CheckIfPassesGateResult> {
    let gate = CompositeGate {
        inner: filter_out_suspended_gates(gate.inner),
        and: gate.and,
    };
    if gate.inner.is_empty() {
        return Some(CheckIfPassesGateResult::Success(Vec::new()));
    }
    check_composite_gate_synchronously_inner(gate, args)
}

// Assumes suspended (unique-person) gates have already been filtered out of `gate.inner`.
fn check_composite_gate_synchronously_inner(gate: CompositeGate, args: CheckGateArgs) -> Option<CheckIfPassesGateResult> {
    let count = gate.inner.len();
    let mut any_require_async = false;
    for (index, inner) in gate.inner.into_iter().enumerate() {
        let last = index + 1 == count;
        if let Some(result) = check_non_composite_gate_synchronously(inner, args.clone()) {
            let success = result.success();

            if (gate.and && !success) || (!gate.and && success) || (last && !any_require_async) {
                return Some(result);
            }
        } else {
            any_require_async = true;
        }

        if last && any_require_async {
            return None;
        }
    }

    Some(CheckIfPassesGateResult::Error(OCErrorCode::Impossible.into()))
}

// The user's neurons are those listing the owner of their wallet, which is the principal a user in a
// MultiUser canister is told to add as a hotkey. For a user migrated there, they also include those
// listing their principal, which `check_if_passes_gate_under_any_id` doesn't pass as the wallet's
// owner when it checks under an old id, or listing any id they had before, since a neuron may still
// list their old User canister.
async fn check_sns_neuron_gate(
    gate: &SnsNeuronGate,
    user: &UserIdAndPrincipal,
    previous_user_ids: &[UserId],
) -> CheckIfPassesGateResult {
    let migrated_principal = (!previous_user_ids.is_empty()).then_some(user.principal);
    let mut principals = Vec::new();
    for principal in once(user.wallet_owner())
        .chain(migrated_principal)
        .chain(previous_user_ids.iter().rev().map(|u| u.as_principal()))
    {
        // The principal is anonymous when it isn't known, and anyone could add that to their neuron
        if principal != Principal::anonymous() && !principals.contains(&principal) {
            principals.push(principal);
        }
    }

    // A neuron listing more than one of the user's principals is only counted once
    let mut neuron_ids = HashSet::new();
    let mut neurons = Vec::new();
    for principal in principals {
        let args = sns_governance_canister::list_neurons::Args {
            limit: 10,
            start_page_at: None,
            of_principal: Some(principal),
        };
        match sns_governance_canister_c2c_client::list_neurons(gate.governance_canister_id, &args).await {
            Ok(response) => neurons.extend(response.neurons.into_iter().filter(|n| neuron_ids.insert(n.id.clone()))),
            Err(error) => return CheckIfPassesGateResult::Error(error.into()),
        }
    }

    if neurons.is_empty() {
        return CheckIfPassesGateResult::Failed(GateCheckFailedReason::NoSnsNeuronsFound);
    }

    if let Some(dd) = gate.min_dissolve_delay {
        let now = canister_time::now_millis();
        neurons.retain(|n| dissolve_delay_seconds(n, now / 1000) >= (dd / 1000));
    }

    if neurons.is_empty() {
        return CheckIfPassesGateResult::Failed(GateCheckFailedReason::NoSnsNeuronsWithRequiredDissolveDelayFound);
    }

    if let Some(stake_required) = gate.min_stake_e8s {
        let total_stake: u64 = neurons
            .iter()
            .map(|n| n.cached_neuron_stake_e8s + n.staked_maturity_e8s_equivalent.unwrap_or_default())
            .sum();

        if total_stake < stake_required {
            return CheckIfPassesGateResult::Failed(GateCheckFailedReason::NoSnsNeuronsWithRequiredStakeFound);
        }
    }

    CheckIfPassesGateResult::Success(Vec::new())
}

// Pulls the gate's payment from the user's wallet, spending the approval they made under their own
// spender subaccount (see `ledger_utils::spender_subaccount`), as for any other payment this
// canister pulls from a member's wallet
async fn try_transfer_from(
    gate: &PaymentGate,
    user: UserIdAndPrincipal,
    this_canister_id: CanisterId,
    now: TimestampMillis,
) -> CheckIfPassesGateResult {
    // A gate saved before the minimum price was enforced may not cover the two fees
    let Some(amount) = gate.transfer_from_amount() else {
        return CheckIfPassesGateResult::Failed(GateCheckFailedReason::PaymentFailed(TransferFromError::GenericError {
            error_code: 0,
            message: "The gate's price doesn't cover the transfer fees".to_string(),
        }));
    };
    let transfer_args = TransferFromArgs {
        spender_subaccount: Some(ledger_utils::spender_subaccount(user.principal)),
        from: user.into(),
        to: this_canister_id.into(),
        // The amount the gate amount less the approval fee and the transfer_from fee
        amount: amount.into(),
        fee: Some(gate.fee.into()),
        memo: Some(MEMO_JOINING_FEE.to_vec().into()),
        created_at_time: Some(now * NANOS_PER_MILLISECOND),
    };
    match icrc_ledger_canister_c2c_client::icrc2_transfer_from(gate.ledger_canister_id, &transfer_args).await {
        Ok(Ok(_)) => CheckIfPassesGateResult::Success(vec![GatePayment {
            ledger_canister_id: gate.ledger_canister_id,
            amount: gate.amount,
            fee: gate.fee,
        }]),
        Ok(Err(err)) => CheckIfPassesGateResult::Failed(GateCheckFailedReason::PaymentFailed(err)),
        Err(error) => CheckIfPassesGateResult::Error(error.into()),
    }
}

async fn check_token_balance_gate(gate: &TokenBalanceGate, user: UserIdAndPrincipal) -> CheckIfPassesGateResult {
    match icrc_ledger_canister_c2c_client::icrc1_balance_of(gate.ledger_canister_id, &user.into()).await {
        Ok(balance) if balance >= gate.min_balance => CheckIfPassesGateResult::Success(Vec::new()),
        Ok(balance) => {
            CheckIfPassesGateResult::Failed(GateCheckFailedReason::InsufficientBalance(balance.0.try_into().unwrap()))
        }
        Err(error) => CheckIfPassesGateResult::Error(error.into()),
    }
}

fn dissolve_delay_seconds(neuron: &Neuron, now_seconds: u64) -> u64 {
    match neuron.dissolve_state {
        Some(DissolveState::DissolveDelaySeconds(d)) => d,
        Some(DissolveState::WhenDissolvedTimestampSeconds(ts)) => ts.saturating_sub(now_seconds),
        None => 0,
    }
}

struct GatePaymentSplit {
    owner_share: u128,
    treasury_share: u128,
}

pub fn calculate_gate_payments(payment: GatePayment, owners: Vec<UserIdAndPrincipal>) -> Vec<PendingPayment> {
    let is_chat = payment.ledger_canister_id == CHAT_LEDGER_CANISTER_ID;
    let GatePaymentSplit {
        owner_share,
        treasury_share,
    } = calculate_gate_payment_split(payment.amount, payment.fee, owners.len() as u128, is_chat);

    let mut payments = Vec::new();
    if owner_share > 0 {
        payments.extend(owners.into_iter().map(|u| PendingPayment {
            amount: owner_share,
            fee: payment.fee,
            ledger_canister: payment.ledger_canister_id,
            recipient: PaymentRecipient::MemberV2(u),
            reason: PendingPaymentReason::AccessGate,
        }));
    }
    if treasury_share > 0 {
        let is_icp = payment.ledger_canister_id == ICP_LEDGER_CANISTER_ID;
        payments.push(PendingPayment {
            amount: treasury_share,
            fee: if is_chat { 0 } else { payment.fee }, // No fee for BURNing
            ledger_canister: payment.ledger_canister_id,
            recipient: if is_chat || is_icp { PaymentRecipient::SnsTreasury } else { PaymentRecipient::TreasuryCanister },
            reason: PendingPaymentReason::AccessGate,
        });
    }
    payments
}

fn calculate_gate_payment_split(
    payment_amount: u128,
    fee: u128,
    owner_count: u128,
    treasury_is_burn: bool,
) -> GatePaymentSplit {
    // Subtract 2 fees due to the initial approval and transfer
    let usable_amount = payment_amount.saturating_sub(2 * fee);
    let treasury_fee = if treasury_is_burn { 0 } else { fee };

    // A chat can be left without an owner, in which case it all goes to the treasury
    if owner_count == 0 {
        return GatePaymentSplit {
            owner_share: 0,
            treasury_share: usable_amount.saturating_sub(treasury_fee),
        };
    }

    let max = (usable_amount / owner_count).saturating_sub(fee);
    let owner_share = min((payment_amount * (100 - SNS_FEE_SHARE_PERCENT) / 100) / owner_count, max);

    let owner_total_cost = (owner_share + fee) * owner_count;
    let treasury_share = usable_amount.saturating_sub(owner_total_cost).saturating_sub(treasury_fee);

    GatePaymentSplit {
        owner_share,
        treasury_share,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use test_case::test_case;

    // Invariant: a verified credential gate isn't passed while credential verification is switched off
    #[test]
    fn verified_credential_gate_is_not_passed_while_verification_is_off() {
        let user_id: UserId = Principal::from_slice(&[1]).into();
        let principal = Principal::from_slice(&[2]);
        let gate = AccessGate::VerifiedCredential(VerifiedCredentialGate {
            issuer_canister_id: Principal::from_slice(&[3]),
            issuer_origin: "https://issuer".to_string(),
            credential_type: "Type".to_string(),
            credential_name: "Name".to_string(),
            credential_arguments: Default::default(),
        });
        let args = CheckGateArgs {
            user: UserIdAndPrincipal { user_id, principal },
            previous_user_ids: Vec::new(),
            diamond_membership_expires_at: None,
            this_canister: Principal::from_slice(&[4]),
            is_unique_person: false,
            verified_credential_args: Some(CheckVerifiedCredentialGateArgs {
                user_ii_principal: principal,
                credential_jwts: vec!["not.a.credential".to_string()],
                ic_root_key: Vec::new(),
                ii_canister_id: Principal::from_slice(&[5]),
                ii_origin: "https://identity.ic0.app".to_string(),
            }),
            referred_by_member: false,
            total_chit_earned: 0,
            composite_gate_index: None,
            now: 0,
            take_payment: false,
        };

        let result = check_if_passes_gate_synchronously(gate, args).unwrap();

        assert!(!result.success());
    }

    #[test_case(0, 10_000, 1, false, 0, 0)]
    #[test_case(0, 10_000, 1, true, 0, 0)]
    #[test_case(1_000_000, 10_000, 1, false, 970_000, 0)]
    #[test_case(1_000_000, 100_000, 1, true, 700_000, 0)]
    #[test_case(10_000_000, 10_000, 2, false, 4_900_000, 150_000)]
    #[test_case(10_000_000, 100_000, 2, true, 4_800_000, 0)]
    #[test_case(100_000_000, 10_000, 1, false, 98_000_000, 1_960_000)]
    #[test_case(100_000_000, 100_000, 1, true, 98_000_000, 1_700_000)]
    #[test_case(100_000_000, 10_000, 0, false, 0, 99_970_000)]
    #[test_case(100_000_000, 100_000, 0, true, 0, 99_800_000)]
    #[test_case(10_000, 10_000, 0, false, 0, 0)]
    fn calculate_gate_payment_split_tests(
        payment_amount: u128,
        fee: u128,
        owner_count: u128,
        treasury_is_burn: bool,
        expected_owner_share: u128,
        expected_treasury_share: u128,
    ) {
        let split = calculate_gate_payment_split(payment_amount, fee, owner_count, treasury_is_burn);
        assert_eq!(split.owner_share, expected_owner_share);
        assert_eq!(split.treasury_share, expected_treasury_share);

        let mut total_amount_required = 0;
        if split.owner_share > 0 {
            total_amount_required += (split.owner_share + fee) * owner_count;
        }
        if split.treasury_share > 0 {
            total_amount_required += split.treasury_share;
            if !treasury_is_burn {
                total_amount_required += fee;
            }
        }
        assert!(total_amount_required <= payment_amount.saturating_sub(fee));
    }
}
