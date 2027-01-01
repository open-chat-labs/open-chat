# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

## [[2.0.2270](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2270-storage_bucket)] - 2026-12-30

### Removed

- Remove the one-off which moved what the replaced queue held onto the event queue, now that it has run ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))
- Remove the old names of the endpoints which the event endpoints replaced, as nothing calls them any more ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

### Fixed

- `delete_files` can be limited to the files of one owner ([#11311](https://github.com/open-chat-labs/open-chat/pull/11311))

## [[2.0.2178](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2178-storage_bucket)] - 2026-10-22

### Changed

- Send events to the StorageIndex at its `c2c_storage_bucket` endpoint, in idempotent envelopes ([#10046](https://github.com/open-chat-labs/open-chat/pull/10046))

### Removed

- Remove the `_json` versions of `upload_chunk_v2`, `forward_file`, `delete_file` and `delete_files` ([#10152](https://github.com/open-chat-labs/open-chat/pull/10152))

### Fixed

- Wait out a failed batch's retry delay, rather than retrying it whenever anything else is queued ([#10069](https://github.com/open-chat-labs/open-chat/pull/10069))

## [[2.0.2161](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2161-storage_bucket)] - 2026-10-20

### Added

- Add `c2c_storage_index` for the StorageIndex's events ([#10019](https://github.com/open-chat-labs/open-chat/pull/10019))

### Removed

- Remove the rebuild of the blocked-attempt order queue on upgrade, which backfilled state from before 2.0.2032 and has had nothing to do since ([#10002](https://github.com/open-chat-labs/open-chat/pull/10002))

## [[2.0.2151](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2151-storage_bucket)] - 2026-10-16

### Changed

- Await work inside timers rather than spawning a task from them ([#9971](https://github.com/open-chat-labs/open-chat/pull/9971))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))

### Removed

- Remove `c2c_user_ids_migrated` and replacing migrated users' old ids among files' accessors ([#9922](https://github.com/open-chat-labs/open-chat/pull/9922))

## [[2.0.2117](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2117-storage_bucket)] - 2026-10-08

### Changed

- Remove a removed accessor's files in the background, a file at a time ([#9849](https://github.com/open-chat-labs/open-chat/pull/9849))

### Removed

- Remove `c2c_files`, only needed for the StorageIndex's one-off files backfill ([#9813](https://github.com/open-chat-labs/open-chat/pull/9813))

## [[2.0.2104](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2104-storage_bucket)] - 2026-10-06

### Added

- Add `c2c_files` for the StorageIndex to page through the bucket's files ([#9780](https://github.com/open-chat-labs/open-chat/pull/9780))
- Replace a migrated user's old id with their new one among their files' accessors, so the canister now holding them can delete those files ([#9790](https://github.com/open-chat-labs/open-chat/pull/9790))

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))

### Removed

- Remove `c2c_missing_files`, only needed for the StorageIndex's one-off files reconciliation ([#9788](https://github.com/open-chat-labs/open-chat/pull/9788))

## [[2.0.2095](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2095-storage_bucket)] - 2026-10-05

### Added

- Add `c2c_missing_files` for the StorageIndex to check which of its file references are stale ([#9765](https://github.com/open-chat-labs/open-chat/pull/9765))

### Changed

- Ask for a top up once the cycles above the freezing threshold fall below 1T, or below twice the threshold ([#9748](https://github.com/open-chat-labs/open-chat/pull/9748))
- Check the cycles balance at most once every 5 minutes, so a burst of calls asks for one top up ([#9748](https://github.com/open-chat-labs/open-chat/pull/9748))

### Fixed

- Only return the given accessor's files when looking them up, and unlink a file's owner when it is removed ([#9759](https://github.com/open-chat-labs/open-chat/pull/9759))
- Report a forwarded file to the StorageIndex as the forwarder's ([#9761](https://github.com/open-chat-labs/open-chat/pull/9761))
- Report an upload to the StorageIndex as removed when it's abandoned or expires part way through ([#9765](https://github.com/open-chat-labs/open-chat/pull/9765))

## [[2.0.2066](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2066-storage_bucket)] - 2026-09-29

### Changed

- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))
- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))

### Removed

- Remove the unused `user_ids_updated` field from `c2c_sync_index` ([#9508](https://github.com/open-chat-labs/open-chat/pull/9508))

### Fixed

- Don't retry c2c calls to a method the callee doesn't have, which would otherwise be retried forever ([#9521](https://github.com/open-chat-labs/open-chat/pull/9521))

## [[2.0.2048](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2048-storage_bucket)] - 2026-08-31

### Added

- Optional `source_hash` on `upload_chunk_v2`: the hash of the bytes a client transcoded from (video re-encoded at upload). A verdict on the transcode denylists its declared sources as *derived* - uploads of them are refused platform-wide, but since the bucket cannot verify the claim nobody is sanctioned or reported on a derived match; only bytes a moderator saw carry sanctions ([#9254](https://github.com/open-chat-labs/open-chat/pull/9254))

### Changed

- Serve HTTP range requests by reading only the requested chunks from stable memory rather than materialising the whole blob per request ([#9253](https://github.com/open-chat-labs/open-chat/pull/9253))
- Increase the default response size for open-ended range requests from 256KB to 1MB ([#9253](https://github.com/open-chat-labs/open-chat/pull/9253))

### Fixed

- Treat the last byte position of a `Range` header as inclusive and add the `Accept-Ranges` header ([#9253](https://github.com/open-chat-labs/open-chat/pull/9253))

## [[2.0.2043](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2043-storage_bucket)] - 2026-08-26

### Added

- Token-gated evidence export on `vault_file_chunk` for the NCA reporting service, logged as `ExportedForAuthorityReport` in the chain of custody ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))
- Accept the `SetAuthorityReporter` vault op carrying the service principal and the OC public key needed to verify export tokens ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))

## [[2.0.2032](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2032-storage_bucket)] - 2026-08-20

### Added

- Block and report attempts to upload or forward content which is quarantined pending a verdict, mirroring the post-verdict denylist ([#9162](https://github.com/open-chat-labs/open-chat/pull/9162))

### Fixed

- Fix detection of when to retry c2c calls ([#9106](https://github.com/open-chat-labs/open-chat/pull/9106))

## [[2.0.2009](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2009-storage_bucket)] - 2026-08-10

### Changed

- The vault log records the preservation request a legal hold was applied or cleared under, so the chain of custody shows why evidence was held rather than only that it was ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- A standing legal hold now blocks destruction of vaulted evidence rather than being overridden by it - clearing the hold is a separate, separately logged act ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- The vault log records both the proposing and the confirming operator for a dual-authorized destruction ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))

## [[2.0.2004](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2004-storage_bucket)] - 2026-08-05

### Added

- Evidence vault: quarantine blobs by hash so they are never publicly served and survive every deletion path, with capture metadata, retention clock, legal holds, LE-requested destruction, a hash-chained append-only access log, and a `vault_file_chunk` endpoint restricted to designated reviewers ([#9118](https://github.com/open-chat-labs/open-chat/pull/9118))
- Hashes upheld as CSAM are reported to the storage index so every other bucket denylists them too ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- A quarantine op for a blob which is already vaulted registers the report's evidence claim rather than failing, so a second report holding the same blob keeps it alive ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `vault_log` query - a page of the vault's tamper-evident access log, readable by designated vault reviewers (chain-of-custody evidence for auditors and law enforcement) ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))

### Fixed

- The retention timer is no longer armed for a record which cannot yet expire, which previously left it held indefinitely once its blocking claim resolved ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))

## [[2.0.1857](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1857-storage_bucket)] - 2025-08-05

### Fixed

- Maintain event ordering when retrying failed c2c calls ([#8429](https://github.com/open-chat-labs/open-chat/pull/8429))

## [[2.0.1840](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1840-storage_bucket)] - 2025-07-25

### Changed

- Include more details in failed c2c call errors ([#7749](https://github.com/open-chat-labs/open-chat/pull/7749))
- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Add delay before retrying c2c call under certain error conditions ([#8355](https://github.com/open-chat-labs/open-chat/pull/8355))
- Simplify cycles balance check now that `liquid_cycle_balance` is available ([#8374](https://github.com/open-chat-labs/open-chat/pull/8374))
- Support range headers when accessing files ([#8380](https://github.com/open-chat-labs/open-chat/pull/8380))
- Reduce default range response chunk size to 256KB ([#8386](https://github.com/open-chat-labs/open-chat/pull/8386))

## [[2.0.1681](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1681-storage_bucket)] - 2025-04-02

### Added

- Add MessagePack versions of canister endpoints ([#7347](https://github.com/open-chat-labs/open-chat/pull/7347))
- Add JSON versions of canister endpoints ([#7374](https://github.com/open-chat-labs/open-chat/pull/7374))

### Changed

- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))
- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Support passing common state to timer job batches ([#7705](https://github.com/open-chat-labs/open-chat/pull/7705))

## [[2.0.1573](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1573-storage_bucket)] - 2025-01-21

### Changed

- Sync heap and stable memory sizes to StorageIndex ([#7192](https://github.com/open-chat-labs/open-chat/pull/7192))
- Simplify handling of file expiration ([#7195](https://github.com/open-chat-labs/open-chat/pull/7195))
- Use macro to create grouped timer job types ([#7224](https://github.com/open-chat-labs/open-chat/pull/7224))

## [[2.0.1560](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1560-storage_bucket)] - 2025-01-09

### Changed

- Clean up after users and files migrated to stable memory ([#7182](https://github.com/open-chat-labs/open-chat/pull/7182))
- Expose expiration queue length in metrics ([#7189](https://github.com/open-chat-labs/open-chat/pull/7189))

## [[2.0.1558](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1558-storage_bucket)] - 2025-01-09

### Changed

- Remove code to migrate users to stable memory ([#7182](https://github.com/open-chat-labs/open-chat/pull/7182))
- Regular job to remove old pending files ([#7183](https://github.com/open-chat-labs/open-chat/pull/7183))
- Revert field name changes until the old fields have been removed ([#7185](https://github.com/open-chat-labs/open-chat/pull/7185))

## [[2.0.1557](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1557-storage_bucket)] - 2025-01-08

### Changed

- Reduce size of users map when serialized ([#7175](https://github.com/open-chat-labs/open-chat/pull/7175))
- Introduce `StableMemoryMap` trait to simplify storing in stable memory ([#7176](https://github.com/open-chat-labs/open-chat/pull/7176))
- Migrate user records to stable memory ([#7178](https://github.com/open-chat-labs/open-chat/pull/7178))

## [[2.0.1555](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1555-storage_bucket)] - 2025-01-07

### Changed

- Remove file data from being stored on the heap ([#7171](https://github.com/open-chat-labs/open-chat/pull/7171))

## [[2.0.1553](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1553-storage_bucket)] - 2025-01-07

### Changed

- Reduce storage bucket memory usage ([#7103](https://github.com/open-chat-labs/open-chat/pull/7103))
- Move file metadata to stable memory ([#7120](https://github.com/open-chat-labs/open-chat/pull/7120))

## [[2.0.1532](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1532-storage_bucket)] - 2024-12-19

### Changed

- Push any remaining events still queued in the old events system ([#7065](https://github.com/open-chat-labs/open-chat/pull/7065))

## [[2.0.1522](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1522-storage_bucket)] - 2024-12-16

### Changed

- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))
- Avoid having to regenerate rng seed after each upgrade ([#7043](https://github.com/open-chat-labs/open-chat/pull/7043))
- Use `GroupedTimerJobQueue` to sync events to storage index ([#7047](https://github.com/open-chat-labs/open-chat/pull/7047))

## [[2.0.1420](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1420-storage_bucket)] - 2024-10-28

### Added

- Expose MessagePack versions of StorageBucket APIs ([#6318](https://github.com/open-chat-labs/open-chat/pull/6318))
- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))

### Changed

- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))
- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Add serde default attribute in preparation for skipping serialization if default ([#6475](https://github.com/open-chat-labs/open-chat/pull/6475))
- Avoid using `heartbeat` to sync events to StorageIndex canister ([#6688](https://github.com/open-chat-labs/open-chat/pull/6688))
- Avoid using `heartbeat` to remove expired files ([#6689](https://github.com/open-chat-labs/open-chat/pull/6689))

## [[2.0.1325](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1325-storage_bucket)] - 2024-09-03

### Changed

- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

## [[2.0.1206](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1206-storage_bucket)] - 2024-06-19

### Changed

- Seed rng with entropy before calling `raw_rand` to get randomness ([#5454](https://github.com/open-chat-labs/open-chat/pull/5454))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))
- Add cacheable resource header ([#5947](https://github.com/open-chat-labs/open-chat/pull/5947))

## [[2.0.1030](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1030-storage_bucket)] - 2024-01-25

### Changed

- Increase StorageBucket size limit to 64GB ([#5249](https://github.com/open-chat-labs/open-chat/pull/5249))

## [[2.0.984](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.984-storage_bucket)] - 2023-12-19

### Changed

- Use dynamic buffer size when reading from stable memory ([#4683](https://github.com/open-chat-labs/open-chat/pull/4683))
- Avoid reseeding random number generator after each upgrade ([#4755](https://github.com/open-chat-labs/open-chat/pull/4755))
- Update dependencies ([#4770](https://github.com/open-chat-labs/open-chat/pull/4770))
- Regenerate random number generator seed across upgrades ([#4814](https://github.com/open-chat-labs/open-chat/pull/4814))

## [[2.0.757](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.757-storage_bucket)] - 2023-07-20

### Changed

- Avoid using `candid::Func` type directly ([#3983](https://github.com/open-chat-labs/open-chat/pull/3983))

## [[2.0.717](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.717-storage_bucket)] - 2023-06-12

### Changed

- Get `freezing_limit` from system in `check_cycles_balance` ([#3767](https://github.com/open-chat-labs/open-chat/pull/3767))

## [[2.0.708](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.708-storage_bucket)] - 2023-06-01

### Added

- Add `git_commit_id` to metrics ([#3691](https://github.com/open-chat-labs/open-chat/pull/3691))

### Removed

- Removed code only needed for previous upgrade ([#3248](https://github.com/open-chat-labs/open-chat/pull/3248))

## [[2.0.613](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.613-storage_bucket)] - 2023-02-24

### Changed

- Merge OpenStorage into the OpenChat repo ([#3185](https://github.com/open-chat-labs/open-chat/pull/3185))
