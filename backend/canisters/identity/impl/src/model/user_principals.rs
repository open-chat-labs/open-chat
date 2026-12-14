use candid::Principal;
use identity_canister::remove_identity_link::Response as RemovePrincipalResponse;
use serde::{Deserialize, Serialize};
use serde_bytes::ByteBuf;
use std::collections::HashMap;
use std::collections::hash_map::Entry::{Occupied, Vacant};
use types::{CanisterId, PushIfNotContains, TimestampMillis, UserId, is_default};

#[derive(Serialize, Deserialize, Default)]
#[serde(from = "UserPrincipalsTrimmed")]
pub struct UserPrincipals {
    user_principals: Vec<UserPrincipalInternal>,
    #[serde(skip)]
    user_principal_lookup: HashMap<Principal, u32>,
    auth_principals: HashMap<Principal, AuthPrincipalInternal>,
    originating_canisters: HashMap<CanisterId, u32>,
    temp_keys: HashMap<Principal, TempKey>,
}

#[expect(dead_code)]
pub struct UserPrincipal {
    pub index: u32,
    pub principal: Principal,
    pub auth_principals: Vec<Principal>,
    pub user_id: Option<UserId>,
}

#[derive(Serialize, Deserialize)]
struct UserPrincipalInternal {
    #[serde(rename = "p")]
    principal: Principal,
    #[serde(rename = "a")]
    auth_principals: Vec<Principal>,
    #[serde(rename = "u", skip_serializing_if = "Option::is_none")]
    user_id: Option<UserId>,
}

#[derive(Serialize, Deserialize)]
struct AuthPrincipalInternal {
    #[serde(rename = "o")]
    originating_canister: CanisterId,
    #[serde(rename = "u")]
    user_principal_index: u32,
    #[serde(rename = "w", skip_serializing_if = "is_default")]
    webauthn_credential_id: Option<ByteBuf>,
    #[serde(rename = "i", default, skip_serializing_if = "is_default")]
    is_ii_principal: bool,
    #[serde(rename = "l", default, skip_serializing_if = "is_default")]
    last_used: TimestampMillis,
}

#[derive(Serialize, Deserialize)]
struct TempKey {
    #[serde(rename = "c")]
    created: TimestampMillis,
    #[serde(rename = "e")]
    expires: TimestampMillis,
    #[serde(rename = "p")]
    auth_principal: Principal,
}

impl UserPrincipals {
    #[expect(clippy::too_many_arguments)]
    pub fn push(
        &mut self,
        index: u32,
        principal: Principal,
        auth_principal: Principal,
        originating_canister: CanisterId,
        webauthn_credential_id: Option<ByteBuf>,
        is_ii_principal: bool,
        now: TimestampMillis,
    ) {
        assert_eq!(index, self.next_index());
        assert!(!self.auth_principals.contains_key(&auth_principal));

        self.user_principals.push(UserPrincipalInternal {
            principal,
            auth_principals: vec![auth_principal],
            user_id: None,
        });
        self.user_principal_lookup.insert(principal, index);
        self.auth_principals.insert(
            auth_principal,
            AuthPrincipalInternal {
                originating_canister,
                user_principal_index: index,
                webauthn_credential_id,
                is_ii_principal,
                last_used: now,
            },
        );
        self.incr_originating_canister(originating_canister);
    }

    pub fn add_temp_key(
        &mut self,
        temp_key: Principal,
        auth_principal: Principal,
        now: TimestampMillis,
        expires: TimestampMillis,
    ) {
        self.temp_keys.insert(
            temp_key,
            TempKey {
                created: now,
                expires,
                auth_principal,
            },
        );
    }

    pub fn get_caller_user_principal(&self, caller: Principal, now: TimestampMillis) -> Option<UserPrincipal> {
        let principal = self.unwrap_temp_key_or(caller, now);
        if let Some(index) = self.user_principal_lookup.get(&principal) {
            self.user_principal_by_index(*index)
        } else {
            self.get_by_auth_principal(&principal)
        }
    }

