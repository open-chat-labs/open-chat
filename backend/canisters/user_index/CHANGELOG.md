# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

### Fixed

- Retry Diamond renewals which fail because the user's canister or the ledger is unavailable ([#11313](https://github.com/open-chat-labs/open-chat/pull/11313))

## [[2.0.2249](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2249-user_index)] - 2026-12-08

### Changed

- Include the user id in the Diamond membership proof ([#10926](https://github.com/open-chat-labs/open-chat/pull/10926))

## [[2.0.2242](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2242-user_index)] - 2026-12-02

### Added

- Store the reason each reporter gives with a report, and show the reasons on the moderation report card ([#10741](https://github.com/open-chat-labs/open-chat/pull/10741))

## [[2.0.2230](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2230-user_index)] - 2026-11-12

### Removed

- Stop counting each user's prize claims, which limited them to 10 in 24 hours ([#10475](https://github.com/open-chat-labs/open-chat/pull/10475))
- Remove `c2c_registration_dates`, which only the LocalUserIndexes' registration date backfill called ([#10476](https://github.com/open-chat-labs/open-chat/pull/10476))

## [[2.0.2224](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2224-user_index)] - 2026-11-11

### Added

- Send each user's registration date to the LocalUserIndexes, and let them look up those of users they hold without one ([#10463](https://github.com/open-chat-labs/open-chat/pull/10463))

## [[2.0.2219](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2219-user_index)] - 2026-11-09

### Added

- Count each user's prize claims, limiting them to 10 in 24 hours ([#10443](https://github.com/open-chat-labs/open-chat/pull/10443))

### Removed

- Remove the Cloudflare Turnstile config for prize claims ([#10442](https://github.com/open-chat-labs/open-chat/pull/10442))

## [[2.0.2213](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2213-user_index)] - 2026-11-06

### Changed

- A text classifier CSAM flag no longer suspends the sender before a moderator's verdict; media hash matches still do, and upgrade an open report on the same message ([#10361](https://github.com/open-chat-labs/open-chat/pull/10361))

### Added

- Support bot command args that are only visible when a condition is met (eg. when game is "chess") ([#10350](https://github.com/open-chat-labs/open-chat/pull/10350))
- Protect against bots making prize claims by using Cloudflare Turnstile ([#10395](https://github.com/open-chat-labs/open-chat/pull/10395))

### Fixed

- A reported message's classified text is kept on the report for every outcome, so authority filings and the alert a CSAM assertion posts on a flagged-only report include it ([#10394](https://github.com/open-chat-labs/open-chat/pull/10394))

## [[2.0.2203](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2203-user_index)] - 2026-11-02

### Added

- Add support for the new MiniApp message content type ([#10300](https://github.com/open-chat-labs/open-chat/pull/10300))
- Add `set_mini_app_service_principal`, with which a platform operator tells the LocalUserIndexes which principal the MiniApp service runs as ([#10300](https://github.com/open-chat-labs/open-chat/pull/10300), [#10331](https://github.com/open-chat-labs/open-chat/pull/10331))
- Bots' definitions list their MiniApps, each with a name and an image URL, which the card for an app names ([#10323](https://github.com/open-chat-labs/open-chat/pull/10323), [#10340](https://github.com/open-chat-labs/open-chat/pull/10340))

## [[2.0.2199](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2199-user_index)] - 2026-10-27

### Added

- Show how many accounts are bridged and linked on each platform in the metrics ([#10243](https://github.com/open-chat-labs/open-chat/pull/10243))
- Tell whoever links a Discord/Telegram/Twitch account what they've been paid of the tips held for it ([#10249](https://github.com/open-chat-labs/open-chat/pull/10249))

### Removed

- Remove the one-off which synced linked accounts to the LocalUserIndexes, now that it has run ([#10257](https://github.com/open-chat-labs/open-chat/pull/10257))
- Remove `c2c_set_avatar`, as MultiUser canisters now send avatar changes through their LocalUserIndex ([#10257](https://github.com/open-chat-labs/open-chat/pull/10257))

## [[2.0.2190](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2190-user_index)] - 2026-10-26

### Added

- Sync linked Discord/Telegram accounts to the LocalUserIndexes ([#10210](https://github.com/open-chat-labs/open-chat/pull/10210))
- Add Twitch as a bridged platform, so users can link their Twitch accounts ([#10214](https://github.com/open-chat-labs/open-chat/pull/10214))
- Hold funds sent to unlinked Discord/Telegram/Twitch accounts, eg. tips, for whoever links them, refund if not linked within 30 days ([#10218](https://github.com/open-chat-labs/open-chat/pull/10218))
- Pay held funds to whoever links the account, or refund them after 30 days ([#10220](https://github.com/open-chat-labs/open-chat/pull/10220))
- Keep whether a Discord account is a bot or webhook on its profile ([#10225](https://github.com/open-chat-labs/open-chat/pull/10225))

## [[2.0.2186](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2186-user_index)] - 2026-10-23

### Added

- Show each bot's data encoding on the `/bots` page ([#10153](https://github.com/open-chat-labs/open-chat/pull/10153))

### Changed

- Limit users to one linked account per platform (Discord/Telegram) ([#10169](https://github.com/open-chat-labs/open-chat/pull/10169))
- Store each Telegram user's `photo_id` so we can display their avatars within OpenChat ([#10196](https://github.com/open-chat-labs/open-chat/pull/10196))

### Removed

- Remove the one-off which moved what the replaced queues held onto the event queues, now that it has run ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))
- Remove the fire-and-forget handler, which nothing has sent through since the switch to event queues ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))
- Remove the old names of the endpoints which the event endpoints replaced, as nothing calls them any more ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))
- Remove the timer jobs which set a user's suspension in each of their chats, which are no longer queued ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

## [[2.0.2176](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2176-user_index)] - 2026-10-22

### Added

- Add `set_bridge_bot` for a platform operator to set the bot that bridges Discord or Telegram ([#10052](https://github.com/open-chat-labs/open-chat/pull/10052))
- Keep the latest profile of each account a bridge bot relays messages from, with `bridged_users` to look them up ([#10052](https://github.com/open-chat-labs/open-chat/pull/10052))
- Let users link their Discord or Telegram accounts from their profile, by a code the bridge bot redeems ([#10070](https://github.com/open-chat-labs/open-chat/pull/10070))

### Changed

- Send events to the LocalUserIndexes, the Identity canister and the StorageIndex at their `c2c_user_index` endpoints, the StorageIndex's from one queue ([#10023](https://github.com/open-chat-labs/open-chat/pull/10023))
- Send moderation actions and suspensions to groups and communities, and vault ops to the StorageIndex, as events ([#10033](https://github.com/open-chat-labs/open-chat/pull/10033))
- Call the Identity canister's and StorageIndex's event endpoints best-effort ([#10050](https://github.com/open-chat-labs/open-chat/pull/10050))
- Reject bots which use the JSON data encoding ([#10055](https://github.com/open-chat-labs/open-chat/pull/10055))

### Fixed

- Tell new LocalUserIndexes of the existing bots, and the LocalUserIndexes and StorageIndex of bots' principal changes ([#10055](https://github.com/open-chat-labs/open-chat/pull/10055))
- Wait out a failed batch's retry delay, rather than retrying it whenever anything else is queued ([#10069](https://github.com/open-chat-labs/open-chat/pull/10069))

## [[2.0.2165](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2165-user_index)] - 2026-10-20

### Added

- Add `c2c_local_index` for the LocalUserIndexes' events, to replace `c2c_local_user_index` ([#10047](https://github.com/open-chat-labs/open-chat/pull/10047))

## [[2.0.2155](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2155-user_index)] - 2026-10-19

### Added

- Add `c2c_storage_index` and `c2c_translations` for the StorageIndex's and Translations canister's events ([#10029](https://github.com/open-chat-labs/open-chat/pull/10029))
- Take CSAM detections and moderation referrals as events from the LocalUserIndexes ([#10029](https://github.com/open-chat-labs/open-chat/pull/10029))

### Changed

- Take avatar changes from the LocalUserIndexes rather than the MultiUser canisters ([#10011](https://github.com/open-chat-labs/open-chat/pull/10011))
- Add/remove platform moderators without calling into their MultiUser canisters ([#10011](https://github.com/open-chat-labs/open-chat/pull/10011))
- Sync events to the LocalUserIndexes and users to the Identity canister through timer job queues ([#10012](https://github.com/open-chat-labs/open-chat/pull/10012))

## [[2.0.2154](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2154-user_index)] - 2026-10-16

### Added

- Let platform operators set an Alchemy API key, which is passed on to every LocalUserIndex ([#9995](https://github.com/open-chat-labs/open-chat/pull/9995))

### Changed

- Await work inside timers rather than spawning a task from them ([#9971](https://github.com/open-chat-labs/open-chat/pull/9971))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))

### Removed

- Remove the `unique_person_proofs_submitted` metric ([#9961](https://github.com/open-chat-labs/open-chat/pull/9961))
- Remove the one-offs which replaced old user ids in the reports, told the storage buckets the vault reviewers' latest ids and dropped the User canister's wasm, now that they have run ([#9965](https://github.com/open-chat-labs/open-chat/pull/9965))

## [[2.0.2140](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2140-user_index)] - 2026-10-14

### Changed

- Award external achievements to users' latest ids, refusing any id which isn't a user's ([#9953](https://github.com/open-chat-labs/open-chat/pull/9953))
- Tell the storage buckets the vault reviewers' latest ids ([#9954](https://github.com/open-chat-labs/open-chat/pull/9954))

### Removed

- Remove the one-off which deleted the two users stuck on 0.0.0, now that it has run ([#9915](https://github.com/open-chat-labs/open-chat/pull/9915))
- Remove the User canister, along with upgrading User canisters and migrating users to MultiUser canisters ([#9919](https://github.com/open-chat-labs/open-chat/pull/9919))

### Fixed

- Replace migrated users' old ids with their latest in reported messages, including new ones, so that sanctions reach the sender ([#9941](https://github.com/open-chat-labs/open-chat/pull/9941))

## [[2.0.2131](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2131-user_index)] - 2026-10-12

### Fixed

- Delete the two users whose canisters are stuck on 0.0.0, cancelling their migrations ([#9903](https://github.com/open-chat-labs/open-chat/pull/9903))

## [[2.0.2114](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2114-user_index)] - 2026-10-08

### Added

- Pass a migrated user's daily puzzle data on to the LocalUserIndex holding their new id ([#9841](https://github.com/open-chat-labs/open-chat/pull/9841))

### Removed

- Remove the one-offs which queued the users migrated so far for the StorageIndex and moved their bots, now that they have run ([#9823](https://github.com/open-chat-labs/open-chat/pull/9823))
- Remove the retrying of `c2c_user_ids_migrated` until the StorageIndex has it, now that it has ([#9823](https://github.com/open-chat-labs/open-chat/pull/9823))

## [[2.0.2112](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2112-user_index)] - 2026-10-07

### Added

- Send each migrated user's old and new ids to the StorageIndex, including, once, those migrated so far ([#9790](https://github.com/open-chat-labs/open-chat/pull/9790))

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))
- Instantiate the msgpack (de)serializers of widely shared types once, in `types`, cutting the code by 129KB ([#9804](https://github.com/open-chat-labs/open-chat/pull/9804))
- Bump the rmp-serde fork to one which reads numbers before visiting them, cutting the code by 620KB ([#9808](https://github.com/open-chat-labs/open-chat/pull/9808))

### Removed

- Remove the one-off which set the DailyPuzzle canister id, now that it has run ([#9775](https://github.com/open-chat-labs/open-chat/pull/9775))

### Fixed

- Retry payments whose ledger can't be called after a growing delay rather than every round, and park those to uninstalled or deleted ledgers ([#9792](https://github.com/open-chat-labs/open-chat/pull/9792))
- Move bots installed in a migrated user's direct chats onto their new id and LocalUserIndex, and tell each bot, including for users migrated so far ([#9819](https://github.com/open-chat-labs/open-chat/pull/9819))

## [[2.0.2097](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2097-user_index)] - 2026-10-05

### Added

- One-off in `post_upgrade` which records the prod DailyPuzzle canister id and pushes it to every LocalUserIndex, in place of a governance proposal. Release only once the DailyPuzzle canister has its wasm ([#9768](https://github.com/open-chat-labs/open-chat/pull/9768))

### Removed

- Remove the Registry id from the LocalUserIndexes' upgrade args ([#9738](https://github.com/open-chat-labs/open-chat/pull/9738))

## [[2.0.2085](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2085-user_index)] - 2026-10-02

### Added

- Accept a `page_index` in `search`, so callers can look beyond the first page of results ([#9710](https://github.com/open-chat-labs/open-chat/pull/9710))

### Changed

- Stop retrying events sent to the NotificationsIndex and OnlineUsers canisters when `c2c_user_index` isn't found, now that both have it ([#9676](https://github.com/open-chat-labs/open-chat/pull/9676))

### Removed

- Remove the one-off `post_upgrade` jobs now that they have run on prod, along with the state only they used ([#9676](https://github.com/open-chat-labs/open-chat/pull/9676))
- Remove the one-off job which fetched each user's last online date, now that it has finished on prod ([#9676](https://github.com/open-chat-labs/open-chat/pull/9676))

### Fixed

- Tell each LocalUserIndex which of its users have a direct chat with, or have blocked, a migrated user ([#9697](https://github.com/open-chat-labs/open-chat/pull/9697))
- Send events naming a migrated user by an old id on to the LocalUserIndex holding their new id ([#9706](https://github.com/open-chat-labs/open-chat/pull/9706))

## [[2.0.2080](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2080-user_index)] - 2026-09-30

### Added

- Pass the Registry's canister id to each LocalUserIndex when installing and upgrading it ([#9623](https://github.com/open-chat-labs/open-chat/pull/9623))
- Store a map of the old to the new id of each user migrated to a MultiUser canister, sending each entry to every LocalUserIndex, including any added later ([#9536](https://github.com/open-chat-labs/open-chat/pull/9536))
- Add the `migrated_user_ids` query, which takes a list of user ids and returns the latest id of each user in it who has been migrated to a MultiUser canister ([#9538](https://github.com/open-chat-labs/open-chat/pull/9538))
- Include in `UserIdMigrated` the groups and communities the migrated user is in, for the LocalUserIndexes to notify ([#9543](https://github.com/open-chat-labs/open-chat/pull/9543))
- Add `export_migrating_user`, for governance principals in test mode only, which pulls everything a user being migrated exports, as the MultiUser canister will ([#9547](https://github.com/open-chat-labs/open-chat/pull/9547))
- Add `cancel_user_migration`, for governance principals in test mode only, which cancels a user's migration via their User canister's `c2c_cancel_migration` ([#9553](https://github.com/open-chat-labs/open-chat/pull/9553))
- Add a one-off job which fetches the last online date of every user from the OnlineUsers canister in batches of 500, storing them in a temporary map separate from the `UserMap`, so that the users who haven't been online for the longest can be migrated first ([#9557](https://github.com/open-chat-labs/open-chat/pull/9557))
- Accept a `user_id` in `c2c_set_avatar`, so a MultiUser canister can set the avatar id of one of its users ([#9560](https://github.com/open-chat-labs/open-chat/pull/9560))
- Add `migrate_users` which queues users to be migrated to MultiUser canisters ([#9582](https://github.com/open-chat-labs/open-chat/pull/9582))
- Once a User canister is ready for migration, instruct the destination MultiUser canister that it should start the import ([#9587](https://github.com/open-chat-labs/open-chat/pull/9587))
- Once a MultiUser canister has imported a migrating user, switch them over to their new id, re-keying them here and telling the Identity canister and every LocalUserIndex ([#9602](https://github.com/open-chat-labs/open-chat/pull/9602))
- Add `previous_user_ids` to the current user in `current_user` and `users` responses ([#9608](https://github.com/open-chat-labs/open-chat/pull/9608))
- Cancel user migrations which make no progress for an hour, and only unfreeze a user's canister once the MultiUser canister has abandoned importing them ([#9610](https://github.com/open-chat-labs/open-chat/pull/9610))
- Notify the OnlineUsers canister when a user is migrated ([#9632](https://github.com/open-chat-labs/open-chat/pull/9632))

### Changed

- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))
- Return a user migrated to a MultiUser canister under their latest id from `users` and `user` when they are looked up by an earlier one, with the earlier ids they were looked up by as `previous_user_ids` so the client can map them to their latest id. `users` returns each such user once and in full, whether or not they have been updated since, and returns `current_user` whether or not they have been updated if the caller is looked up by an earlier id ([#9549](https://github.com/open-chat-labs/open-chat/pull/9549))
- Make `create_multi_user_canister` callable by platform operators ([#9569](https://github.com/open-chat-labs/open-chat/pull/9569))
- Make `set_multi_user_canisters_enabled` callable by platform operators ([#9574](https://github.com/open-chat-labs/open-chat/pull/9574))
- Store the date created and user count of each MultiUser canister alongside its LocalUserIndex, keeping the count up to date as users are created, deleted and migrated, and include them in `metrics` ([#9575](https://github.com/open-chat-labs/open-chat/pull/9575))
- Once enabled, route newly registering users to the MultiUser canister with the fewest users ([#9579](https://github.com/open-chat-labs/open-chat/pull/9579))

### Removed

- Remove the deprecated AirdropBot's canister id, and its registration as a user on a fresh install ([#9595](https://github.com/open-chat-labs/open-chat/pull/9595))

### Fixed

- Don't retry c2c calls to a method the callee doesn't have, which would otherwise be retried forever ([#9521](https://github.com/open-chat-labs/open-chat/pull/9521))
- Move bot installations in a user's direct chat which were recorded under a `Group` or `Community` location back to the `User` location, since their events were being routed to a group or community that doesn't exist ([#9522](https://github.com/open-chat-labs/open-chat/pull/9522))
- Tell the NotificationsIndex when a user is migrated, so it stops knowing them by their old id ([#9627](https://github.com/open-chat-labs/open-chat/pull/9627))
- Move the blocked-user pairs naming a migrated user onto their new id, including those blocked or unblocked by their old id afterwards ([#9630](https://github.com/open-chat-labs/open-chat/pull/9630))

## [[2.0.2064](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2064-user_index)] - 2026-09-23

### Added

- Add `refund_deleted_user_cycles` for platform operators, which sends each deleted user's canister to the LocalUserIndex on its subnet (using the NNS registry's routing table) to have the cycles it still holds refunded ([#9476](https://github.com/open-chat-labs/open-chat/pull/9476))
- Add `set_call_push_enabled` and `call_push_enabled` for platform operators, fanning the value out to every LocalUserIndex and seeding new ones ([#9509](https://github.com/open-chat-labs/open-chat/pull/9509))
- One-off `post_upgrade` job which queues the cycles held by previously deleted users' canisters to be refunded, running only once however many times the canister is upgraded ([#9511](https://github.com/open-chat-labs/open-chat/pull/9511))

### Changed

- Extract `deep_message_links` into its own library and drop the direct dependency on `chat_events` ([#9493](https://github.com/open-chat-labs/open-chat/pull/9493))
- Return the account of a user's principal as their `icp_account` from `current_user` if they aren't alone in their canister, since that is their wallet ([#9505](https://github.com/open-chat-labs/open-chat/pull/9505))
- Take the payment for an external achievement from the submitter's wallet, which for a user in a MultiUser canister is their principal's account ([#9505](https://github.com/open-chat-labs/open-chat/pull/9505))

## [[2.0.2058](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2058-user_index)] - 2026-09-18

### Added

- Support paying for Diamond membership from external wallets using ICRC2 ([#9265](https://github.com/open-chat-labs/open-chat/pull/9265))
- Add `upgrade_multi_user_canister_wasm` and `create_multi_user_canister` so MultiUser canisters can be installed and upgraded via the LocalUserIndexes ([#9311](https://github.com/open-chat-labs/open-chat/pull/9311))
- Add `set_multi_user_canisters_enabled` endpoint which fans out to the LocalUserIndexes ([#9314](https://github.com/open-chat-labs/open-chat/pull/9314))
- Add `set_daily_puzzle_canister_id` proposal endpoint which fans out the daily_puzzle canister id to the LocalUserIndexes, replayed to any added later ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))

### Changed

- Encode the index of a user within their canister into `UserId`, so that a canister can hold many users ([#9259](https://github.com/open-chat-labs/open-chat/pull/9259))
- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))
- Pass the target `user_id` in calls to User canisters ([#9401](https://github.com/open-chat-labs/open-chat/pull/9401))
- Accept `c2c_report_message` from MultiUser canisters, which report on behalf of the users they hold ([#9477](https://github.com/open-chat-labs/open-chat/pull/9477))

### Removed

- Remove the one-off `post_upgrade` privilege re-sync now that it has run on prod in the 2.0.2046 release ([#9255](https://github.com/open-chat-labs/open-chat/pull/9255))
- Remove the referral reward payment handling, which has been unreachable since referrals were rewarded in CHIT ([#9289](https://github.com/open-chat-labs/open-chat/pull/9289))

### Fixed

- Reject upgrade filters which name canisters the index has no mapping for, rather than silently dropping them and reporting success ([#9311](https://github.com/open-chat-labs/open-chat/pull/9311))

## [[2.0.2046](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2046-user_index)] - 2026-08-26

### Added

- Automated NCA (CSEA-IRP) filing path for the off-chain reporting service: `authority_report_token` mints a vault-export + submitter token pair, `record_authority_report_attempt` opens a crash-safe attempt marker and returns the certified report data, and `clear_authority_report_attempt` / `record_authority_report_filed` complete the loop, classifying failures into the new `Attempting`, `ContingencyRequired` and `ValidationFailed` report states ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))
- `SetAuthorityReporter` protected action registers the reporting service's principal and delivers the OC public key to every storage bucket via the storage_index ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))
- Expose the registered authority reporter in `moderation_config` ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))
- Persist a content excerpt on reports ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))

### Changed

- When a report is dismissed, tell the reporter the message may still break the rules of its group or community and suggest raising it with the owners ([#9175](https://github.com/open-chat-labs/open-chat/pull/9175))
- Suspension freezes every privilege: suspended platform moderators and operators fail the role guards (including `inspect_message`), their role flags on the local user indexes and the bucket vault-reviewer allowlist are resynced on suspend/unsuspend, and lookups mask their role flags while suspended ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))
- One-off `post_upgrade` re-sync of privileges for accounts already suspended at deploy time ([#9245](https://github.com/open-chat-labs/open-chat/pull/9245))

## [[2.0.2039](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2039-user_index)] - 2026-08-20

### Changed

- Bump the current terms version to 2 so users are asked to accept the updated terms naming the PhotoDNA/Microsoft media-matching processor ([#9174](https://github.com/open-chat-labs/open-chat/pull/9174))

## [[2.0.2030](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2030-user_index)] - 2026-08-20

### Added

- Add the `SetMediaScanConfig` protected action (dual-authorized) to register media scanner principals and enable media scanning across local user indexes ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))
- Record media hash-match provenance (provider, source, match distance, match id) on CSAM reports and moderation alerts ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))
- Post a notice to the internal moderation channel when a local index reports the media scan pipeline stalled, and when it recovers ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))
- Refuse to enable media scanning while the internal moderation channel is unconfigured - detections would sanction and record reports but every alert surface would be dark ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))
- Create a first-class resolvable moderation report, with an authority-report register entry, for every blocked attempt to re-post CSAM content: immediately due for adjudicated content, mirroring the original report's verdict for content pending review ([#9162](https://github.com/open-chat-labs/open-chat/pull/9162))

### Changed

- Never send message media to the OpenAI moderation API - classification is text-only ([#9149](https://github.com/open-chat-labs/open-chat/issues/9149))
- Automated moderation never lifts, downgrades or laterally replaces a manual moderator suspension; it may only escalate a timed one to indefinite. Enforced in the suspension primitives and re-checked when the suspension is written ([#9162](https://github.com/open-chat-labs/open-chat/pull/9162))
- A human verdict supersedes an in-flight detection suspension: automated suspension jobs record the report which caused them and refuse to commit once it is resolved ([#9162](https://github.com/open-chat-labs/open-chat/pull/9162))

### Fixed

- Fix detection of when to retry c2c calls ([#9106](https://github.com/open-chat-labs/open-chat/pull/9106))

## [[2.0.2011](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2011-user_index)] - 2026-08-10

### Added

- Dual authorization for the irreversible platform-operator actions: destroying vaulted evidence, designating vault reviewers, setting the OpenAI API key and setting the internal moderation channel are now proposed by one operator and confirmed by a different one, with proposals expiring after 14 days and every proposal, confirmation, cancellation and expiry recorded in an append-only hash-chained log whose chain head is published in metrics ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- Protected actions are validated when proposed as well as when confirmed, so an action which could never be applied is never queued, and a proposal which becomes invalid while pending is refused rather than executed ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- At most one proposal per protected action kind is pending at a time: an identical re-proposal is idempotent, and a different payload supersedes the pending one under a new id, so a stale screen cannot confirm a payload which was replaced ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))

### Changed

- A moderator can resolve a report carrying their own CSAM assertion only by upholding it as CSAM - the maximum-scrutiny outcome, under which the evidence is retained and an authority report becomes due. Barring every verdict deadlocked a reviewer who is the only one available: obliged to act on what they found, but able neither to close the case nor reach the authority-report step. Dismissal remains barred because it is the judgment which records a false report against the asserter, and that judgment must be independent; downgrading to an ordinary violation is barred because it would close the case, release the evidence and skip every escalation - burying the question of whether the assertion was false ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- Operator functions alert the other platform operators directly rather than posting to the internal moderation channel: the channel is itself configured by a protected action, so alerts would otherwise be invisible until it was set up, and an operator whose key is compromised cannot redirect them away from their colleagues ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- Clearing a legal hold on evidence whose release is already pending performs that release, so this case now requires dual authorization too - it was a route around the two-operator rule on destruction. Setting a hold, and clearing one with no release pending, remain single-actor ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- Destroying vaulted evidence is refused while a legal hold stands, rather than the destruction being reported and then silently refused by the storage bucket ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- Legal holds are honoured across reports sharing a blob: a hold placed via one report blocks destruction proposed via a sibling report holding the same blob, and a deferred release requested via a sibling marks the held report so that clearing its hold requires dual authorization ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))

### Fixed

- The subject of a report can no longer act on it through any surface other than the verdict. Recording the authority report as filed, changing the legal hold, and proposing or confirming the destruction of the evidence are all refused for a report against the actor's own message. Dual authorization is a two-person rule, not a conflict-of-interest rule: a second operator's confirmation was never a substitute for the acting operator not being the party ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))
- A moderator can no longer unsuspend themselves. Suspension does not strip moderator status, so the subject of an upheld report could reverse the sanction it imposed one call after the verdict landed - the resolve-time party check stopped them returning the verdict, but not undoing its effect ([#9136](https://github.com/open-chat-labs/open-chat/issues/9136))

## [[2.0.2007](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2007-user_index)] - 2026-08-06

### Added

- `set_vault_legal_hold` and `destroy_vault_evidence` (platform operator) - apply or lift a preservation hold on a report's vaulted evidence, and destroy it on a law enforcement request ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Hash-match upload suspensions are recorded against the user, making them contestable (Article 22) and visible to the dismissal-safety check, and the uploader is told why they were suspended ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Reports which assert child sexual abuse content quarantine the media and delete the message immediately - the material is never viewed outside the quarantine framework - while the suspension waits for the human verdict ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `accept_terms` - records the user's affirmative acceptance of the platform terms (version + timestamp), returned via `current_user` so clients can show a blocking terms-updated notice ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `set_moderation_referral_config` (platform operator) - configures which classifier categories (other than sexual/minors) refer messages for human moderator review, with a score threshold per category ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `c2c_moderation_referral` - a high-scoring classifier hit for a configured category creates a resolvable report and alerts the moderators; no action is taken unless a human upholds it ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Proactive CSAM detections now create resolvable reports so the auto-sanction can be upheld, dismissed (reversing it in full), or contested by the sender ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `contest_moderation_sanction` - the sanctioned sender can contest an automated decision, queuing it for priority human verdict ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- `set_vault_reviewers` (platform operator) - designates vault reviewers from among the platform moderators, synced to the storage buckets ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Authority-report register with `authority_reports` query and `record_authority_report_filed` (platform operator) - the filed-report compliance evidence ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Quarantine media in the evidence vault on CSAM detection (both pipeline and report flows), releasing or retaining it per the verdict ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))

### Fixed

- A timed suspension's expiry no longer lifts a later, unrelated suspension (eg. an indefinite CSAM suspension which replaced it) ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- An upheld (non-CSAM) verdict no longer downgrades the suspension while another report still keeps the sender sanctioned ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Moderators can no longer resolve a report against their own message ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- The read-gate flag and the deletion of CSAM content are applied in a single message to the chat canister, so the content is never deleted-but-unflagged ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- The quarantine is re-sent with the verdict, so a verdict can no longer arrive at a bucket holding no record ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))
- Suspending and unsuspending a user is retried if the user canister call fails, and the sender is only told their account was unsuspended once it actually has been ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))

## [[2.0.2001](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2001-user_index)] - 2026-07-23

### Fixed

- Expose `reported_messages` query over msgpack so the website can call it again ([#9116](https://github.com/open-chat-labs/open-chat/pull/9116))

## [[2.0.1993](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1993-user_index)] - 2026-07-22

### Changed

- Classify reported messages with the OpenAI Moderation API and remove Modclub ([#9092](https://github.com/open-chat-labs/open-chat/pull/9092))
- Add `set_internal_moderation_channel` endpoint for platform operators ([#9092](https://github.com/open-chat-labs/open-chat/pull/9092))
- Add `c2c_csam_detected` endpoint - applies the CSAM auto-sanction and posts a moderation alert ([#9093](https://github.com/open-chat-labs/open-chat/pull/9093))
- Add `resolve_moderation_report` so platform moderators can uphold or dismiss escalated reports ([#9095](https://github.com/open-chat-labs/open-chat/pull/9095))
- Pass in `expected_claim_type` when verifying JWT claims ([#9102](https://github.com/open-chat-labs/open-chat/pull/9102))

### Removed

- Remove deprecated `OpenChatBotMessage` event type ([#9032](https://github.com/open-chat-labs/open-chat/pull/9032))

### Fixed

- Bump `date_updated` on suspension so clients receive the suspended flag ([#9092](https://github.com/open-chat-labs/open-chat/pull/9092))

## [[2.0.1986](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1986-user_index)] - 2026-05-29

### Added

- Add `og_previews` field to messages for handling OpenGraph previews ([#9002](https://github.com/open-chat-labs/open-chat/pull/9002))
- Add `set_openai_api_key` endpoint ([#9021](https://github.com/open-chat-labs/open-chat/pull/9021))

### Changed

- Skip serializing fields with default values when fetching user data ([#8847](https://github.com/open-chat-labs/open-chat/pull/8847))
- Store `hide_online_status` against each user ([#8848](https://github.com/open-chat-labs/open-chat/pull/8848))
- Switch to pushing `OpenChatBotMessageV2` events ([#9025](https://github.com/open-chat-labs/open-chat/pull/9025))
- Hack to reduce function complexity back under limit ([#9027](https://github.com/open-chat-labs/open-chat/pull/9027))

## [[2.0.1947](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1947-user_index)] - 2026-01-14

### Changed

- Simplify handling of bot installation lifecycle events ([#8776](https://github.com/open-chat-labs/open-chat/pull/8776))
- Store bot installation events and return these from `bot_installations` ([#8784](https://github.com/open-chat-labs/open-chat/pull/8784))
- Rename and fix `bot_installation_events` endpoint ([#8790](https://github.com/open-chat-labs/open-chat/pull/8790))

## [[2.0.1945](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1945-user_index)] - 2026-01-08

### Added

- Allow platform operators to block usernames via regex patterns ([#8719](https://github.com/open-chat-labs/open-chat/pull/8719))
- Add endpoint for bots to query their installation locations ([#8731](https://github.com/open-chat-labs/open-chat/pull/8731))
- Expose bot summaries and requested permissions ([#8771](https://github.com/open-chat-labs/open-chat/pull/8771))

## [[2.0.1933](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1933-user_index)] - 2025-12-05

### Changed

- Move `ic_root_key` to `Environment` trait ([#8701](https://github.com/open-chat-labs/open-chat/pull/8701))
- Take RNG seed and OC secret key in init args ([#8702](https://github.com/open-chat-labs/open-chat/pull/8702))
- Temporary code to sync existing OC secret key to Identity canister ([#8704](https://github.com/open-chat-labs/open-chat/pull/8704))
- Suspend the scam users who are impersonating the OC bot ([#8712](https://github.com/open-chat-labs/open-chat/pull/8712))

### Fixed

- Remove alias until canister has been upgraded ([#8711](https://github.com/open-chat-labs/open-chat/pull/8711))

## [[2.0.1921](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1921-user_index)] - 2025-11-26

### Changed

- On registration optionally add email auth provider ([#8682](https://github.com/open-chat-labs/open-chat/pull/8682))

### Removed

- Remove ancient code that deleted empty and dormant accounts ([#8685](https://github.com/open-chat-labs/open-chat/pull/8685))

## [[2.0.1909](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1909-user_index)] - 2025-09-24

### Changed

- sync streak data to local user indexes ([#8613](https://github.com/open-chat-labs/open-chat/pull/8613))
- fixed post upgrade error ([#8625](https://github.com/open-chat-labs/open-chat/pull/8625))

## [[2.0.1903](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1903-user_index)] - 2025-09-12

### Changed

- Keep bot event subscriptions in sync ([#8600](https://github.com/open-chat-labs/open-chat/pull/8600))

## [[2.0.1895](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1895-user_index)] - 2025-09-11

### Changed

- Allow bots to restrict installation locations ([#8560](https://github.com/open-chat-labs/open-chat/pull/8560))
- Keep bot event subscriptions in sync ([#8600](https://github.com/open-chat-labs/open-chat/pull/8600))

## [[2.0.1861](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1861-user_index)] - 2025-08-12

### Added

- Implement ability to pay for premium items using CHIT ([#8439](https://github.com/open-chat-labs/open-chat/pull/8439))
- Implement ability for platform operators to set cost of premium items ([#8458](https://github.com/open-chat-labs/open-chat/pull/8458))

### Changed

- Store `total_chit_earned` on each user record ([#8434](https://github.com/open-chat-labs/open-chat/pull/8434))
- Initialise `total_chit_earned` from the monthly CHIT amounts ([#8437](https://github.com/open-chat-labs/open-chat/pull/8437))
- Switch some endpoints over to using common response types ([#8450](https://github.com/open-chat-labs/open-chat/pull/8450))

### Fixed

- Fix `chit_balance` being 0 in UserIndex ([#8461](https://github.com/open-chat-labs/open-chat/pull/8461))

## [[2.0.1855](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1855-user_index)] - 2025-08-05

### Fixed

- Maintain event ordering when retrying failed c2c calls ([#8429](https://github.com/open-chat-labs/open-chat/pull/8429))
- Invert the map of blocked users ([#8431](https://github.com/open-chat-labs/open-chat/pull/8431))

## [[2.0.1851](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1851-user_index)] - 2025-08-04

### Changed

- Install LocalUserIndex in chunks as wasm exceeds single message limit ([#8418](https://github.com/open-chat-labs/open-chat/pull/8418))
- Set initial chit balance for all users in LUIs ([#8422](https://github.com/open-chat-labs/open-chat/pull/8422))

### Fixed

- Fix current user streak length inconsistency ([#8408](https://github.com/open-chat-labs/open-chat/pull/8408))
- Fix sending total CHIT earned to all LocalUserIndexes ([#8426](https://github.com/open-chat-labs/open-chat/pull/8426))

## [[2.0.1845](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1845-user_index)] - 2025-07-29

### Changed

- `token:Cryptocurrency` -> `token_symbol:String` ([#8368](https://github.com/open-chat-labs/open-chat/pull/8368))

## [[2.0.1838](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1838-user_index)] - 2025-07-21

### Changed

- Introduce and backdate MemberJoined/Left events ([#8280](https://github.com/open-chat-labs/open-chat/pull/8280))
- Log whenever a user is suspended/unsuspended ([#8337](https://github.com/open-chat-labs/open-chat/pull/8337))
- Increase max username length from 15 to 20 ([#8340](https://github.com/open-chat-labs/open-chat/pull/8340))
- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Add delay before retrying c2c call under certain error conditions ([#8355](https://github.com/open-chat-labs/open-chat/pull/8355))

## [[2.0.1805](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1805-user_index)] - 2025-06-26

### Changed

- Increase reserved cycles limit of each LocalUserIndex ([#8241](https://github.com/open-chat-labs/open-chat/pull/8241))

## [[2.0.1792](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1792-user_index)] - 2025-06-13

### Changed

- Push a (lifecycle) registered event to bots ([#8163](https://github.com/open-chat-labs/open-chat/pull/8163))

### Fixed

- Add missing decoding for community read permissions ([#8141](https://github.com/open-chat-labs/open-chat/pull/8141))

## [[2.0.1780](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1780-user_index)] - 2025-06-09

### Changed

- Remove all references to Notifications canisters ([#8087](https://github.com/open-chat-labs/open-chat/pull/8087))
- Remove `correlation_id` ([#8097](https://github.com/open-chat-labs/open-chat/pull/8097))

### Fixed

- Ensure canisters within `include` are always relayed on to local indexes ([#8083](https://github.com/open-chat-labs/open-chat/pull/8083))

## [[2.0.1776](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1776-user_index)] - 2025-06-02

### Changed

- Push canister upgrade to all local indexes if `versions` is set ([#8080](https://github.com/open-chat-labs/open-chat/pull/8080))

## [[2.0.1770](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1770-user_index)] - 2025-05-29

### Changed

- Remove all references to LocalGroupIndexes ([#8057](https://github.com/open-chat-labs/open-chat/pull/8057))
- Return CHIT details in current user summary ([#8069](https://github.com/open-chat-labs/open-chat/pull/8069))

## [[2.0.1755](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1755-user_index)] - 2025-05-21

### Changed

- Store blocked user mappings in UserIndex ([#7960](https://github.com/open-chat-labs/open-chat/pull/7960))
- One time job to sync blocked users from NotificationsIndex ([#7961](https://github.com/open-chat-labs/open-chat/pull/7961))
- Support autonomous bots without API keys ([#7985](https://github.com/open-chat-labs/open-chat/pull/7985))

### Fixed

- Fix ordering of blocked user map ([#8003](https://github.com/open-chat-labs/open-chat/pull/8003))

## [[2.0.1749](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1749-user_index)] - 2025-05-13

### Changed

- Support exclusion of installed bots from `explore_bots` ([#7904](https://github.com/open-chat-labs/open-chat/pull/7904))
- Store `notifications_index_canister_id` within LocalUserIndexes ([#7947](https://github.com/open-chat-labs/open-chat/pull/7947))
- Sync bot endpoints to LocalUserIndexes ([#7949](https://github.com/open-chat-labs/open-chat/pull/7949))
- Allow bot to specify data encoding format ([#8004](https://github.com/open-chat-labs/open-chat/pull/8004))

## [[2.0.1724](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1724-user_index)] - 2025-05-06

### Changed

- Store LocalGroupIndex canisterId in each LocalUserIndex ([#7868](https://github.com/open-chat-labs/open-chat/pull/7868))

## [[2.0.1709](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1709-user_index)] - 2025-04-23

### Added

- Notify Groups/Communities when user deleted ([#7781](https://github.com/open-chat-labs/open-chat/pull/7781))

### Changed

- Increase timeout of bounded-wait calls to 5 minutes ([#7730](https://github.com/open-chat-labs/open-chat/pull/7730))
- Include more details in failed c2c call errors ([#7749](https://github.com/open-chat-labs/open-chat/pull/7749))
- Delete user via Identity canister ([#7795](https://github.com/open-chat-labs/open-chat/pull/7795))

## [[2.0.1676](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1676-user_index)] - 2025-04-02

### Added

- Sync bot endpoints to notifications canisters ([#7668](https://github.com/open-chat-labs/open-chat/pull/7668))

### Changed

- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Support passing common state to timer job batches ([#7705](https://github.com/open-chat-labs/open-chat/pull/7705))
- Expose max streak in user metrics ([#7714](https://github.com/open-chat-labs/open-chat/pull/7714))

## [[2.0.1659](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1659-user_index)] - 2025-03-21

### Added

- Introduce standardised error codes ([#7599](https://github.com/open-chat-labs/open-chat/pull/7599))
- Support only upgrading users who have been active since a chosen date ([#7642](https://github.com/open-chat-labs/open-chat/pull/7642))

### Changed

- Remove the `Cryptocurrency` type from public APIs (part 2) ([#7592](https://github.com/open-chat-labs/open-chat/pull/7592))
- Support bot `direct message` scenario ([#7607](https://github.com/open-chat-labs/open-chat/pull/7607))
- Parallelise uploading wasm chunks ([#7643](https://github.com/open-chat-labs/open-chat/pull/7643))

## [[2.0.1649](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1649-user_index)] - 2025-03-12

### Changed

- Use unbounded-wait calls to upload wasm chunks ([#7585](https://github.com/open-chat-labs/open-chat/pull/7585))

## [[2.0.1643](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1643-user_index)] - 2025-03-12

### Added

- Add `versions` to upgrade filter to filter canisters to upgrade by version ([#7531](https://github.com/open-chat-labs/open-chat/pull/7531))

### Changed

- Remove the `Cryptocurrency` type from public APIs (part 1) ([#7510](https://github.com/open-chat-labs/open-chat/pull/7510))
- Always encode `BotPermission`s as `u32`s ([#7519](https://github.com/open-chat-labs/open-chat/pull/7519))
- Switch to using bounded-wait calls for idempotent c2c calls ([#7528](https://github.com/open-chat-labs/open-chat/pull/7528))
- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))
- Use `unbounded_wait` when installing canisters ([#7558](https://github.com/open-chat-labs/open-chat/pull/7558))
- Log error response if any canister wasm upgrades are rejected ([#7566](https://github.com/open-chat-labs/open-chat/pull/7566))

### Fixed

- Fix `register_bot` and `explore_bots` ([#7501](https://github.com/open-chat-labs/open-chat/pull/7501))

## [[2.0.1620](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1620-user_index)] - 2025-02-28

### Fixed

- Fix `inspect_message` for registering bots on mainnet ([#7500](https://github.com/open-chat-labs/open-chat/pull/7500))

## [[2.0.1611](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1611-user_index)] - 2025-02-28

### Added

- Support `sync_api_key` cmd + min required cmd role ([#7439](https://github.com/open-chat-labs/open-chat/pull/7439))
- Introduce `IdempotencyChecker` in preparation for using best-effort calls ([#7457](https://github.com/open-chat-labs/open-chat/pull/7457))
- Store max streak length for each user ([#7488](https://github.com/open-chat-labs/open-chat/pull/7488))
- Introduce new idempotent endpoints for C2C calls ([#7492](https://github.com/open-chat-labs/open-chat/pull/7492))
- Add `DateTime` bot command parameter ([#7496](https://github.com/open-chat-labs/open-chat/pull/7496))

## [[2.0.1599](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1599-user_index)] - 2025-02-06

### Changed

- Restructure to handle autonomous bots ([#7318](https://github.com/open-chat-labs/open-chat/pull/7318))
- Sync blocked users to NotificationsIndex ([#7333](https://github.com/open-chat-labs/open-chat/pull/7333))

### Fixed

- Fix `bot_updates` ([#7365](https://github.com/open-chat-labs/open-chat/pull/7365))

## [[2.0.1590](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1590-user_index)] - 2025-01-24

### Changed

- Reinstate code to only upgrade users who have claimed CHIT recently ([#7304](https://github.com/open-chat-labs/open-chat/pull/7304))

## [[2.0.1587](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1587-user_index)] - 2025-01-24

### Changed

- Use chunked upgrades to upgrade LocalUserIndex canisters ([#7300](https://github.com/open-chat-labs/open-chat/pull/7300))

## [[2.0.1582](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1582-user_index)] - 2025-01-24

### Changed

- Bump user limit to 300k ([#7270](https://github.com/open-chat-labs/open-chat/pull/7270))
- Only allow user to delete account if they re-authenticated within last 5 minutes ([#7274](https://github.com/open-chat-labs/open-chat/pull/7274))
- Sync bot installation with community/group ([#7291](https://github.com/open-chat-labs/open-chat/pull/7291))
- For next user upgrade only upgrade users who have claimed CHIT recently ([#7297](https://github.com/open-chat-labs/open-chat/pull/7297))

## [[2.0.1576](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1576-user_index)] - 2025-01-21

### Added

- Add `remove_bot` endpoint callable by proposal or bot owner ([#7254](https://github.com/open-chat-labs/open-chat/pull/7254))
- Delete user from StorageIndex when deleting OpenChat account ([#7261](https://github.com/open-chat-labs/open-chat/pull/7261))

### Changed

- Allow bots to upload 1GB of file data ([#7131](https://github.com/open-chat-labs/open-chat/pull/7131))
- Pass definition to `update_bot` and propagate to LUIs ([#7135](https://github.com/open-chat-labs/open-chat/pull/7135))
- Add optional `placeholder` field to `SlashCommandSchema` ([#7172](https://github.com/open-chat-labs/open-chat/pull/7172))
- Reinstate code now that we can install larger wasms ([#7207](https://github.com/open-chat-labs/open-chat/pull/7207))
- Sync platform operators to LocalUserIndexes ([#7210](https://github.com/open-chat-labs/open-chat/pull/7210))
- Use macro to create grouped timer job types ([#7224](https://github.com/open-chat-labs/open-chat/pull/7224))
- Reduce message Ids to 64 bits down from 128 bits ([#7232](https://github.com/open-chat-labs/open-chat/pull/7232))
- Reduce channel Ids to 32 bits down from 128 bits ([#7233](https://github.com/open-chat-labs/open-chat/pull/7233))
- Sync platform moderators/operators to LocalUserIndexes ([#7248](https://github.com/open-chat-labs/open-chat/pull/7248))
- Support updating bot principal but not name ([#7253](https://github.com/open-chat-labs/open-chat/pull/7253))

### Fixed

- Sync full user details to new LocalUserIndexes ([#7153](https://github.com/open-chat-labs/open-chat/pull/7153))

## [[2.0.1542](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1542-user_index)] - 2024-12-19

### Changed

- Add logging + skip steps that have already been completed ([#7093](https://github.com/open-chat-labs/open-chat/pull/7093))
- Change bot cmd number param values from u16 to f64 ([#7095](https://github.com/open-chat-labs/open-chat/pull/7095))

### Fixed

- Set `wasm_hash` field which was previously empty ([#7097](https://github.com/open-chat-labs/open-chat/pull/7097))

## [[2.0.1537](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1537-user_index)] - 2024-12-19

### Changed

- Handle retry attempts when adding a new LocalUserIndex ([#7091](https://github.com/open-chat-labs/open-chat/pull/7091))

## [[2.0.1533](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1533-user_index)] - 2024-12-19

### Changed

- Allow Registry to add additional LocalUserIndexes ([#7072](https://github.com/open-chat-labs/open-chat/pull/7072))
- Add `update_bot` endpoint only callable by bot owner ([#7073](https://github.com/open-chat-labs/open-chat/pull/7073))
- Handle installing large wasms onto new subnets ([#7078](https://github.com/open-chat-labs/open-chat/pull/7078))
- Have NeuronController refresh 8 year neuron rather than UserIndex ([#7080](https://github.com/open-chat-labs/open-chat/pull/7080))

### Removed

- Remove bot thread permissions ([#7071](https://github.com/open-chat-labs/open-chat/pull/7071))
- Temporarily remove `delete_user` until we can support larger wasms ([#7082](https://github.com/open-chat-labs/open-chat/pull/7082))
- Temporarily remove more code which is not yet being used ([#7083](https://github.com/open-chat-labs/open-chat/pull/7083))

## [[2.0.1508](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1508-user_index)] - 2024-12-13

### Added

- Implement `register_bot` including bot schema ([#6928](https://github.com/open-chat-labs/open-chat/pull/6928))
- Implement `explore_bots` ([#6932](https://github.com/open-chat-labs/open-chat/pull/6932))
- Implement `bot_updates` ([#6934](https://github.com/open-chat-labs/open-chat/pull/6934))
- Serve bot avatars from UserIndex ([#6975](https://github.com/open-chat-labs/open-chat/pull/6975))
- Implement streak insurance ([#7036](https://github.com/open-chat-labs/open-chat/pull/7036))

### Changed

- Set the derivation origin when checking verifiable credentials ([#6703](https://github.com/open-chat-labs/open-chat/pull/6703))
- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))
- Log userId byte lengths ([#7008](https://github.com/open-chat-labs/open-chat/pull/7008))
- Include the ledger canister Id in transfer failed error logs ([#7011](https://github.com/open-chat-labs/open-chat/pull/7011))
- Make `MessageId` comparisons use their 64bit representation ([#7030](https://github.com/open-chat-labs/open-chat/pull/7030))
- Notify CHIT updates via LocalUserIndex ([#7033](https://github.com/open-chat-labs/open-chat/pull/7033))
- Use `GroupedTimerJobQueue` to push user config to StorageIndex ([#7034](https://github.com/open-chat-labs/open-chat/pull/7034))

### Removed

- Remove some unused code ([#7050](https://github.com/open-chat-labs/open-chat/pull/7050))

### Fixed

- Fix to allow `register_bot` to be called in test mode ([#7015](https://github.com/open-chat-labs/open-chat/pull/7015))
- Fix `register_bot` ([#7031](https://github.com/open-chat-labs/open-chat/pull/7031))

## [[2.0.1469](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1469-user_index)] - 2024-11-25

### Changed

- Remove diamond only access to set display name ([#6879](https://github.com/open-chat-labs/open-chat/pull/6879))
- Make `ChannelId` comparisons use their 32bit representation ([#6885](https://github.com/open-chat-labs/open-chat/pull/6885))

## [[2.0.1464](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1464-user_index)] - 2024-11-21

### Changed

- Pass in `BotApiCanister` when installing a new LocalUserIndex ([#6828](https://github.com/open-chat-labs/open-chat/pull/6828))
- Simplify `inspect_message` ([#6847](https://github.com/open-chat-labs/open-chat/pull/6847))
- Allow bots to set a display name when registering ([#6850](https://github.com/open-chat-labs/open-chat/pull/6850))

## [[2.0.1450](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1450-user_index)] - 2024-11-14

### Fixed

- Fix the ext achievement proposal validation fn ([#6816](https://github.com/open-chat-labs/open-chat/pull/6816))

## [[2.0.1446](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1446-user_index)] - 2024-11-12

### Changed

- Take payment before registering ext achievement ([#6720](https://github.com/open-chat-labs/open-chat/pull/6720))

## [[2.0.1413](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1413-user_index)] - 2024-10-24

### Added

- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))
- Add more achievements ([#6631](https://github.com/open-chat-labs/open-chat/pull/6631))

### Changed

- Don't remove external achievements on expiry ([#6588](https://github.com/open-chat-labs/open-chat/pull/6588))
- Allow external achievements to be updated ([#6672](https://github.com/open-chat-labs/open-chat/pull/6672))

### Fixed

- Fix `last_updated` field of `external_achievements` ([#6667](https://github.com/open-chat-labs/open-chat/pull/6667))

## [[2.0.1384](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1384-user_index)] - 2024-10-11

### Added

- Add support for expiring access gates ([#6401](https://github.com/open-chat-labs/open-chat/pull/6401))

## [[2.0.1371](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1371-user_index)] - 2024-10-07

### Changed

- Clear wasm chunks once new wasm version has been set ([#6524](https://github.com/open-chat-labs/open-chat/pull/6524))

### Removed

- Remove unused fields from metrics ([#6525](https://github.com/open-chat-labs/open-chat/pull/6525))

## [[2.0.1368](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1368-user_index)] - 2024-10-02

### Added

- Expose counts of how many users have each streak badge ([#6492](https://github.com/open-chat-labs/open-chat/pull/6492))
- Register `Konecta` external achievement ([#6493](https://github.com/open-chat-labs/open-chat/pull/6493))

### Changed

- Add `CanisterWasmBytes` to reduce duplication ([#6480](https://github.com/open-chat-labs/open-chat/pull/6480))
- Log error if chunked User upgrade fails ([#6483](https://github.com/open-chat-labs/open-chat/pull/6483))

## [[2.0.1361](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1361-user_index)] - 2024-09-30

### Added

- Support upgrading to large wasms by uploading in chunks ([#6453](https://github.com/open-chat-labs/open-chat/pull/6453))
- Reinstate some candid endpoints ([#6468](https://github.com/open-chat-labs/open-chat/pull/6468))

### Changed

- No auth check for `award_external_achievement` in test mode ([#6397](https://github.com/open-chat-labs/open-chat/pull/6397))
- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Add serde default attribute in preparation for skipping serialization if default ([#6475](https://github.com/open-chat-labs/open-chat/pull/6475))

### Removed

- Remove deprecated candid endpoints ([#6396](https://github.com/open-chat-labs/open-chat/pull/6396))
- Remove `create_challenge` ([#6409](https://github.com/open-chat-labs/open-chat/pull/6409))
- Remove the unused `use_for_new_canisters` field from upgrade args ([#6452](https://github.com/open-chat-labs/open-chat/pull/6452))

### Fixed

- Fix `award_external_achievement` ([#6408](https://github.com/open-chat-labs/open-chat/pull/6408))

## [[2.0.1346](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1346-user_index)] - 2024-09-12

### Changed

- Extend `chit_leaderboard` to return all_time|this_month|last_month ([#6364](https://github.com/open-chat-labs/open-chat/pull/6364))
- Add `register_external_achievement` to `inspect_message` ([#6374](https://github.com/open-chat-labs/open-chat/pull/6374))

## [[2.0.1345](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1345-user_index)] - 2024-09-11

### Changed

- Extended support for external achievements ([#6367](https://github.com/open-chat-labs/open-chat/pull/6367))
- Send a survey to some recently joined active users ([#6368](https://github.com/open-chat-labs/open-chat/pull/6368))

## [[2.0.1341](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1341-user_index)] - 2024-09-10

### Added

- Add support for external achievements ([#6350](https://github.com/open-chat-labs/open-chat/pull/6350))

### Changed

- Add `community_canister_timestamp` to `UserJoinedCommunityOrChannel` events ([#6361](https://github.com/open-chat-labs/open-chat/pull/6361))

### Fixed

- Replay referral reward events in case any were missed ([#6362](https://github.com/open-chat-labs/open-chat/pull/6362))

## [[2.0.1336](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1336-user_index)] - 2024-09-07

### Added

- Send survey to selected users ([#6334](https://github.com/open-chat-labs/open-chat/pull/6334))

## [[2.0.1331](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1331-user_index)] - 2024-09-06

### Added

- Expose MessagePack versions of UserIndex APIs ([#6318](https://github.com/open-chat-labs/open-chat/pull/6318))

## [[2.0.1329](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1329-user_index)] - 2024-09-03

### Changed

- Add airdrop eligibility metrics ([#6312](https://github.com/open-chat-labs/open-chat/pull/6312))
- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))

## [[2.0.1313](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1313-user_index)] - 2024-09-02

### Changed

- Mark ProposalsBot as OC controlled bot ([#6287](https://github.com/open-chat-labs/open-chat/pull/6287))
- Add metrics about recently joined users ([#6305](https://github.com/open-chat-labs/open-chat/pull/6305))

## [[2.0.1302](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1302-user_index)] - 2024-08-22

### Changed

- Sync referrers and referrals with users ([#6250](https://github.com/open-chat-labs/open-chat/pull/6250))
- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

## [[2.0.1293](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1293-user_index)] - 2024-08-16

### Changed

- Replace `chit_balances` with `users_chit` which includes streak ([#6238](https://github.com/open-chat-labs/open-chat/pull/6238))
- Remove references to deleted users ([#6241](https://github.com/open-chat-labs/open-chat/pull/6241))

### Removed

- Remove user referral leaderboard ([#6245](https://github.com/open-chat-labs/open-chat/pull/6245))

## [[2.0.1291](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1291-user_index)] - 2024-08-14

### Added

- Add `bot_config` to bot users ([#6220](https://github.com/open-chat-labs/open-chat/pull/6220))
- Expose JSON versions of UserIndex APIs + generate Typescript bindings ([#6225](https://github.com/open-chat-labs/open-chat/pull/6225))

### Removed

- Remove deprecated `is_bot` field from user records ([#6219](https://github.com/open-chat-labs/open-chat/pull/6219))

### Fixed

- Fix `is_deleted` check to only return true if userId hasn't been reused ([#6235](https://github.com/open-chat-labs/open-chat/pull/6235))

## [[2.0.1284](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1284-user_index)] - 2024-08-06

### Added

- Transfer airdrop funds to the AirdropBot ([#6199](https://github.com/open-chat-labs/open-chat/pull/6199))

## [[2.0.1280](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1280-user_index)] - 2024-08-02

### Added

- Remove deleted users from OnlineUsers canister ([#6179](https://github.com/open-chat-labs/open-chat/pull/6179))

### Changed

- Add logging to find deleted account with OGY tokens ([#6177](https://github.com/open-chat-labs/open-chat/pull/6177))
- Return deleted users in `users` response ([#6182](https://github.com/open-chat-labs/open-chat/pull/6182))
- Use total CHIT earned for the leaderboard ([#6185](https://github.com/open-chat-labs/open-chat/pull/6185))

## [[2.0.1279](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1279-user_index)] - 2024-08-01

### Fixed

- Push recent uniqueness proofs to LocalUserIndexes ([#6175](https://github.com/open-chat-labs/open-chat/pull/6175))

## [[2.0.1269](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1269-user_index)] - 2024-07-30

### Fixed

- Ensure `date_updated` is non-zero for all users ([#6146](https://github.com/open-chat-labs/open-chat/pull/6146))

## [[2.0.1266](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1266-user_index)] - 2024-07-29

### Fixed

- Bump `date_updated` after submitting proof of uniqueness ([#6135](https://github.com/open-chat-labs/open-chat/pull/6135))

## [[2.0.1265](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1265-user_index)] - 2024-07-29

### Changed

- Register the AirdropBot user ([#6129](https://github.com/open-chat-labs/open-chat/pull/6129))

### Fixed

- Fix empty `ic_root_key` ([#6134](https://github.com/open-chat-labs/open-chat/pull/6134))

## [[2.0.1258](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1258-user_index)] - 2024-07-26

### Added

- Special case registration of airdrop bot ([#6088](https://github.com/open-chat-labs/open-chat/pull/6088))

### Changed

- Set `is_oc_controlled_bot` to true when registering the ProposalsBot ([#6115](https://github.com/open-chat-labs/open-chat/pull/6115))
- Use `UserType` rather than `is_bot` and `is_oc_controlled_bot` ([#6116](https://github.com/open-chat-labs/open-chat/pull/6116))

## [[2.0.1255](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1255-user_index)] - 2024-07-25

### Added

- Return proof as JWT after paying for Diamond membership ([#6078](https://github.com/open-chat-labs/open-chat/pull/6078))

### Changed

- Use `should_retry_failed_c2c_call` to avoid getting stuck in loop ([#6061](https://github.com/open-chat-labs/open-chat/pull/6061))
- Clear old data from the failed upgrades log ([#6062](https://github.com/open-chat-labs/open-chat/pull/6062))
- Fix fee then retry transfer if fee too high ([#6063](https://github.com/open-chat-labs/open-chat/pull/6063))
- Handle transfer fee changing in either direction ([#6064](https://github.com/open-chat-labs/open-chat/pull/6064))
- Accept proofs of uniqueness from LocalUserIndexes ([#6068](https://github.com/open-chat-labs/open-chat/pull/6068))
- Ensure UserIndex is only controller before installing LocalUserIndex ([#6070](https://github.com/open-chat-labs/open-chat/pull/6070))
- Store CHIT balances per month ([#6087](https://github.com/open-chat-labs/open-chat/pull/6087))
- Add `user_ii_principal` to `submit_proof_of_unique_personhood` args ([#6092](https://github.com/open-chat-labs/open-chat/pull/6092))
- Bump `ic-verifiable-credentials` to latest version ([#6096](https://github.com/open-chat-labs/open-chat/pull/6096))
- Simplify `chit_balances` responses ([#6107](https://github.com/open-chat-labs/open-chat/pull/6107))

### Removed

- Remove deprecated `recurring` field ([#6077](https://github.com/open-chat-labs/open-chat/pull/6077))

## [[2.0.1242](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1242-user_index)] - 2024-07-17

### Added

- Sync userIds to Identity canister ([#6027](https://github.com/open-chat-labs/open-chat/pull/6027))
- Add `is_unique_person` field to user responses ([#6040](https://github.com/open-chat-labs/open-chat/pull/6040))
- Auto delete users who get flagged as being empty and dormant ([#6046](https://github.com/open-chat-labs/open-chat/pull/6046))

### Changed

- Reuse existing uninstalled user canisters ([#6047](https://github.com/open-chat-labs/open-chat/pull/6047))

## [[2.0.1235](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1235-user_index)] - 2024-07-11

### Added

- Uninstall canisters of empty users ([#6018](https://github.com/open-chat-labs/open-chat/pull/6018))
- Add `submit_proof_of_unique_personhood` ([#6023](https://github.com/open-chat-labs/open-chat/pull/6023))

### Changed

- Track event each time a proof of uniqueness is submitted ([#6024](https://github.com/open-chat-labs/open-chat/pull/6024))
- Track event each time a user is deleted ([#6025](https://github.com/open-chat-labs/open-chat/pull/6025))

## [[2.0.1231](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1231-user_index)] - 2024-07-08

### Fixed

- Fix `chitbands` endpoint ([#6007](https://github.com/open-chat-labs/open-chat/pull/6007))

## [[2.0.1227](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1227-user_index)] - 2024-07-08

### Added

- Store `unique_person_proof` alongside each relevant account ([#5993](https://github.com/open-chat-labs/open-chat/pull/5993))
- CHIT histogram endpoint to determine airdrop bands ([#5994](https://github.com/open-chat-labs/open-chat/pull/5994))

## [[2.0.1225](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1225-user_index)] - 2024-07-04

### Changed

- Fix CHIT leaderboard in post_upgrade ([#5991](https://github.com/open-chat-labs/open-chat/pull/5991))

## [[2.0.1223](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1223-user_index)] - 2024-07-04

### Changed

- Wire up user_index to use synced chit and streak ([#5979](https://github.com/open-chat-labs/open-chat/pull/5979))

## [[2.0.1221](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1221-user_index)] - 2024-07-03

### Added

- Added `c2c_notify_chit` to sync chit balance and streak from user canister ([#5972](https://github.com/open-chat-labs/open-chat/pull/5972))

### Changed

- In `ChitEarnedReason::Achievement` replaced `String` with `Achievement` ([#5962](https://github.com/open-chat-labs/open-chat/pull/5962))

## [[2.0.1200](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1200-user_index)] - 2024-06-07

### Changed

- Get volatile data for users created since timestamp ([#5921](https://github.com/open-chat-labs/open-chat/pull/5921))

## [[2.0.1199](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1199-user_index)] - 2024-06-07

### Changed

- Increase user limit from 150,000 to 200,000 ([#5916](https://github.com/open-chat-labs/open-chat/pull/5916))

## [[2.0.1196](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1196-user_index)] - 2024-06-06

### Changed

- Clear the `empty_users` list ([#5912](https://github.com/open-chat-labs/open-chat/pull/5912))
- Changed `users` args to match `users_v2` args ([#5913](https://github.com/open-chat-labs/open-chat/pull/5913))

## [[2.0.1192](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1192-user_index)] - 2024-06-04

### Added

- New `users` endpoint to handle volatile user data ([#5900](https://github.com/open-chat-labs/open-chat/pull/5900))

### Changed

- Add 14 day CHIT streak ([#5902](https://github.com/open-chat-labs/open-chat/pull/5902))
- Push `user_claimed_daily_chit` event ([#5906](https://github.com/open-chat-labs/open-chat/pull/5906))

## [[2.0.1186](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1186-user_index)] - 2024-06-04

### Changed

- Job to update users whose streak ended yesterday ([#5896](https://github.com/open-chat-labs/open-chat/pull/5896))

## [[2.0.1182](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1182-user_index)] - 2024-05-23

### Added

- Allow users to delete their accounts ([#5775](https://github.com/open-chat-labs/open-chat/pull/5775))
- CHIT balance and streak per user ([#5817](https://github.com/open-chat-labs/open-chat/pull/5817))
- CHIT leaderboard ([#5820](https://github.com/open-chat-labs/open-chat/pull/5820))
- Reward meme contest winners with CHIT ([#5842](https://github.com/open-chat-labs/open-chat/pull/5842))

### Changed

- CHIT leaderboard fixed + returns username ([#5837](https://github.com/open-chat-labs/open-chat/pull/5837))

### Removed

- Remove code to migrate identities to Identity canister ([#5808](https://github.com/open-chat-labs/open-chat/pull/5808))

## [[2.0.1164](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1164-user_index)] - 2024-05-03

### Changed

- Handle case where users have duplicate principals ([#5765](https://github.com/open-chat-labs/open-chat/pull/5765))
- Log user Ids whenever there is a principal clash ([#5766](https://github.com/open-chat-labs/open-chat/pull/5766))

## [[2.0.1163](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1163-user_index)] - 2024-05-02

### Fixed

- Retry principal migrations which failed ([#5758](https://github.com/open-chat-labs/open-chat/pull/5758))

## [[2.0.1160](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1160-user_index)] - 2024-05-01

### Changed

- Make backup of UserId -> Principal map ([#5727](https://github.com/open-chat-labs/open-chat/pull/5727))
- Don't retry c2c calls after getting a `DestinationInvalid` error ([#5732](https://github.com/open-chat-labs/open-chat/pull/5732))
- Don't retry c2c calls after getting a `CanisterMethodNotFound` error ([#5747](https://github.com/open-chat-labs/open-chat/pull/5747))
- Top up user canister with cycles if required during principal update ([#5753](https://github.com/open-chat-labs/open-chat/pull/5753))

## [[2.0.1156](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1156-user_index)] - 2024-04-26

### Changed

- Mark principals as migrated after being updated ([#5726](https://github.com/open-chat-labs/open-chat/pull/5726))

## [[2.0.1146](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1146-user_index)] - 2024-04-23

### Added

- Mark which user accounts are more than 6 month old and have no chats ([#5696](https://github.com/open-chat-labs/open-chat/pull/5696))

### Changed

- Add `principal_updates` to `current_user` response ([#5657](https://github.com/open-chat-labs/open-chat/pull/5657))
- Add `block_level_markdown` flag to messages ([#5680](https://github.com/open-chat-labs/open-chat/pull/5680))
- Cater for old bug which caused a few users to have duplicate principals ([#5694](https://github.com/open-chat-labs/open-chat/pull/5694))
- Update `event_store` packages to v0.1.0 ([#5715](https://github.com/open-chat-labs/open-chat/pull/5715))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))

## [[2.0.1134](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1134-user_index)] - 2024-04-09

### Changed

- Log error if any users have duplicate usernames or principals ([#5645](https://github.com/open-chat-labs/open-chat/pull/5645))
- Re-sync principals to Identity canister but excluding bot users ([#5650](https://github.com/open-chat-labs/open-chat/pull/5650))

### Fixed

- Fix job to sync principals to Identity canister ([#5649](https://github.com/open-chat-labs/open-chat/pull/5649))

## [[2.0.1129](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1129-user_index)] - 2024-04-05

### Added

- Sync legacy principals to the Identity canister ([#5619](https://github.com/open-chat-labs/open-chat/pull/5619))

### Changed

- Update `event_store` packages to latest version ([#5593](https://github.com/open-chat-labs/open-chat/pull/5593))
- Add `date_created` to `current_user` response ([#5635](https://github.com/open-chat-labs/open-chat/pull/5635))

## [[2.0.1111](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1111-user_index)] - 2024-03-20

### Changed

- Avoid case where principal migration could happen twice ([#5528](https://github.com/open-chat-labs/open-chat/pull/5528))
- Update `event_store` packages to latest version ([#5535](https://github.com/open-chat-labs/open-chat/pull/5535))
- Pause principal migration job if pending queue becomes too large ([#5557](https://github.com/open-chat-labs/open-chat/pull/5557))
- Update `event_store` packages to latest version ([#5568](https://github.com/open-chat-labs/open-chat/pull/5568))

### Fixed

- Fix 'out of cycles' check to use new response code ([#5503](https://github.com/open-chat-labs/open-chat/pull/5503))
- Fix upgrading from previous events format ([#5579](https://github.com/open-chat-labs/open-chat/pull/5579))

## [[2.0.1091](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1091-user_index)] - 2024-03-07

### Changed

- Support populating usernames in OpenChat Bot messages ([#5476](https://github.com/open-chat-labs/open-chat/pull/5476))

## [[2.0.1083](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1083-user_index)] - 2024-02-29

### Changed

- Update `EventSinkClient` to latest version ([#5431](https://github.com/open-chat-labs/open-chat/pull/5431))
- Add `event_relay_canister_id` to LocalUserIndex init args ([#5436](https://github.com/open-chat-labs/open-chat/pull/5436))
- Seed rng with entropy before calling `raw_rand` to get randomness ([#5454](https://github.com/open-chat-labs/open-chat/pull/5454))
- Put back code to sync secret key with LocalUserIndexes ([#5455](https://github.com/open-chat-labs/open-chat/pull/5455))

## [[2.0.1071](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1071-user_index)] - 2024-02-22

### Added

- Add `public_key` query endpoint ([#5414](https://github.com/open-chat-labs/open-chat/pull/5414))

### Changed

- Propagate video call operators ids for guarding ([#5374](https://github.com/open-chat-labs/open-chat/pull/5374))
- Generate and store an OpenChat public/private key pair ([#5383](https://github.com/open-chat-labs/open-chat/pull/5383))
- Sync secret key with local_user_indexes ([#5398](https://github.com/open-chat-labs/open-chat/pull/5398))
- Add `is_from_identity_canister` to `UserRegistered` events ([#5402](https://github.com/open-chat-labs/open-chat/pull/5402))

## [[2.0.1061](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1061-user_index)] - 2024-02-14

### Added

- Push backdated `diamond_membership_payment` events ([#5372](https://github.com/open-chat-labs/open-chat/pull/5372))

### Changed

- Revert job start / stop messages back to `trace` level ([#5370](https://github.com/open-chat-labs/open-chat/pull/5370))

### Fixed

- Use `set_timer` rather than `set_timer_interval` ([#5369](https://github.com/open-chat-labs/open-chat/pull/5369))

## [[2.0.1059](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1059-user_index)] - 2024-02-13

### Fixed

- Push all `user_registered` events again now that they are being anonymised ([#5366](https://github.com/open-chat-labs/open-chat/pull/5366))

## [[2.0.1056](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1056-user_index)] - 2024-02-13

### Added

- Push backdated `user_registered` events for existing users ([#5345](https://github.com/open-chat-labs/open-chat/pull/5345))

### Changed

- Log `info` level message rather than `trace` when jobs start / stop ([#5348](https://github.com/open-chat-labs/open-chat/pull/5348))
- Add more details of background jobs to metrics ([#5349](https://github.com/open-chat-labs/open-chat/pull/5349))

### Fixed

- Don't invoke `ic0::call_new()` while in init mode ([#5358](https://github.com/open-chat-labs/open-chat/pull/5358))

## [[2.0.1054](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1054-user_index)] - 2024-02-09

### Added

- Track `user_registered` and `diamond_membership_payment` events ([#5342](https://github.com/open-chat-labs/open-chat/pull/5342))
- Expose `EventSinkClientInfo` in metrics ([#5344](https://github.com/open-chat-labs/open-chat/pull/5344))

## [[2.0.1047](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1047-user_index)] - 2024-02-05

### Added

- Add `c2c_send_openchat_bot_messages` endpoint ([#5319](https://github.com/open-chat-labs/open-chat/pull/5319))

### Changed

- Push `DiamondMembershipPaymentReceived` events to all LocalUserIndexes ([#5322](https://github.com/open-chat-labs/open-chat/pull/5322))

## [[2.0.1040](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1040-user_index)] - 2024-02-02

### Added

- Transfer balance from old Diamond membership payments to treasury ([#5307](https://github.com/open-chat-labs/open-chat/pull/5307))

### Changed

- Remove excess 0's from token amount in referral reward messages ([#5308](https://github.com/open-chat-labs/open-chat/pull/5308))

## [[2.0.1039](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1039-user_index)] - 2024-02-01

### Changed

- Reduce size of user data when serialized ([#5289](https://github.com/open-chat-labs/open-chat/pull/5289))
- Log the users whose Diamond membership payments failed ([#5305](https://github.com/open-chat-labs/open-chat/pull/5305))

### Fixed

- Unblock payments for users whose previous Diamond payments failed ([#5295](https://github.com/open-chat-labs/open-chat/pull/5295))

## [[2.0.1024](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1024-user_index)] - 2024-01-25

### Added

- Implement ability to update user principals ([#5220](https://github.com/open-chat-labs/open-chat/pull/5220))
- Sync user principals to the Identity canister ([#5264](https://github.com/open-chat-labs/open-chat/pull/5264))

### Changed

- Rename `service_principals` to `governance_principals` in init args ([#5251](https://github.com/open-chat-labs/open-chat/pull/5251))
- Avoid usages of `make_c2c_call` and use macro instead ([#5252](https://github.com/open-chat-labs/open-chat/pull/5252))

### Fixed

- Fix message reporting ([#5258](https://github.com/open-chat-labs/open-chat/pull/5258))

## [[2.0.1018](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1018-user_index)] - 2024-01-24

### Changed

- Simplify timer jobs + make them more efficient ([#5233](https://github.com/open-chat-labs/open-chat/pull/5233))
- Avoid setting up canister timer unless job already in progress ([#5243](https://github.com/open-chat-labs/open-chat/pull/5243))

### Removed

- Remove `DiamondMembershipExpiryDate` event which is no longer needed ([#5245](https://github.com/open-chat-labs/open-chat/pull/5245))

### Fixed

- Notify community canisters when a user is unsuspended ([#5227](https://github.com/open-chat-labs/open-chat/pull/5227))
- Unsuspend user who was only partially unsuspended due to bug ([#5247](https://github.com/open-chat-labs/open-chat/pull/5247))
- Unsuspend more users who were also affected ([#5248](https://github.com/open-chat-labs/open-chat/pull/5248))

## [[2.0.1007](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1007-user_index)] - 2024-01-16

### Added

- Add endpoint for viewing moderation reports ([#5188](https://github.com/open-chat-labs/open-chat/pull/5188))

### Changed

- Add `is_platform_operator` to `current_user` response ([#5161](https://github.com/open-chat-labs/open-chat/pull/5161))

## [[2.0.1000](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1000-user_index)] - 2024-01-05

### Added

- Add endpoint for platform_ops to set diamond fees ([#5108](https://github.com/open-chat-labs/open-chat/pull/5108))

### Changed

- Better formatting of proposal payloads ([#5115](https://github.com/open-chat-labs/open-chat/pull/5115))

## [[2.0.977](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.977-user_index)] - 2023-12-19

### Changed

- Add `escrow_canister_id` to LocalUserIndex canister init args ([#4897](https://github.com/open-chat-labs/open-chat/pull/4897))
- Some adjustments to modclub submissions ([#5000](https://github.com/open-chat-labs/open-chat/pull/5000))
- Store Diamond membership expiry dates in LocalUserIndex canisters ([#5025](https://github.com/open-chat-labs/open-chat/pull/5025))
- Make Diamond membership gate check synchronous ([#5027](https://github.com/open-chat-labs/open-chat/pull/5027))
- Reduce Diamond membership fees due to ICP price increase ([#5032](https://github.com/open-chat-labs/open-chat/pull/5032))

### Fixed

- Fix incorrect `local_user_index_canister_id` values ([#5009](https://github.com/open-chat-labs/open-chat/pull/5009))

## [[2.0.969](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.969-user_index)] - 2023-12-12

### Changed

- Pay rewards based on one year if referred user becomes lifetime member ([#4979](https://github.com/open-chat-labs/open-chat/pull/4979))

### Removed

- Remove code needed to initialise `local_user_index_canister_id` values ([#4981](https://github.com/open-chat-labs/open-chat/pull/4981))

## [[2.0.964](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.964-user_index)] - 2023-12-06

### Added

- Expose number of lifetime Diamond members in metrics ([#4929](https://github.com/open-chat-labs/open-chat/pull/4929))
- Optionally return suspended users from `users_v2` ([#4945](https://github.com/open-chat-labs/open-chat/pull/4945))

## [[2.0.955](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.955-user_index)] - 2023-12-05

### Added

- Expose count of new users per day ([#4873](https://github.com/open-chat-labs/open-chat/pull/4873))
- Introduce `Lifetime Diamond Membership` ([#4876](https://github.com/open-chat-labs/open-chat/pull/4876))
- Support updating Diamond membership subscription ([#4884](https://github.com/open-chat-labs/open-chat/pull/4884))
- Add `diamond_membership_status` to `current_user` response ([#4896](https://github.com/open-chat-labs/open-chat/pull/4896))
- Expose list of registered bot users ([#4919](https://github.com/open-chat-labs/open-chat/pull/4919))

### Changed

- Top up NNS neuron when users pay ICP for lifetime Diamond membership ([#4880](https://github.com/open-chat-labs/open-chat/pull/4880))
- Add `diamond_membership_status` to user summaries ([#4887](https://github.com/open-chat-labs/open-chat/pull/4887))
- Allow extending Diamond membership even if > 3 month remaining ([#4909](https://github.com/open-chat-labs/open-chat/pull/4909))
- Require Diamond membership to set a display name ([#4910](https://github.com/open-chat-labs/open-chat/pull/4910))

## [[2.0.952](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.952-user_index)] - 2023-11-28

### Changed

- Regenerate random number generator seed across upgrades ([#4814](https://github.com/open-chat-labs/open-chat/pull/4814))
- Enable rule violation suspensions ([#4846](https://github.com/open-chat-labs/open-chat/pull/4846))
- In modclub reports only show public message links ([#4847](https://github.com/open-chat-labs/open-chat/pull/4847))
- Add `local_user_index_canister_id` to group/community summaries ([#4857](https://github.com/open-chat-labs/open-chat/pull/4857))

### Removed

- Remove code to initialize the ModClub integration ([#4826](https://github.com/open-chat-labs/open-chat/pull/4826))

## [[2.0.934](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.934-user_index)] - 2023-11-15

### Added

- Implement modclub integration for reporting ([#4726](https://github.com/open-chat-labs/open-chat/pull/4726))
- Support paying in CHAT for Diamond membership ([#4748](https://github.com/open-chat-labs/open-chat/pull/4748))
- Return Diamond membership fees from UserIndex ([#4751](https://github.com/open-chat-labs/open-chat/pull/4751))

### Changed

- Use dynamic buffer size when reading from stable memory ([#4683](https://github.com/open-chat-labs/open-chat/pull/4683))
- Avoid reseeding random number generator after each upgrade ([#4755](https://github.com/open-chat-labs/open-chat/pull/4755))
- Update dependencies ([#4770](https://github.com/open-chat-labs/open-chat/pull/4770))

### Fixed

- Fix text formatting in OpenChat Bot message ([#4706](https://github.com/open-chat-labs/open-chat/pull/4706))

## [[2.0.905](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.905-user_index)] - 2023-10-27

### Added

- Add `permissions_v2` to group/channel summary ([#4620](https://github.com/open-chat-labs/open-chat/pull/4620))

## [[2.0.893](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.893-user_index)] - 2023-10-19

### Changed

- Adjust `MemoryManager` bucket size ([#4601](https://github.com/open-chat-labs/open-chat/pull/4601))

## [[2.0.877](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.877-user_index)] - 2023-10-09

### Changed

- Add `username` to `c2c_lookup_user` response ([#4511](https://github.com/open-chat-labs/open-chat/pull/4511))
- Simplify jobs to sync data to LocalUserIndexes + StorageIndex ([#4517](https://github.com/open-chat-labs/open-chat/pull/4517))

## [[2.0.873](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.873-user_index)] - 2023-10-06

### Changed

- Store `proposals_bot_canister_id` in user canisters ([#4485](https://github.com/open-chat-labs/open-chat/pull/4485))

## [[2.0.861](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.861-user_index)] - 2023-09-26

### Changed

- Allow bots to register with display names ([#4377](https://github.com/open-chat-labs/open-chat/pull/4377))
- Allow querying users without being a known user principal ([#4426](https://github.com/open-chat-labs/open-chat/pull/4426))

## [[2.0.840](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.840-user_index)] - 2023-09-06

### Changed

- Allow user to change the case of their username ([#4302](https://github.com/open-chat-labs/open-chat/pull/4302))

## [[2.0.833](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.833-user_index)] - 2023-09-02

### Changed

- Validate `display_name` + match on `display_name` for user search ([#4282](https://github.com/open-chat-labs/open-chat/pull/4282))

## [[2.0.829](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.829-user_index)] - 2023-09-01

### Added

- Add optional user `display name` ([#4247](https://github.com/open-chat-labs/open-chat/pull/4247))
- Validate `display_name` + search ([#4282](https://github.com/open-chat-labs/open-chat/pull/4282))

### Changed

- Consolidate and simplify user/group/community name validation ([#4265](https://github.com/open-chat-labs/open-chat/pull/4265))

## [[2.0.820](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.820-user_index)] - 2023-08-24

### Changed

- Include `use_for_new_canisters` when displaying upgrade proposals ([#4214](https://github.com/open-chat-labs/open-chat/pull/4214))
- Improve upgrade version check to support multiple active versions ([#4215](https://github.com/open-chat-labs/open-chat/pull/4215))
- Extend versioned rules to communities and groups ([#4219](https://github.com/open-chat-labs/open-chat/pull/4219))

## [[2.0.792](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.792-user_index)] - 2023-08-08

### Changed

- Validate text length based on number of chars rather than bytes ([#4154](https://github.com/open-chat-labs/open-chat/pull/4154))
- Bump number of cycles required for upgrade ([#4155](https://github.com/open-chat-labs/open-chat/pull/4155))

## [[2.0.783](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.783-user_index)] - 2023-08-02

### Changed

- Add an `UNDER_REVIEW` moderation flag ([#4104](https://github.com/open-chat-labs/open-chat/pull/4104))

### Fixed

- Handle `set_moderation_flags` in `inspect_message` ([#4058](https://github.com/open-chat-labs/open-chat/pull/4058))

## [[2.0.759](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.759-user_index)] - 2023-07-28

### Changed

- Mark channels as read after joining community or channel ([#4004](https://github.com/open-chat-labs/open-chat/pull/4004))
- Store `moderation_flags_enabled` on each user's profile ([#4050](https://github.com/open-chat-labs/open-chat/pull/4050))

## [[2.0.758](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.758-user_index)] - 2023-07-20

### Changed

- Set up name change from 'SuperAdmin' to 'PlatformModerator' ([#3863](https://github.com/open-chat-labs/open-chat/pull/3863))
- Remove dependency on `ic-sns-governance` ([#3965](https://github.com/open-chat-labs/open-chat/pull/3965))
- Stop using `transaction_hash` field on SNS transactions ([#3967](https://github.com/open-chat-labs/open-chat/pull/3967))
- Remove dependencies on IC repo ([#3970](https://github.com/open-chat-labs/open-chat/pull/3970))

## [[2.0.733](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.733-user_index)] - 2023-06-27

### Added

- Add `expiry` to referral codes ([#3705](https://github.com/open-chat-labs/open-chat/pull/3705))

### Changed

- Add random Memo to `PendingPayment` to ensure no duplicates ([#3824](https://github.com/open-chat-labs/open-chat/pull/3824))

## [[2.0.709](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.709-user_index)] - 2023-06-01

### Added

- Add `is_platform_moderator` to `current_user` response ([#3640](https://github.com/open-chat-labs/open-chat/pull/3640))

## [[2.0.699](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.699-user_index)] - 2023-05-18

### Added

- Added `JoinUserToGroup` event ([#3613](https://github.com/open-chat-labs/open-chat/pull/3613))

### Changed

- Only retry transfers where the c2c call failed ([#3614](https://github.com/open-chat-labs/open-chat/pull/3614))

### Removed

- Remove `register_user_v2` since users now register via a LocalUserIndex ([#3583](https://github.com/open-chat-labs/open-chat/pull/3583))

## [[2.0.684](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.684-user_index)] - 2023-05-10

### Fixed

- Fix incorrect calculation in backdated referral rewards ([#3562](https://github.com/open-chat-labs/open-chat/pull/3562))

## [[2.0.683](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.683-user_index)] - 2023-05-10

### Changed

- Restart payments job if final payment in queue fails ([#3551](https://github.com/open-chat-labs/open-chat/pull/3551))
- Append a suffix when registering if username is taken ([#3553](https://github.com/open-chat-labs/open-chat/pull/3553))
- Register users via LocalUserIndex to improve speed ([#3557](https://github.com/open-chat-labs/open-chat/pull/3557))

### Fixed

- Fix the 'Top Referrers' leaderboard which has double counted referrals ([#3549](https://github.com/open-chat-labs/open-chat/pull/3549))

## [[2.0.679](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.679-user_index)] - 2023-05-08

### Changed

- Bitcoin Miami welcome messages ([#3532](https://github.com/open-chat-labs/open-chat/pull/3532))

### Fixed

- Fix group invite messages ([#3543](https://github.com/open-chat-labs/open-chat/pull/3543))

## [[2.0.673](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.673-user_index)] - 2023-04-28

### Changed

- Pass OpenChat bot messages in user canister init args ([#3517](https://github.com/open-chat-labs/open-chat/pull/3517))

## [[2.0.671](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.671-user_index)] - 2023-04-28

### Added

- Expose user referral leaderboards ([#3482](https://github.com/open-chat-labs/open-chat/pull/3482))
- Add `add_referral_codes` and `register_user_v2` endpoints to support BTC Miami ([#3485](https://github.com/open-chat-labs/open-chat/pull/3485))
- Add each new platform moderator to a moderation group ([#3493](https://github.com/open-chat-labs/open-chat/pull/3493))
- Added `platform_moderators_group` query endpoint ([#3495](https://github.com/open-chat-labs/open-chat/pull/3495))
- Join users who register with relevant code to Bitcoin Miami group ([#3501](https://github.com/open-chat-labs/open-chat/pull/3501))

### Changed

- Reduce a few timer job intervals ([#3515](https://github.com/open-chat-labs/open-chat/pull/3515))

## [[2.0.668](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.668-user_index)] - 2023-04-19

### Changed

- Share Diamond membership payment with referrer ([#3452](https://github.com/open-chat-labs/open-chat/pull/3452))
- Send OpenChatBot welcome messages from the UserIndex ([#3478](https://github.com/open-chat-labs/open-chat/pull/3478))

### Removed

- Remove one-time code to sync `diamond_membership_expires_at` with user canisters ([#3467](https://github.com/open-chat-labs/open-chat/pull/3467))

## [[2.0.666](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.666-user_index)] - 2023-04-17

### Changed

- Store `diamond_membership_expires_at` in each user canister ([#3428](https://github.com/open-chat-labs/open-chat/pull/3428))

### Removed

- Remove code to handle the initial airdrop ([#3462](https://github.com/open-chat-labs/open-chat/pull/3462))

### Fixed

- Fix `referral_metrics` endpoint ([#3461](https://github.com/open-chat-labs/open-chat/pull/3461))

## [[2.0.661](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.661-user_index)] - 2023-04-15

### Added

- Added `referral_metrics` endpoint ([#3429](https://github.com/open-chat-labs/open-chat/pull/3429))

### Removed

- Removed `c2c_lookup_principal` ([#3414](https://github.com/open-chat-labs/open-chat/pull/3414))
- Remove CAPTCHA and instead verify public key is derived from II canister ([#3426](https://github.com/open-chat-labs/open-chat/pull/3426))

### Fixed

- Ensure only one airdrop neuron is created at a time ([#3458](https://github.com/open-chat-labs/open-chat/pull/3458))

## [[2.0.656](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.656-user_index)] - 2023-04-05

### Added

- Implement job to distribute initial airdrop neurons ([#3398](https://github.com/open-chat-labs/open-chat/pull/3398))
- Added `is_diamond_member` to `c2c_lookup_user` ([#3408](https://github.com/open-chat-labs/open-chat/pull/3408))

### Removed

- Removed temporary code needed for release ([#3375](https://github.com/open-chat-labs/open-chat/pull/3375))

## [[2.0.649](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.649-user_index)] - 2023-03-25

### Fixed

- Fix bug when joining group on a different subnet ([#3373](https://github.com/open-chat-labs/open-chat/pull/3373))

## [[2.0.643](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.643-user_index)] - 2023-03-24

### Changed

- Speed up `is_eligible_for_initial_airdrop` check ([#3345](https://github.com/open-chat-labs/open-chat/pull/3345))

### Removed

- Removed super_admin role from groups([#3319](https://github.com/open-chat-labs/open-chat/pull/3319))

## [[2.0.636](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.636-user_index)] - 2023-03-14

### Added

- APIs to add/remove/list platform operators ([#3264](https://github.com/open-chat-labs/open-chat/pull/3264))
- Endpoint for platform ops to set user upgrade concurrency ([#3268](https://github.com/open-chat-labs/open-chat/pull/3268))
- Implemented recurring Diamond membership payments ([#3274](https://github.com/open-chat-labs/open-chat/pull/3274))
- Expose more metrics about Diamond membership payments ([#3276](https://github.com/open-chat-labs/open-chat/pull/3276))
- Added `caller_is_openchat_user` guard to a few endpoints ([#3279](https://github.com/open-chat-labs/open-chat/pull/3279))
- Added endpoints to collect neuron controllers for the initial airdrop ([#3287](https://github.com/open-chat-labs/open-chat/pull/3287))

### Changed

- Use `canister_timer_jobs` package to simplify timer jobs ([#3263](https://github.com/open-chat-labs/open-chat/pull/3263))
- Increased user limit to 150,000 ([#3267](https://github.com/open-chat-labs/open-chat/pull/3267))

### Removed

- Removed code only needed for previous upgrade ([#3262](https://github.com/open-chat-labs/open-chat/pull/3262))
- Removed `set_governance_principals` ([#3301](https://github.com/open-chat-labs/open-chat/pull/3301))

### Fixed

- Ensure job to sync events to local user indexes always runs ([#3295](https://github.com/open-chat-labs/open-chat/pull/3295))

## [[2.0.623](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.623-user_index)] - 2023-03-02

### Changed

- Renamed super_admin endpoints to platform_moderator ([#3249](https://github.com/open-chat-labs/open-chat/pull/3249))

### Removed

- Removed code only needed for previous upgrade ([#3248](https://github.com/open-chat-labs/open-chat/pull/3248)) & ([#3251](https://github.com/open-chat-labs/open-chat/pull/3251))
- Revert code to register each LocalGroupIndex as a user ([#3255](https://github.com/open-chat-labs/open-chat/pull/3255))

## [[2.0.615](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.615-user_index)] - 2023-02-28

### Changed

- Consolidate code to install / upgrade canisters ([#3152](https://github.com/open-chat-labs/open-chat/pull/3152))
- Skip upgrades where new wasm version matches current version ([#3158](https://github.com/open-chat-labs/open-chat/pull/3158))
- Upgrade LocalUserIndex canisters using a timer job rather than heartbeat ([#3229](https://github.com/open-chat-labs/open-chat/pull/3229))
- Switch to using canister timers instead of heartbeat ([#3230](https://github.com/open-chat-labs/open-chat/pull/3230))

### Removed

- Remove one time code to set up `GroupUpgradeBot` users ([#3159](https://github.com/open-chat-labs/open-chat/pull/3159))

## [[2.0.594](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.594-user_index)] - 2023-02-16

### Added

- Support upgrading a filtered set of canisters ([#3145](https://github.com/open-chat-labs/open-chat/pull/3145))

### Changed

- Registered each LocalGroupIndex as a bot user ([#3128](https://github.com/open-chat-labs/open-chat/pull/3128))
- Rename service_principals -> governance_principals ([#3133](https://github.com/open-chat-labs/open-chat/pull/3133))

### Fixed

- Fix-up ledger ids ([#3143](https://github.com/open-chat-labs/open-chat/pull/3143))

## [[2.0.590](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.590-user_index)] - 2023-02-10

### Added

- Diamond metrics ([#3117](https://github.com/open-chat-labs/open-chat/pull/3117))

### Changed

- Update cdk to v0.7.0 ([#3115](https://github.com/open-chat-labs/open-chat/pull/3115))

### Removed

- Removed code for upgrading storage and confirming phone number ([#3110](https://github.com/open-chat-labs/open-chat/pull/3110))
- Removed one time code to sync users to OpenStorage ([#3114](https://github.com/open-chat-labs/open-chat/pull/3114))

## [[2.0.584](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.584-user_index)] - 2023-02-09

### Changed

- Push all users to OpenStorage with the new storage limits ([#3104](https://github.com/open-chat-labs/open-chat/pull/3104))

### Removed

- Removed code only needed for the previous upgrade ([#3102](https://github.com/open-chat-labs/open-chat/pull/3102))

## [[2.0.580](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.580-user_index)] - 2023-02-09

### Added

- Added `pay_for_diamond_membership` ([#3069](https://github.com/open-chat-labs/open-chat/pull/3069))

### Changed

- Deserialize using `MemoryManager` within `post_upgrade` ([#3046](https://github.com/open-chat-labs/open-chat/pull/3046))
- Use `raw_rand` to seed rng ([#3076](https://github.com/open-chat-labs/open-chat/pull/3076))
- Remove captcha challenge after any attempt ([#3078](https://github.com/open-chat-labs/open-chat/pull/3078))
- Mark user as updated after taking Diamond membership payment ([#3081](https://github.com/open-chat-labs/open-chat/pull/3081))
- Give all verified users 12 months Diamond membership ([#3082](https://github.com/open-chat-labs/open-chat/pull/3082))

### Fixed

- Fix c2c_register_bot so it queues UserRegistered ([#3086](https://github.com/open-chat-labs/open-chat/pull/3086))
- Fix username uniqueness check to include reserved usernames ([#3088](https://github.com/open-chat-labs/open-chat/pull/3088))

## [[2.0.570](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.570-user_index)] - 2023-02-01

### Added

- Added `set_service_principals` for setting which principals have admin control ([#3038](https://github.com/open-chat-labs/open-chat/pull/3038))

### Changed

- Use `MemoryManager` so that we can use stable memory at run time ([#3040](https://github.com/open-chat-labs/open-chat/pull/3040))

### Removed

- Removed code only needed for the previous upgrade ([#3003](https://github.com/open-chat-labs/open-chat/pull/3003))

## [[2.0.558](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.558-user_index)] - 2023-01-23

### Added

- Expose validation methods for functions that will be called via proposals ([#2990](https://github.com/open-chat-labs/open-chat/pull/2990))

### Changed

- Use `canister_logger` and `canister_tracing_macros` from [ic-utils](https://github.com/open-chat-labs/ic-utils) ([#2985](https://github.com/open-chat-labs/open-chat/pull/2985))

## [[2.0.544](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.544-user_index)] - 2023-01-08

### Added

- Added `c2c_notify_events` for receiving events from local user indexes ([#2955](https://github.com/open-chat-labs/open-chat/pull/2955))

### Fixed

- Free up username if registration fails ([#2952](https://github.com/open-chat-labs/open-chat/pull/2952))
