# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

## [[2.0.2263](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2263-identity)] - 2026-12-15

### Changed

- Linking a device with a code only accepts a passkey as the device's sign-in ([#10965](https://github.com/open-chat-labs/open-chat/pull/10965))

## [[2.0.2255](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2255-identity)] - 2026-12-10

### Added

- Add `email_principals_never_used` to the metrics ([#10948](https://github.com/open-chat-labs/open-chat/pull/10948))

### Changed

- An email given when registering is no longer linked to the account by the Identity canister ([#10948](https://github.com/open-chat-labs/open-chat/pull/10948))

## [[2.0.2251](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2251-identity)] - 2026-12-08

### Changed

- Check the expiry of a verified account linking code when it is used ([#10929](https://github.com/open-chat-labs/open-chat/pull/10929))

## [[2.0.2240](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2240-identity)] - 2026-11-25

### Changed

- Keep a session signed in by linking with a code working for 30 days, not 5 minutes ([#10616](https://github.com/open-chat-labs/open-chat/pull/10616))

### Removed

- Remove the old names of the endpoints which the event endpoints replaced, as nothing calls them any more ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

### Fixed

- Ignore temp keys once they expire, not up to a day later when they're removed ([#10616](https://github.com/open-chat-labs/open-chat/pull/10616))

## [[2.0.2162](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2162-identity)] - 2026-10-20

### Added

- Add `c2c_user_index` for the UserIndex's events ([#10019](https://github.com/open-chat-labs/open-chat/pull/10019))

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))

### Removed

- Remove the one-off `post_upgrade` sweep of orphaned WebAuthn keys now that it has run on prod ([#9649](https://github.com/open-chat-labs/open-chat/pull/9649))

## [[2.0.2073](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2073-identity)] - 2026-09-29

### Changed

- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))
- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))

## [[2.0.2055](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2055-identity)] - 2026-09-13

### Removed

- Remove the one-off WebAuthn key repair now that it has run in production ([#9323](https://github.com/open-chat-labs/open-chat/pull/9323))

### Fixed

- Remove WebAuthn keys when a passkey is unlinked or its user deleted, and drop orphaned keys on upgrade ([#9324](https://github.com/open-chat-labs/open-chat/pull/9324))
- Decrement the originating canister count when an auth principal is unlinked ([#9324](https://github.com/open-chat-labs/open-chat/pull/9324))

## [[2.0.2053](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2053-identity)] - 2026-09-07

### Changed

- Encode the index of a user within their canister into `UserId`, so that a canister can hold many users ([#9259](https://github.com/open-chat-labs/open-chat/pull/9259))
- Validate WebAuthn keys at registration and reject any the IC would not accept ([#9280](https://github.com/open-chat-labs/open-chat/pull/9280))

### Fixed

- Repair WebAuthn keys stored with trailing extension bytes and remap their auth principals ([#9279](https://github.com/open-chat-labs/open-chat/pull/9279))

## [[2.0.1979](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1979-identity)] - 2026-04-10

### Removed

- Remove all code relating to captchas ([#8809](https://github.com/open-chat-labs/open-chat/pull/8809))

### Fixed

- Update `ic-certificate-verification` to work with v4 certificates ([#8933](https://github.com/open-chat-labs/open-chat/pull/8933))

## [[2.0.1959](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1959-identity)] - 2026-01-19

### Changed

- Remove `is_current_identity` from `auth_principals` response ([#8804](https://github.com/open-chat-labs/open-chat/pull/8804))
- Support calling `auth_principals` with either auth identity or OC identity ([#8810](https://github.com/open-chat-labs/open-chat/pull/8810))

## [[2.0.1956](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1956-identity)] - 2026-01-16

### Changed

- Expose more details in metrics ([#8803](https://github.com/open-chat-labs/open-chat/pull/8803))

## [[2.0.1944](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1944-identity)] - 2026-01-07

### Added

- Return JWT when user signs in to use as proof of recent sign in ([#8750](https://github.com/open-chat-labs/open-chat/pull/8750))

## [[2.0.1931](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1931-identity)] - 2025-12-04

### Changed

- Move `ic_root_key` to `Environment` trait ([#8701](https://github.com/open-chat-labs/open-chat/pull/8701))
- Take RNG seed in init args ([#8702](https://github.com/open-chat-labs/open-chat/pull/8702))
- Initialize Identity canister with the OC secret key ([#8703](https://github.com/open-chat-labs/open-chat/pull/8703))
- Temporary code to sync existing OC secret key to Identity canister ([#8704](https://github.com/open-chat-labs/open-chat/pull/8704))
- Disallow creating new identities via SignInWithEth/Sol as can be automated ([#8708](https://github.com/open-chat-labs/open-chat/pull/8708))

## [[2.0.1920](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1920-identity)] - 2025-11-26

### Added

- Add `c2c_set_user_identities` to replace `c2c_set_user_ids` ([#8682](https://github.com/open-chat-labs/open-chat/pull/8682))

### Changed

- Switch some endpoints over to using common response types ([#8450](https://github.com/open-chat-labs/open-chat/pull/8450))

## [[2.0.1860](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1860-identity)] - 2025-08-06

### Added

- Implement `get_encryption_key` for getting e2e encryption keys ([#8248](https://github.com/open-chat-labs/open-chat/pull/8248))
- Implement `create_account_linking_code` creates new account linking code, returns existing one if valid ([8358](https://github.com/open-chat-labs/open-chat/pull/8358))
- Implement `verify_account_linking_code` to verify account linking codes and link with temp principal ([8411](https://github.com/open-chat-labs/open-chat/pull/8411))
- Implement `finalise_account_linking_with_code` to link new principal with existing account ([8411](https://github.com/open-chat-labs/open-chat/pull/8411))

### Changed

- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Ensure new account linking codes are always unique ([#8393](https://github.com/open-chat-labs/open-chat/pull/8393))

### Fixed

- Always check temp keys when fetching caller's principal ([#8379](https://github.com/open-chat-labs/open-chat/pull/8379))

## [[2.0.1725](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1725-identity)] - 2025-05-06

### Added

- Implement ability to link new identity by scanning a QR code ([#7892](https://github.com/open-chat-labs/open-chat/pull/7892))

### Changed

- Allow linking to existing identity provided not linked to OC account ([#7886](https://github.com/open-chat-labs/open-chat/pull/7886))

### Removed

- Remove the now deprecated `check_auth_principal` ([#7893](https://github.com/open-chat-labs/open-chat/pull/7893))

## [[2.0.1710](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1710-identity)] - 2025-04-23

### Changed

- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Delete user via Identity canister ([#7795](https://github.com/open-chat-labs/open-chat/pull/7795))
- Expose MessagePack versions of canister endpoints ([#7830](https://github.com/open-chat-labs/open-chat/pull/7830))
- Consolidate certificate verification logic + simplify responses ([#7831](https://github.com/open-chat-labs/open-chat/pull/7831))

## [[2.0.1655](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1655-identity)] - 2025-03-17

### Added

- Support looking up which auth providers a user has linked ([#7603](https://github.com/open-chat-labs/open-chat/pull/7603))

### Changed

- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))

## [[2.0.1608](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1608-identity)] - 2025-02-17

### Changed

- Limit the max number of linked authentication identities to 10 ([#7422](https://github.com/open-chat-labs/open-chat/pull/7422))

### Fixed

- Increment originating canister count when linking new identity ([#7416](https://github.com/open-chat-labs/open-chat/pull/7416))

## [[2.0.1606](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1606-identity)] - 2025-02-14

### Added

- Implement signing in with Passkeys ([#7382](https://github.com/open-chat-labs/open-chat/pull/7382))
- Store the `aaguid` along with each WebAuthn key ([#7409](https://github.com/open-chat-labs/open-chat/pull/7409))

### Changed

- Return `last_used` on each authentication principal ([#7372](https://github.com/open-chat-labs/open-chat/pull/7372))
- Remove auth principal from user record after unlinking ([#7398](https://github.com/open-chat-labs/open-chat/pull/7398))
- Add `is_current_identity`+ `webauthn_key` to auth principals response ([#7410](https://github.com/open-chat-labs/open-chat/pull/7410))

## [[2.0.1594](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1594-identity)] - 2025-01-31

### Added

- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))
- Add ability to unlink previously linked sign-in identities ([#7313](https://github.com/open-chat-labs/open-chat/pull/7313))

### Changed

- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))

## [[2.0.1381](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1381-identity)] - 2024-10-11

### Changed

- Switch from using `canister_sig_util` to `ic-canister-sig-creation` ([#6537](https://github.com/open-chat-labs/open-chat/pull/6537))

### Fixed

- Add missing principal links to the 2 way mapping ([#6562](https://github.com/open-chat-labs/open-chat/pull/6562))

## [[2.0.1373](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1373-identity)] - 2024-10-07

### Changed

- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Extract certificate handling code into `identity_utils` ([#6459](https://github.com/open-chat-labs/open-chat/pull/6459))
- Add serde default attribute in preparation for skipping serialization if default ([#6475](https://github.com/open-chat-labs/open-chat/pull/6475))
- Run check to ensure auth principal <-> user principal maps are in sync ([#6512](https://github.com/open-chat-labs/open-chat/pull/6512))

## [[2.0.1344](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1344-identity)] - 2024-09-10

### Fixed

- Use the mainnet II canister Id rather than the one used in local testing ([#6363](https://github.com/open-chat-labs/open-chat/pull/6363))

## [[2.0.1340](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1340-identity)] - 2024-09-10

### Changed

- Set `is_ii_principal` field to true where that is known to be the case ([#6326](https://github.com/open-chat-labs/open-chat/pull/6326))

## [[2.0.1330](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1330-identity)] - 2024-09-05

### Changed

- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))
- Flag which authentication principals are II principals ([#6321](https://github.com/open-chat-labs/open-chat/pull/6321))

## [[2.0.1311](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1311-identity)] - 2024-08-30

### Changed

- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

### Fixed

- Allow linking existing identities which have not registered as OC users ([#6292](https://github.com/open-chat-labs/open-chat/pull/6292))

## [[2.0.1289](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1289-identity)] - 2024-08-13

### Added

- Add `user_principals` showing current user's principals per auth provider ([#6205](https://github.com/open-chat-labs/open-chat/pull/6205))

### Changed

- Add `AlreadyLinkedToPrincipal` to `initiate_identity_link` response ([#6204](https://github.com/open-chat-labs/open-chat/pull/6204))
- Rename `user_principals` to `auth_principals` ([#6206](https://github.com/open-chat-labs/open-chat/pull/6206))

### Fixed

- Add new principal to `auth_principals` list after linking ([#6207](https://github.com/open-chat-labs/open-chat/pull/6207))
- Only return `AlreadyRegistered` if identity is linked to an OC account ([#6208](https://github.com/open-chat-labs/open-chat/pull/6208))

## [[2.0.1251](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1251-identity)] - 2024-07-25

### Changed

- Only allow identities from approved originating canisters ([#6060](https://github.com/open-chat-labs/open-chat/pull/6060))

## [[2.0.1239](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1239-identity)] - 2024-07-17

### Added

- Support linking multiple auth principals to an OC account ([#5852](https://github.com/open-chat-labs/open-chat/pull/5852))
- Sync userIds to Identity canister ([#6027](https://github.com/open-chat-labs/open-chat/pull/6027))

## [[2.0.1209](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1209-identity)] - 2024-06-20

### Changed

- Require challenge for sign-in by ETH or SOL ([#5952](https://github.com/open-chat-labs/open-chat/pull/5952))

## [[2.0.1207](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1207-identity)] - 2024-06-19

### Changed

- Remove `principal` from `create_identity` response ([#5849](https://github.com/open-chat-labs/open-chat/pull/5849))
- Expose count of auth principals per originating canister in metrics ([#5851](https://github.com/open-chat-labs/open-chat/pull/5851))
- Require challenge for sign-in by ETH or SOL ([#5941](https://github.com/open-chat-labs/open-chat/pull/5941))

## [[2.0.1177](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1177-identity)] - 2024-05-23

### Changed

- Skip captcha for SIWE and SIWS ([#5812](https://github.com/open-chat-labs/open-chat/pull/5812))

## [[2.0.1176](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1176-identity)] - 2024-05-16

### Removed

- Remove code to update user principals ([#5808](https://github.com/open-chat-labs/open-chat/pull/5808))

### Fixed

- Fix principals that were incorrectly migrated multiple times ([#5809](https://github.com/open-chat-labs/open-chat/pull/5809))

## [[2.0.1161](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1161-identity)] - 2024-05-02

### Fixed

- Fix handling of error case when migrating user principal ([#5757](https://github.com/open-chat-labs/open-chat/pull/5757))

## [[2.0.1159](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1159-identity)] - 2024-05-01

### Changed

- Prevent users from creating new identities from legacy principals ([#5751](https://github.com/open-chat-labs/open-chat/pull/5751))

### Fixed

- Retry principal migration if it failed first time ([#5755](https://github.com/open-chat-labs/open-chat/pull/5755))

## [[2.0.1155](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1155-identity)] - 2024-04-28

### Changed

- Add `user_principals` and `auth_principals` to metrics ([#5723](https://github.com/open-chat-labs/open-chat/pull/5723))

## [[2.0.1148](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1148-identity)] - 2024-04-23

### Changed

- Skip Captcha for SignInWithEmail identities ([#5692](https://github.com/open-chat-labs/open-chat/pull/5692))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))

## [[2.0.1133](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1133-identity)] - 2024-04-09

### Changed

- Re-sync principals to Identity canister but excluding bot users ([#5650](https://github.com/open-chat-labs/open-chat/pull/5650))

## [[2.0.1130](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1130-identity)] - 2024-04-05

### Added

- Implement ability to update user principals ([#5220](https://github.com/open-chat-labs/open-chat/pull/5220))
- Sync user principals from the UserIndex canister ([#5264](https://github.com/open-chat-labs/open-chat/pull/5264))
- Implement `migrate_legacy_principal` ([#5274](https://github.com/open-chat-labs/open-chat/pull/5274))
- Expose count of `legacy_principals` in metrics ([#5311](https://github.com/open-chat-labs/open-chat/pull/5311))
- Implement ability to create key delegations for users ([#5328](https://github.com/open-chat-labs/open-chat/pull/5328))
- Add `create_identity` ([#5404](https://github.com/open-chat-labs/open-chat/pull/5404))
- Add job to migrate all principals to new system ([#5557](https://github.com/open-chat-labs/open-chat/pull/5557))
- Require a CAPTCHA for identities which don't originate from II canister ([#5626](https://github.com/open-chat-labs/open-chat/pull/5626))

### Changed

- Fix low risk findings from Identity canister security review ([#5599](https://github.com/open-chat-labs/open-chat/pull/5599))