    pub fn link_auth_principal_with_existing_user(
        &mut self,
        new_principal: Principal,
        originating_canister: CanisterId,
        webauthn_credential_id: Option<ByteBuf>,
        is_ii_principal: bool,
        user_principal_index: u32,
        now: TimestampMillis,
    ) -> bool {
        if self
            .get_by_auth_principal(&new_principal)
            .is_some_and(|u| u.user_id.is_some())
        {
            false
        } else if let Some(user_principal) = self.user_principals.get_mut(user_principal_index as usize) {
            user_principal.auth_principals.push_if_not_contains(new_principal);

            let auth_principal = AuthPrincipalInternal {
                originating_canister,
                user_principal_index,
                webauthn_credential_id,
                is_ii_principal,
                last_used: now,
            };

            match self.auth_principals.entry(new_principal) {
                Vacant(e) => {
                    e.insert(auth_principal);
                    self.incr_originating_canister(originating_canister);
                }
                Occupied(mut e) => {
                    let previous_user_index = e.get().user_principal_index;
                    e.insert(auth_principal);

                    if let Some(user_principal) = self.user_principals.get_mut(previous_user_index as usize) {
                        user_principal.auth_principals.retain(|p| *p != new_principal);
                    }
                }
            }
            true
        } else {
            unreachable!()
        }
    }

    /// Unlinks `linked_principal` from the caller's user. On success returns the WebAuthn credential
    /// id of the removed principal, if it had one, so that the caller can remove the stored key too.
    pub fn remove_auth_principal(
        &mut self,
        caller: Principal,
        linked_principal: Principal,
    ) -> Result<Option<ByteBuf>, RemovePrincipalResponse> {
        if caller == linked_principal {
            return Err(RemovePrincipalResponse::CannotUnlinkActivePrincipal);
        }
        let Some(index) = self.auth_principals.get(&caller).map(|a| a.user_principal_index) else {
            return Err(RemovePrincipalResponse::UserNotFound);
        };
        let Some(user) = self.user_principals.get_mut(index as usize) else {
            return Err(RemovePrincipalResponse::UserNotFound);
        };
        // This condition may be redundant, but in combination with the
        // responses can provide additional context in case of an error.
        if !user.auth_principals.contains(&linked_principal) {
            return Err(RemovePrincipalResponse::IdentityLinkNotFound);
        }
        user.auth_principals.retain(|&ap| ap != linked_principal);
        let removed = self.remove_auth_principal_internal(&linked_principal, index);
        self.temp_keys.retain(|_, k| k.auth_principal != linked_principal);
        Ok(removed.and_then(|a| a.webauthn_credential_id))
    }

    /// Unlinks every auth principal from the user at `index` and clears its user id, returning the
    /// WebAuthn credential ids of the unlinked principals so that the caller can remove their keys
    /// too. Does nothing and returns `None` unless the user at `index` still has `user_id`, so a stale
    /// index can never wipe a different user.
    pub fn delete_user(&mut self, index: u32, user_id: UserId) -> Option<Vec<ByteBuf>> {
        let user = self
            .user_principals
            .get_mut(index as usize)
            .filter(|u| u.user_id == Some(user_id))?;
        user.user_id = None;
        let auth_principals = std::mem::take(&mut user.auth_principals);
        let credential_ids = auth_principals
            .iter()
            .filter_map(|p| self.remove_auth_principal_internal(p, index))
            .filter_map(|a| a.webauthn_credential_id)
            .collect();
        self.temp_keys.retain(|_, k| !auth_principals.contains(&k.auth_principal));
        Some(credential_ids)
    }

    /// Removes `auth_principal` from the lookup, provided it belongs to the user at `index`, and
    /// decrements the count for its originating canister. Does not touch `temp_keys`, so that a
    /// caller removing several principals can purge their temp keys in one pass.
    fn remove_auth_principal_internal(&mut self, auth_principal: &Principal, index: u32) -> Option<AuthPrincipalInternal> {
        let Occupied(e) = self.auth_principals.entry(*auth_principal) else {
            return None;
        };
        if e.get().user_principal_index != index {
            return None;
        }
        let removed = e.remove();
        self.decr_originating_canister(removed.originating_canister);
        Some(removed)
    }

