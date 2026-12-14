use crate::NNS_INTERNET_IDENTITY_CANISTER_ID;
use candid::Principal;
use rand::{Rng, RngExt, rng};
use types::CanisterId;

pub fn random_principal() -> Principal {
    deterministic::random_principal(&mut rng())
}

pub fn random_from_principal<T: From<Principal>>() -> T {
    deterministic::random_from_principal(&mut rng())
}

pub fn random_internet_identity_principal() -> (Principal, Vec<u8>) {
    deterministic::random_internet_identity_principal(&mut rng())
}

pub fn random_delegated_principal(originating_canister_id: CanisterId) -> (Principal, Vec<u8>) {
    deterministic::random_delegated_principal(&mut rng(), originating_canister_id)
}

/// A passkey's public key (ES256, DER wrapped as the IC expects) and its principal
pub fn random_webauthn_principal() -> (Principal, Vec<u8>) {
    let (x, y): ([u8; 32], [u8; 32]) = (rng().random(), rng().random());
    // SEQUENCE { the IC's COSE OID, BIT STRING { COSE map: kty EC2, alg ES256, crv P-256, x, y } }
    let mut public_key = vec![
        0x30, 0x5e, 0x30, 0x0c, 0x06, 0x0a, 0x2b, 0x06, 0x01, 0x04, 0x01, 0x83, 0xb8, 0x43, 0x01, 0x01, 0x03, 0x4e, 0x00,
    ];
    public_key.extend([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]);
    public_key.extend(x);
    public_key.extend([0x22, 0x58, 0x20]);
    public_key.extend(y);

    (Principal::self_authenticating(&public_key), public_key)
}

pub fn random_string() -> String {
    deterministic::random_string(&mut rng())
}

pub fn random_from_u32<T: From<u32>>() -> T {
    deterministic::random_from_u32(&mut rng())
}

pub fn random_from_u128<T: From<u128>>() -> T {
    deterministic::random_from_u128(&mut rng())
}

pub mod deterministic {
    use super::*;

    pub fn random_principal<R: Rng>(rng: &mut R) -> Principal {
        random_from_principal(rng)
    }

    pub fn random_from_principal<R: Rng, T: From<Principal>>(rng: &mut R) -> T {
        let random_bytes = rng.next_u64().to_ne_bytes();

        Principal::from_slice(&random_bytes).into()
    }

    pub fn random_internet_identity_principal<R: Rng>(rng: &mut R) -> (Principal, Vec<u8>) {
        random_delegated_principal(rng, NNS_INTERNET_IDENTITY_CANISTER_ID)
    }

    pub fn random_delegated_principal<R: Rng>(rng: &mut R, originating_canister_id: CanisterId) -> (Principal, Vec<u8>) {
        let algorithm_bytes = [48u8, 60, 48, 12, 6, 10, 43, 6, 1, 4, 1, 131, 184, 67, 1, 2, 3, 44, 0];
        let random_bytes: [u8; 32] = rng.random();

        let mut public_key = Vec::from(algorithm_bytes);
        public_key.push(originating_canister_id.as_slice().len() as u8);
        public_key.extend_from_slice(originating_canister_id.as_slice());
        public_key.extend_from_slice(&random_bytes);

        (Principal::self_authenticating(&public_key), public_key)
    }

    pub fn random_string<R: Rng>(rng: &mut R) -> String {
        rng.next_u32().to_string()
    }

    pub fn random_from_u32<R: Rng, T: From<u32>>(rng: &mut R) -> T {
        let value: u32 = rng.next_u32();
        value.into()
    }

    pub fn random_from_u128<R: Rng, T: From<u128>>(rng: &mut R) -> T {
        let value: u128 = rng.random();
        value.into()
    }
}
