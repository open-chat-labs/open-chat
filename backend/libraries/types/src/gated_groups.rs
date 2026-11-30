use crate::icrc2::TransferFromError;
use crate::{CanisterId, Milliseconds};
use candid::{CandidType, Principal};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fmt::{Display, Formatter};
use ts_export::ts_export;

pub const SNS_FEE_SHARE_PERCENT: u128 = 2;

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug)]
pub struct AccessGateConfig {
    pub gate: AccessGate,
    pub expiry: Option<Milliseconds>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct AccessGateConfigInternal {
    pub gate: AccessGate,
    pub expiry: Option<Milliseconds>,
}

impl AccessGateConfigInternal {
    pub fn expiry(&self) -> Option<Milliseconds> {
        let expiry_type: AccessGateExpiryBehaviour = self.gate().into();
        match expiry_type {
            AccessGateExpiryBehaviour::Invalid => None,
            _ => self.expiry,
        }
    }

    pub fn gate(&self) -> &AccessGate {
        &self.gate
    }
}

// TODO: Delete this after it is released
impl From<AccessGate> for AccessGateConfig {
    fn from(value: AccessGate) -> Self {
        AccessGateConfig {
            gate: value,
            expiry: None,
        }
    }
}

impl From<AccessGateConfigInternal> for AccessGateConfig {
    fn from(value: AccessGateConfigInternal) -> Self {
        AccessGateConfig {
            gate: value.gate,
            expiry: value.expiry,
        }
    }
}

impl From<AccessGateConfig> for AccessGateConfigInternal {
    fn from(value: AccessGateConfig) -> Self {
        AccessGateConfigInternal {
            gate: value.gate,
            expiry: value.expiry,
        }
    }
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub enum AccessGate {
    DiamondMember,
    LifetimeDiamondMember,
    UniquePerson,
    VerifiedCredential(VerifiedCredentialGate),
    SnsNeuron(SnsNeuronGate),
    Payment(PaymentGate),
    TokenBalance(TokenBalanceGate),
    Composite(CompositeGate),
    Locked,
    ReferredByMember,
    TotalChitEarned(ChitEarnedGate),
}

#[derive(Serialize, Deserialize, Eq, PartialEq)]
pub enum AccessGateType {
    DiamondMember,
    LifetimeDiamondMember,
    UniquePerson,
    VerifiedCredential,
    SnsNeuron,
    Payment,
    TokenBalance,
    Composite,
    Locked,
    ReferredByMember,
    ChitEarnedGate,
}

impl Display for AccessGateType {
    fn fmt(&self, f: &mut Formatter<'_>) -> std::fmt::Result {
        let str = match self {
            AccessGateType::DiamondMember => "diamond",
            AccessGateType::LifetimeDiamondMember => "lifetime_diamond",
            AccessGateType::UniquePerson => "unique_person",
            AccessGateType::VerifiedCredential => "verified_credential",
            AccessGateType::SnsNeuron => "sns_neuron",
            AccessGateType::Payment => "payment",
            AccessGateType::TokenBalance => "token_balance",
            AccessGateType::Composite => "composite",
            AccessGateType::Locked => "locked",
            AccessGateType::ReferredByMember => "referred_by_member",
            AccessGateType::ChitEarnedGate => "chit_earned",
        };

        f.write_str(str)
    }
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub enum AccessGateNonComposite {
    DiamondMember,
    LifetimeDiamondMember,
    UniquePerson,
    VerifiedCredential(VerifiedCredentialGate),
    SnsNeuron(SnsNeuronGate),
    Payment(PaymentGate),
    TokenBalance(TokenBalanceGate),
    Locked,
    ReferredByMember,
    TotalChitEarned(ChitEarnedGate),
}

pub enum AccessGateScope {
    Composite(CompositeGate),
    NonComposite(AccessGateNonComposite),
}

#[derive(Serialize, Deserialize, Eq, PartialEq)]
pub enum AccessGateExpiryBehaviour {
    UserLookup,
    Check,
    Lapse,
    Invalid,
}

impl From<AccessGate> for AccessGateScope {
    fn from(value: AccessGate) -> Self {
        match value {
            AccessGate::Composite(gate) => AccessGateScope::Composite(gate),
            AccessGate::DiamondMember => AccessGateScope::NonComposite(AccessGateNonComposite::DiamondMember),
            AccessGate::LifetimeDiamondMember => AccessGateScope::NonComposite(AccessGateNonComposite::LifetimeDiamondMember),
            AccessGate::UniquePerson => AccessGateScope::NonComposite(AccessGateNonComposite::UniquePerson),
            AccessGate::VerifiedCredential(gate) => {
                AccessGateScope::NonComposite(AccessGateNonComposite::VerifiedCredential(gate))
            }
            AccessGate::SnsNeuron(gate) => AccessGateScope::NonComposite(AccessGateNonComposite::SnsNeuron(gate)),
            AccessGate::Payment(gate) => AccessGateScope::NonComposite(AccessGateNonComposite::Payment(gate)),
            AccessGate::TokenBalance(gate) => AccessGateScope::NonComposite(AccessGateNonComposite::TokenBalance(gate)),
            AccessGate::Locked => AccessGateScope::NonComposite(AccessGateNonComposite::Locked),
            AccessGate::ReferredByMember => AccessGateScope::NonComposite(AccessGateNonComposite::ReferredByMember),
            AccessGate::TotalChitEarned(gate) => AccessGateScope::NonComposite(AccessGateNonComposite::TotalChitEarned(gate)),
        }
    }
}

impl From<&AccessGate> for AccessGateExpiryBehaviour {
    fn from(value: &AccessGate) -> Self {
        if let AccessGate::Composite(gate) = value {
            if gate.inner.is_empty() {
                return AccessGateExpiryBehaviour::Invalid;
            }

            if gate.and {
                // If any immediately lapse then return lapse
                if gate
                    .inner
                    .iter()
                    .any(|g| matches!(AccessGateExpiryBehaviour::from(g), AccessGateExpiryBehaviour::Lapse))
                {
                    return AccessGateExpiryBehaviour::Lapse;
                }

                // If there are any user lookups then return user lookup
                if gate
                    .inner
                    .iter()
                    .any(|g| matches!(AccessGateExpiryBehaviour::from(g), AccessGateExpiryBehaviour::UserLookup))
                {
                    return AccessGateExpiryBehaviour::UserLookup;
                }

                AccessGateExpiryBehaviour::Check
            } else {
                // If there are any "user lookups" then return user lookup
                if gate
                    .inner
                    .iter()
                    .any(|g| matches!(AccessGateExpiryBehaviour::from(g), AccessGateExpiryBehaviour::UserLookup))
                {
                    return AccessGateExpiryBehaviour::UserLookup;
                }

                // If there are any "checks" then return check
                if gate
                    .inner
                    .iter()
                    .any(|g| matches!(AccessGateExpiryBehaviour::from(g), AccessGateExpiryBehaviour::Check))
                {
                    return AccessGateExpiryBehaviour::Check;
                }

                AccessGateExpiryBehaviour::Lapse
            }
        } else {
            AccessGateType::from(value).into()
        }
    }
}

impl From<AccessGateType> for AccessGateExpiryBehaviour {
    fn from(value: AccessGateType) -> Self {
        match value {
            AccessGateType::DiamondMember
            | AccessGateType::LifetimeDiamondMember
            | AccessGateType::UniquePerson
            | AccessGateType::ChitEarnedGate => AccessGateExpiryBehaviour::UserLookup,
            AccessGateType::Payment | AccessGateType::VerifiedCredential => AccessGateExpiryBehaviour::Lapse,
            AccessGateType::SnsNeuron | AccessGateType::TokenBalance => AccessGateExpiryBehaviour::Check,
            _ => AccessGateExpiryBehaviour::Invalid,
        }
    }
}

impl From<&AccessGate> for AccessGateType {
    fn from(value: &AccessGate) -> Self {
        match value {
            AccessGate::DiamondMember => AccessGateType::DiamondMember,
            AccessGate::LifetimeDiamondMember => AccessGateType::LifetimeDiamondMember,
            AccessGate::UniquePerson => AccessGateType::UniquePerson,
            AccessGate::VerifiedCredential(_) => AccessGateType::VerifiedCredential,
            AccessGate::SnsNeuron(_) => AccessGateType::SnsNeuron,
            AccessGate::Payment(_) => AccessGateType::Payment,
            AccessGate::TokenBalance(_) => AccessGateType::TokenBalance,
            AccessGate::Composite(_) => AccessGateType::Composite,
            AccessGate::Locked => AccessGateType::Locked,
            AccessGate::ReferredByMember => AccessGateType::ReferredByMember,
            AccessGate::TotalChitEarned(_) => AccessGateType::ChitEarnedGate,
        }
    }
}

impl From<&AccessGateNonComposite> for AccessGateType {
    fn from(value: &AccessGateNonComposite) -> Self {
        match value {
            AccessGateNonComposite::DiamondMember => AccessGateType::DiamondMember,
            AccessGateNonComposite::LifetimeDiamondMember => AccessGateType::LifetimeDiamondMember,
            AccessGateNonComposite::UniquePerson => AccessGateType::UniquePerson,
            AccessGateNonComposite::VerifiedCredential(_) => AccessGateType::VerifiedCredential,
            AccessGateNonComposite::SnsNeuron(_) => AccessGateType::SnsNeuron,
            AccessGateNonComposite::Payment(_) => AccessGateType::Payment,
            AccessGateNonComposite::TokenBalance(_) => AccessGateType::TokenBalance,
            AccessGateNonComposite::Locked => AccessGateType::Locked,
            AccessGateNonComposite::ReferredByMember => AccessGateType::ReferredByMember,
            AccessGateNonComposite::TotalChitEarned(_) => AccessGateType::ChitEarnedGate,
        }
    }
}

impl From<&AccessGateNonComposite> for AccessGateExpiryBehaviour {
    fn from(value: &AccessGateNonComposite) -> Self {
        let gate_type: AccessGateType = value.into();
        gate_type.into()
    }
}

impl AccessGateConfig {
    /// `current_gate` is the gate saved before this update (None when creating). A payment leaf
    /// identical to one in it is kept even below the minimum price, so a gate saved before the
    /// minimum doesn't block other edits.
    pub fn validate(&self, current_gate: Option<&AccessGate>, test_mode: bool) -> bool {
        pub const DAY_IN_MS: Milliseconds = 1000 * 60 * 60 * 24;

        if let Some(expiry) = self.expiry {
            if !test_mode && expiry < DAY_IN_MS {
                return false;
            }

            let expiry_type: AccessGateExpiryBehaviour = (&self.gate).into();

            if matches!(expiry_type, AccessGateExpiryBehaviour::Invalid) {
                return false;
            }
        }

        self.gate.validate(current_gate)
    }
}

impl AccessGate {
    pub fn validate(&self, current_gate: Option<&AccessGate>) -> bool {
        let current_payments = current_gate.map(|g| g.payment_gates()).unwrap_or_default();
        if let AccessGate::Composite(g) = self
            && (g.inner.is_empty() || g.inner.len() > 10)
        {
            return false;
        }
        self.payment_gates()
            .into_iter()
            .all(|p| p.meets_minimum_price() || current_payments.contains(&p))
    }