    pub fn next_index(&self) -> u32 {
        self.user_principals.len().try_into().unwrap()
    }

    pub fn get_by_auth_principal(&self, auth_principal: &Principal) -> Option<UserPrincipal> {
        self.auth_principals
            .get(auth_principal)
            .and_then(|a| self.user_principal_by_index(a.user_principal_index))
    }

    pub fn get_auth_principal(&self, auth_principal: &Principal) -> Option<AuthPrincipal> {
        self.auth_principals.get(auth_principal).map(|a| a.into())
    }

    pub fn auth_principal_exists(&self, auth_principal: &Principal) -> bool {
        self.auth_principals.contains_key(auth_principal)
    }

    pub fn is_linked_to_oc_account(&self, auth_principal: &Principal) -> bool {
        self.get_by_auth_principal(auth_principal)
            .is_some_and(|p| p.user_id.is_some())
    }

    // Returns the underlying auth principal if the caller is using a temp key which hasn't expired
    // (expired ones are only removed once a day), else returns the calling principal
    pub fn unwrap_temp_key_or(&self, caller: Principal, now: TimestampMillis) -> Principal {
        self.temp_keys
            .get(&caller)
            .filter(|k| k.expires > now)
            .map_or(caller, |k| k.auth_principal)
    }

    pub fn user_principals_count(&self) -> u32 {
        self.user_principals.len() as u32
    }

    pub fn auth_principals_count(&self) -> u32 {
        self.auth_principals.len() as u32
    }

    pub fn originating_canisters(&self) -> &HashMap<CanisterId, u32> {
        &self.originating_canisters
    }

    // The number of auth principals from this originating canister which have never been used to
    // sign in, on accounts which have another way to sign in
    pub fn count_never_used(&self, originating_canister: CanisterId) -> u32 {
        self.auth_principals
            .values()
            .filter(|a| {
                a.originating_canister == originating_canister
                    && a.last_used == 0
                    && self
                        .user_principals
                        .get(a.user_principal_index as usize)
                        .is_some_and(|u| u.auth_principals.len() > 1)
            })
            .count() as u32
    }

    pub fn set_user_id(&mut self, user_principal: Principal, user_id: Option<UserId>) -> bool {
        if let Some(user) = self
            .user_principal_index(&user_principal)
            .and_then(|i| self.user_principals.get_mut(i as usize))
        {
            user.user_id = user_id;
            true
        } else {
            false
        }
    }

    pub fn find_user_principal_by_user_id(&self, user_id: UserId) -> Option<UserPrincipal> {
        self.user_principals
            .iter()
            .enumerate()
            .find(|(_, u)| u.user_id == Some(user_id))
            .map(|(i, u)| UserPrincipal {
                principal: u.principal,
                auth_principals: u.auth_principals.clone(),
                index: i as u32,
                user_id: Some(user_id),
            })
    }

    pub fn user_principal_index(&self, user_principal: &Principal) -> Option<u32> {
        self.user_principal_lookup.get(user_principal).copied()
    }

    // This is O(number of users) so only use in rare cases
    pub fn get_originating_canisters_by_user_id_slow(&self, user_id: UserId) -> Vec<(CanisterId, bool)> {
        if let Some(user_principal) = self.user_principals.iter().find(|u| u.user_id == Some(user_id)) {
            user_principal
                .auth_principals
                .iter()
                .filter_map(|p| self.auth_principals.get(p))
                .map(|p| (p.originating_canister, p.is_ii_principal))
                .collect()
        } else {
            Vec::new()
        }
    }

    pub fn bump_last_used(&mut self, auth_principal: &Principal, now: TimestampMillis) {
        if let Some(principal) = self.auth_principals.get_mut(auth_principal) {
            principal.last_used = now;
        }
    }

    pub fn set_ii_principal(&mut self, principal: &Principal) {
        if let Some(a) = self.auth_principals.get_mut(principal) {
            a.is_ii_principal = true;
        }
    }

