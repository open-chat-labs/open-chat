use crate::UserId;
use candid::{CandidType, Principal};
use constants::MINUTE_IN_MS;
use identity_canister::account_linking_code::AccountLinkingCode;
use rand::{RngExt, rngs::StdRng};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use types::TimestampMillis;

// For Crockford's charset this gives us $32^6 = 1,073,741,824 possible combinations
const ALC_LENGTH: usize = 6;
const ALC_CHARSET: &[u8] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";

#[derive(CandidType, Serialize, Deserialize, Default, Debug)]
pub struct AccountLinkingCodes {
    codes: HashMap<String, AccountLinkingCode>,
    verified_temp_keys: HashMap<Principal, AccountLinkingCode>,
}

impl AccountLinkingCodes {
    /// Creates a new code, saves it, and returns a clone back!
    pub fn get_new_linking_code(
        &mut self,
        user_id: UserId,
        username: String,
        rng: &mut StdRng,
        now: TimestampMillis,
    ) -> AccountLinkingCode {
        let code = self.generate_code(rng);
        let new_linking_code = AccountLinkingCode::new(code.clone(), user_id, username, now);

        // Add to the map of existing account linking codes
        self.codes.insert(code, new_linking_code.clone());

        new_linking_code
    }

    pub fn verify_with_temp_key(
        &mut self,
        code: String,
        temp_key: Principal,
        now: TimestampMillis,
    ) -> Result<AccountLinkingCode, ()> {
        // The temp key identifies who verified the code, which the anonymous principal can't
        if temp_key == Principal::anonymous() {
            return Err(());
        }

        let Some(mut linking_code) = self.remove(code) else {
            return Err(());
        };

        // Check if the linking code is still valid (i.e. not expired).
        if !linking_code.is_valid(now) {
            return Err(());
        }

        // Gives the user a bit more time to create a passkey, and link their
        // acount
        linking_code.expires_at = now + 5 * MINUTE_IN_MS;

        // Add the code to the verified map
        self.verified_temp_keys.insert(temp_key, linking_code.clone());

        Ok(linking_code)
    }

    pub fn get_verified_by_temp_key(&self, temp_key: &Principal, now: TimestampMillis) -> Option<&AccountLinkingCode> {
        self.verified_temp_keys.get(temp_key).filter(|code| code.is_valid(now))
    }

    /// Get account linking code for a user.
    pub fn get_by_user_id(&self, user_id: &UserId) -> Option<AccountLinkingCode> {
        self.codes
            .values()
            .find(|linking_code| linking_code.user_id == *user_id)
            .cloned()
    }

    /// Remove a specific code, that may still be valid!
    pub fn remove(&mut self, code: String) -> Option<AccountLinkingCode> {
        self.codes.remove(&code.to_uppercase())
    }

    pub fn remove_verified(&mut self, temp_key: &Principal) {
        self.verified_temp_keys.remove(temp_key);
    }

    /// Used to manually clean up expired codes.
    pub fn prune_expired(&mut self, now: TimestampMillis) {
        self.codes.retain(|_, linking_code| linking_code.is_valid(now));
        self.verified_temp_keys.retain(|_, linking_code| linking_code.is_valid(now));
    }

    /// Get number of saved codes
    pub fn len(&self) -> usize {
        self.codes.len()
    }

    // Generates a random 6 character string.
    fn generate_code(&self, rng: &mut StdRng) -> String {
        loop {
            let code = (0..ALC_LENGTH)
                .map(|_| {
                    let idx = rng.random_range(0..ALC_CHARSET.len());
                    ALC_CHARSET[idx] as char
                })
                .collect();

            if !self.codes.contains_key(&code) {
                return code;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rand::SeedableRng;

    fn new_code(codes: &mut AccountLinkingCodes) -> String {
        let user_id = Principal::from_slice(&[1]).into();
        codes
            .get_new_linking_code(user_id, "user".to_string(), &mut StdRng::from_seed([0; 32]), 0)
            .value
    }

    // Invariant: a linking code can't be verified by the anonymous principal
    #[test]
    fn anonymous_principal_cannot_verify_a_code() {
        let mut codes = AccountLinkingCodes::default();
        let code = new_code(&mut codes);

        assert!(codes.verify_with_temp_key(code.clone(), Principal::anonymous(), 1).is_err());
        // Nor does the attempt use up the code
        assert!(codes.verify_with_temp_key(code, Principal::from_slice(&[2]), 1).is_ok());
    }

    // Invariant: a verified linking code can't be used once it has expired
    #[test]
    fn verified_code_cannot_be_used_once_expired() {
        let mut codes = AccountLinkingCodes::default();
        let code = new_code(&mut codes);
        let temp_key = Principal::from_slice(&[2]);
        let expires_at = codes.verify_with_temp_key(code, temp_key, 1).unwrap().expires_at;

        assert!(codes.get_verified_by_temp_key(&temp_key, expires_at - 1).is_some());
        assert!(codes.get_verified_by_temp_key(&temp_key, expires_at + 1).is_none());
    }
}