    fn payment_gates(&self) -> Vec<&PaymentGate> {
        match self {
            AccessGate::Payment(p) => vec![p],
            AccessGate::Composite(g) => g
                .inner
                .iter()
                .filter_map(|i| match i {
                    AccessGateNonComposite::Payment(p) => Some(p),
                    _ => None,
                })
                .collect(),
            _ => Vec::new(),
        }
    }

    pub fn is_payment_gate(&self) -> bool {
        matches!(self, AccessGate::Payment(_))
    }

    pub fn gate_type(&self) -> AccessGateType {
        self.into()
    }
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct VerifiedCredentialGate {
    pub issuer_canister_id: CanisterId,
    pub issuer_origin: String,
    pub credential_type: String,
    pub credential_name: String,
    pub credential_arguments: HashMap<String, VerifiedCredentialArgumentValue>,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub enum VerifiedCredentialArgumentValue {
    String(String),
    Int(i32),
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct SnsNeuronGate {
    pub governance_canister_id: CanisterId,
    pub min_stake_e8s: Option<u64>,
    pub min_dissolve_delay: Option<Milliseconds>,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct PaymentGate {
    pub ledger_canister_id: CanisterId,
    pub amount: u128,
    pub fee: u128,
}

impl PaymentGate {
    /// The lowest price a payment gate may be saved with, in the ledger's transfer fees
    pub const MIN_PRICE_IN_FEES: u128 = 100;

    pub fn meets_minimum_price(&self) -> bool {
        self.amount >= self.fee.saturating_mul(Self::MIN_PRICE_IN_FEES)
    }

    /// The amount pulled from the joiner: the price less the approval's fee and the transfer's fee.
    /// None when the price doesn't cover those two fees.
    pub fn transfer_from_amount(&self) -> Option<u128> {
        self.amount.checked_sub(self.fee.saturating_mul(2))
    }
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct TokenBalanceGate {
    pub ledger_canister_id: CanisterId,
    pub min_balance: u128,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct CompositeGate {
    pub inner: Vec<AccessGateNonComposite>,
    pub and: bool,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug, Eq, PartialEq)]
pub struct ChitEarnedGate {
    pub min_chit_earned: u32,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug)]
pub enum GateCheckFailedReason {
    NotDiamondMember,
    NotLifetimeDiamondMember,
    NoUniquePersonProof,
    NoSnsNeuronsFound,
    NoSnsNeuronsWithRequiredStakeFound,
    NoSnsNeuronsWithRequiredDissolveDelayFound,
    PaymentFailed(TransferFromError),
    InsufficientBalance(u128),
    FailedVerifiedCredentialCheck(String),
    Locked,
    NotReferredByMember,
    ChitEarnedTooLow,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug)]
pub struct VerifiedCredentialGateArgs {
    pub user_ii_principal: Principal,
    pub credential_jwt: String,
    pub credential_jwts: Vec<String>,
    pub ii_origin: String,
}

impl VerifiedCredentialGateArgs {
    pub fn credential_jwts(&self) -> Vec<String> {
        let mut credential_jwts = self.credential_jwts.clone();
        if !self.credential_jwt.is_empty() && !credential_jwts.contains(&self.credential_jwt) {
            credential_jwts.push(self.credential_jwt.clone());
        }
        credential_jwts
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FEE: u128 = 10_000;

    fn payment_gate(amount: u128) -> PaymentGate {
        PaymentGate {
            ledger_canister_id: CanisterId::from_slice(&[1; 10]),
            amount,
            fee: FEE,
        }
    }

    fn config(gate: AccessGate) -> AccessGateConfig {
        AccessGateConfig { gate, expiry: None }
    }

    // Invariant (#10706): a payment gate below the minimum price can't be saved. Every endpoint that
    // saves a gate (create/update group, community and channel) refuses a config that fails `validate`.
    #[test]
    fn payment_gate_below_minimum_price_is_invalid() {
        let below = payment_gate(PaymentGate::MIN_PRICE_IN_FEES * FEE - 1);
        let at = payment_gate(PaymentGate::MIN_PRICE_IN_FEES * FEE);

        assert!(!config(AccessGate::Payment(below.clone())).validate(None, false));
        assert!(config(AccessGate::Payment(at.clone())).validate(None, false));

        let composite = |p: PaymentGate| {
            config(AccessGate::Composite(CompositeGate {
                inner: vec![AccessGateNonComposite::DiamondMember, AccessGateNonComposite::Payment(p)],
                and: false,
            }))
        };
        assert!(!composite(below).validate(None, false));
        assert!(composite(at).validate(None, false));
    }

    // Invariant 4 (#10706): an edit that keeps a payment leaf saved before the minimum, unchanged,
    // still saves (eg. a new expiry, or another rule changed in its composite gate). A new or changed
    // payment leaf below the minimum is still refused.
    #[test]
    fn unchanged_payment_leaf_below_minimum_price_is_kept() {
        let cheap = payment_gate(50 * FEE);
        let composite = |inner: Vec<AccessGateNonComposite>| AccessGate::Composite(CompositeGate { inner, and: false });
        let current = composite(vec![
            AccessGateNonComposite::DiamondMember,
            AccessGateNonComposite::Payment(cheap.clone()),
        ]);

        // a new expiry on the same gate
        let same = AccessGateConfig {
            gate: current.clone(),
            expiry: Some(1),
        };
        assert!(same.validate(Some(&current), true));

        // another rule changed, the cheap leaf kept
        let other_rule_changed = config(composite(vec![
            AccessGateNonComposite::LifetimeDiamondMember,
            AccessGateNonComposite::Payment(cheap.clone()),
        ]));
        assert!(other_rule_changed.validate(Some(&current), false));

        // a plain gate kept as it was
        let plain = AccessGate::Payment(cheap.clone());
        assert!(config(plain.clone()).validate(Some(&plain), false));

        // the cheap leaf's price changed, or a new cheap leaf added, is refused
        let changed = config(composite(vec![
            AccessGateNonComposite::DiamondMember,
            AccessGateNonComposite::Payment(payment_gate(60 * FEE)),
        ]));
        assert!(!changed.validate(Some(&current), false));
        assert!(!config(AccessGate::Payment(payment_gate(60 * FEE))).validate(Some(&plain), false));
        // and with nothing saved before (creating), the cheap leaf itself is refused
        assert!(!config(plain).validate(None, false));
    }

    // Invariant (#10706): the gate payout never underflows. A gate priced under the two fees the join
    // costs (approval and transfer) has no amount to transfer, rather than one that wraps.
    #[test]
    fn payment_gate_transfer_amount_never_underflows() {
        assert_eq!(payment_gate(2 * FEE - 1).transfer_from_amount(), None);
        assert_eq!(payment_gate(2 * FEE).transfer_from_amount(), Some(0));
        assert_eq!(payment_gate(100 * FEE).transfer_from_amount(), Some(98 * FEE));
    }
}