    pub fn remove_expired_temp_keys(&mut self, now: TimestampMillis) {
        self.temp_keys.retain(|_, k| k.expires > now);
    }

    fn user_principal_by_index(&self, user_principal_index: u32) -> Option<UserPrincipal> {
        self.user_principals
            .get(usize::try_from(user_principal_index).unwrap())
            .map(|u| UserPrincipal {
                index: user_principal_index,
                principal: u.principal,
                auth_principals: u.auth_principals.clone(),
                user_id: u.user_id,
            })
    }

    fn incr_originating_canister(&mut self, canister_id: CanisterId) {
        *self.originating_canisters.entry(canister_id).or_default() += 1;
    }

    fn decr_originating_canister(&mut self, canister_id: CanisterId) {
        if let Occupied(mut e) = self.originating_canisters.entry(canister_id) {
            let count = e.get().saturating_sub(1);
            if count == 0 {
                e.remove();
            } else {
                *e.get_mut() = count;
            }
        }
    }
}

pub struct AuthPrincipal {
    pub originating_canister: CanisterId,
    pub user_principal_index: u32,
    pub webauthn_credential_id: Option<Vec<u8>>,
    pub is_ii_principal: bool,
    pub last_used: TimestampMillis,
}

impl From<&AuthPrincipalInternal> for AuthPrincipal {
    fn from(value: &AuthPrincipalInternal) -> Self {
        AuthPrincipal {
            originating_canister: value.originating_canister,
            user_principal_index: value.user_principal_index,
            webauthn_credential_id: value.webauthn_credential_id.as_ref().map(|c| c.to_vec()),
            is_ii_principal: value.is_ii_principal,
            last_used: value.last_used,
        }
    }
}

#[derive(Deserialize, Default)]
struct UserPrincipalsTrimmed {
    user_principals: Vec<UserPrincipalInternal>,
    auth_principals: HashMap<Principal, AuthPrincipalInternal>,
    originating_canisters: HashMap<CanisterId, u32>,
    temp_keys: HashMap<Principal, TempKey>,
}

impl From<UserPrincipalsTrimmed> for UserPrincipals {
    fn from(value: UserPrincipalsTrimmed) -> Self {
        UserPrincipals {
            user_principal_lookup: value
                .user_principals
                .iter()
                .enumerate()
                .map(|(index, up)| (up.principal, index as u32))
                .collect(),
            user_principals: value.user_principals,
            auth_principals: value.auth_principals,
            originating_canisters: value.originating_canisters,
            temp_keys: value.temp_keys,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn principal(byte: u8) -> Principal {
        Principal::from_slice(&[byte; 10])
    }

    #[test]
    fn count_never_used_counts_unused_extra_principals_of_one_originating_canister() {
        let mut user_principals = UserPrincipals::default();
        let (email, other) = (principal(100), principal(101));
        // a second principal which has never been used, one which has, and one from elsewhere
        user_principals.push(0, principal(1), principal(2), other, None, false, 100);
        assert!(user_principals.link_auth_principal_with_existing_user(principal(3), email, None, false, 0, 0));
        assert!(user_principals.link_auth_principal_with_existing_user(principal(4), email, None, false, 0, 100));
        assert!(user_principals.link_auth_principal_with_existing_user(principal(5), other, None, false, 0, 0));
        // an account whose only principal has never been used
        user_principals.push(1, principal(6), principal(7), email, None, false, 0);

        assert_eq!(user_principals.count_never_used(email), 1);
        user_principals.bump_last_used(&principal(3), 200);
        assert_eq!(user_principals.count_never_used(email), 0);
    }

    #[test]
    fn expired_temp_keys_are_ignored_before_they_are_removed() {
        let mut user_principals = UserPrincipals::default();
        let (temp_key, auth_principal) = (principal(1), principal(2));
        user_principals.add_temp_key(temp_key, auth_principal, 100, 200);

        assert_eq!(user_principals.unwrap_temp_key_or(temp_key, 199), auth_principal);
        assert_eq!(user_principals.unwrap_temp_key_or(temp_key, 200), temp_key);
    }

    #[test]
    fn remove_auth_principal_returns_credential_id_and_drops_temp_keys() {
        let mut user_principals = UserPrincipals::default();
        let (user, active, passkey, temp_key, canister) =
            (principal(1), principal(2), principal(3), principal(4), principal(5));
        user_principals.push(0, user, active, canister, None, false, 100);
        assert!(user_principals.link_auth_principal_with_existing_user(passkey, canister, Some(vec![7].into()), false, 0, 100));
        user_principals.add_temp_key(temp_key, passkey, 100, 200);
        assert_eq!(user_principals.originating_canisters().get(&canister), Some(&2));

        assert!(matches!(
            user_principals.remove_auth_principal(passkey, passkey),
            Err(RemovePrincipalResponse::CannotUnlinkActivePrincipal)
        ));
        assert!(matches!(
            user_principals.remove_auth_principal(principal(9), passkey),
            Err(RemovePrincipalResponse::UserNotFound)
        ));
        assert!(matches!(
            user_principals.remove_auth_principal(active, principal(9)),
            Err(RemovePrincipalResponse::IdentityLinkNotFound)
        ));

        assert!(matches!(
            user_principals.remove_auth_principal(active, passkey),
            Ok(Some(id)) if id.as_ref() == [7]
        ));

        assert!(!user_principals.auth_principal_exists(&passkey));
        assert!(user_principals.auth_principal_exists(&active));
        assert_eq!(
            user_principals.get_by_auth_principal(&active).unwrap().auth_principals,
            vec![active]
        );
        assert!(!user_principals.temp_keys.contains_key(&temp_key));
        assert_eq!(user_principals.originating_canisters().get(&canister), Some(&1));
        assert!(matches!(
            user_principals.remove_auth_principal(active, passkey),
            Err(RemovePrincipalResponse::IdentityLinkNotFound)
        ));
    }

    #[test]
    fn delete_user_unlinks_every_auth_principal_of_that_user_only() {
        let mut user_principals = UserPrincipals::default();
        let (user, auth1, auth2, other_user, other_auth, canister) = (
            principal(1),
            principal(2),
            principal(3),
            principal(4),
            principal(5),
            principal(6),
        );
        let user_id = UserId::from(principal(7));
        user_principals.push(0, user, auth1, canister, Some(vec![1].into()), false, 100);
        assert!(user_principals.link_auth_principal_with_existing_user(auth2, canister, None, false, 0, 100));
        user_principals.push(1, other_user, other_auth, canister, Some(vec![2].into()), false, 100);
        assert!(user_principals.set_user_id(user, Some(user_id)));
        user_principals.add_temp_key(principal(8), auth1, 100, 200);
        user_principals.add_temp_key(principal(9), auth2, 100, 200);
        user_principals.add_temp_key(principal(10), other_auth, 100, 200);
        assert_eq!(user_principals.originating_canisters().get(&canister), Some(&3));

        // Refuses to touch anything if the user at the index doesn't carry the expected user id
        assert!(user_principals.delete_user(1, user_id).is_none());
        assert!(user_principals.delete_user(5, user_id).is_none());
        assert!(user_principals.auth_principal_exists(&other_auth));

        assert_eq!(user_principals.delete_user(0, user_id), Some(vec![vec![1].into()]));

        assert!(!user_principals.auth_principal_exists(&auth1));
        assert!(!user_principals.auth_principal_exists(&auth2));
        assert!(user_principals.auth_principal_exists(&other_auth));
        assert!(!user_principals.temp_keys.contains_key(&principal(8)));
        assert!(!user_principals.temp_keys.contains_key(&principal(9)));
        assert!(user_principals.temp_keys.contains_key(&principal(10)));
        assert_eq!(user_principals.originating_canisters().get(&canister), Some(&1));
        assert!(user_principals.find_user_principal_by_user_id(user_id).is_none());
        let deleted = user_principals.user_principal_by_index(0).unwrap();
        assert!(deleted.auth_principals.is_empty());
        assert!(deleted.user_id.is_none());
        assert_eq!(user_principals.delete_user(0, user_id), None);
    }
}
