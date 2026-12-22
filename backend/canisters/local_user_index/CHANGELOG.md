# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

## [[2.0.2264](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2264-local_user_index)] - 2026-12-16

### Changed

- Pass on a community's creation date (`date_created`) in the community summaries it returns ([#10969](https://github.com/open-chat-labs/open-chat/pull/10969))
- Pass on how many of a thread's latest replies are the member's own (`my_latest_replies`) in the group and community summaries it returns ([#11133](https://github.com/open-chat-labs/open-chat/pull/11133))

### Fixed

- A user whose join of a channel got them into its community but not the channel has the community in their canister, and `join_channel` returns `JoinedCommunityNotChannel`. Release before the communities ([#11132](https://github.com/open-chat-labs/open-chat/pull/11132))

## [[2.0.2256](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2256-local_user_index)] - 2026-12-10

### Added

- The OpenChat Bot's welcome messages mention adding a recovery email ([#10948](https://github.com/open-chat-labs/open-chat/pull/10948))

## [[2.0.2250](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2250-local_user_index)] - 2026-12-08

### Changed

- Check the user id and expiry of a Diamond membership proof ([#10926](https://github.com/open-chat-labs/open-chat/pull/10926))

## [[2.0.2235](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2235-local_user_index)] - 2026-11-16

### Changed

- `invite_users_to_group`, `invite_users_to_community` and `invite_users_to_channel` take an optional `invited_by_username`, which names the inviter in the invitation's push notification when it is a valid username ([#10504](https://github.com/open-chat-labs/open-chat/pull/10504))

## [[2.0.2231](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2231-local_user_index)] - 2026-11-13

### Changed

- Pushes for group and channel messages carry the sender's own avatar as `senderAvatarId`, never the group's, and none when the sender's avatar isn't known ([#10487](https://github.com/open-chat-labs/open-chat/pull/10487))

## [[2.0.2229](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2229-local_user_index)] - 2026-11-12

### Removed

- Stop limiting each user to 10 prize claims in 24 hours ([#10475](https://github.com/open-chat-labs/open-chat/pull/10475))
- Remove the one-offs which moved users' principals and backfilled their registration dates, now that they have run ([#10476](https://github.com/open-chat-labs/open-chat/pull/10476))

## [[2.0.2225](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2225-local_user_index)] - 2026-11-11

### Added

- Hold every user's registration date, filled in from the UserIndex for users held before, and pass the claimer's to the chat with a prize claim ([#10463](https://github.com/open-chat-labs/open-chat/pull/10463))
- Report the users without a registration date in the metrics ([#10463](https://github.com/open-chat-labs/open-chat/pull/10463))

## [[2.0.2222](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2222-local_user_index)] - 2026-11-10

### Added

- Ring an iPhone with a VoIP token as a phone, with its own decline token ([#10447](https://github.com/open-chat-labs/open-chat/pull/10447))

## [[2.0.2220](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2220-local_user_index)] - 2026-11-09

### Added

- Refuse prize claims from users who have claimed 10 in the last 24 hours ([#10443](https://github.com/open-chat-labs/open-chat/pull/10443))

### Removed

- Stop checking prize claims with Cloudflare Turnstile ([#10442](https://github.com/open-chat-labs/open-chat/pull/10442))

## [[2.0.2216](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2216-local_user_index)] - 2026-11-06

### Changed

- Expect a salted hash of the prize claim as Turnstile's custom data, rather than the user's id ([#10417](https://github.com/open-chat-labs/open-chat/pull/10417))

### Removed

- Stop taking a sign-in proof with prize claims, as prizes can no longer require one ([#10425](https://github.com/open-chat-labs/open-chat/pull/10425))

## [[2.0.2211](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2211-local_user_index)] - 2026-11-05

### Added

- Support bot command args that are only visible when a condition is met (eg. when game is "chess") ([#10350](https://github.com/open-chat-labs/open-chat/pull/10350))
- Protect against bots making prize claims by using Cloudflare Turnstile ([#10395](https://github.com/open-chat-labs/open-chat/pull/10395))
- Keep the iOS devices registered for APNs pushes and hand them to the pusher with each notification ([#10409](https://github.com/open-chat-labs/open-chat/pull/10409))

## [[2.0.2207](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2207-local_user_index)] - 2026-11-02

### Added

- Add MiniApp messages, which only bots post: a card for a bot's app, eg. a game, whose players, status and result the MiniApp service keeps up to date ([#10300](https://github.com/open-chat-labs/open-chat/pull/10300), [#10340](https://github.com/open-chat-labs/open-chat/pull/10340))
- Add `update_mini_app`, for the MiniApp service to keep MiniApp cards up to date ([#10300](https://github.com/open-chat-labs/open-chat/pull/10300))
- Issue the MiniApp service's tokens: a chat token for users, and a token for bots ([#10301](https://github.com/open-chat-labs/open-chat/pull/10301))
- Post MiniApp cards through the MiniApp service: a bot gets a post token from `bot_mini_app_post_token`, and the service posts the card with `send_mini_app_message` ([#10316](https://github.com/open-chat-labs/open-chat/pull/10316))
- Refuse a MiniApp card naming an app the bot's definition lacks; a finished game's card can hold an end state its app shows ([#10323](https://github.com/open-chat-labs/open-chat/pull/10323))
- A MiniApp game's card records the game's settings once it starts, for its app ([#10325](https://github.com/open-chat-labs/open-chat/pull/10325))

## [[2.0.2201](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2201-local_user_index)] - 2026-10-27

### Changed

- Let any bot edit its own messages, not only bridge bots ([#10282](https://github.com/open-chat-labs/open-chat/pull/10282))

## [[2.0.2194](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2194-local_user_index)] - 2026-10-27

### Added

- Pass on to bots what was tipped, and whether it's held for an unlinked account ([#10249](https://github.com/open-chat-labs/open-chat/pull/10249))
- Let bots post price charts, with the Image permission, and read them in chat events ([#10267](https://github.com/open-chat-labs/open-chat/pull/10267))

### Removed

- Stop reading the user id migration events, which no canister sends any more ([#10257](https://github.com/open-chat-labs/open-chat/pull/10257))

## [[2.0.2189](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2189-local_user_index)] - 2026-10-26

### Added

- Store map of linked Discord/Telegram accounts, so tips on them can be routed to the linked OpenChat user's account ([#10210](https://github.com/open-chat-labs/open-chat/pull/10210))
- Let groups and communities look up who linked a Discord/Telegram account, to route tips on its relayed messages ([#10211](https://github.com/open-chat-labs/open-chat/pull/10211))
- Let the Twitch bridge bot relay messages from Twitch ([#10214](https://github.com/open-chat-labs/open-chat/pull/10214))
- Pass funds sent to unlinked Discord/Telegram/Twitch accounts, eg. tips, on to the UserIndex, which holds them until linked or refunded after 30 days ([#10218](https://github.com/open-chat-labs/open-chat/pull/10218))
- Tell groups and communities which accounts no one can link, eg. Discord bots and webhooks ([#10225](https://github.com/open-chat-labs/open-chat/pull/10225))

## [[2.0.2185](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2185-local_user_index)] - 2026-10-23

### Added

- Show each bot's data encoding in `/metrics` ([#10153](https://github.com/open-chat-labs/open-chat/pull/10153))

### Changed

- Store each Telegram user's `photo_id` so we can display their avatars within OpenChat ([#10196](https://github.com/open-chat-labs/open-chat/pull/10196))

### Removed

- Remove the `_json` versions of the bot endpoints, as bots can't use JSON any more ([#10152](https://github.com/open-chat-labs/open-chat/pull/10152))
- Remove the one-off which moved what the replaced queue held onto the event queue, now that it has run ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))
- Remove the old names of the endpoints which the event endpoints replaced, as nothing calls them any more ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

## [[2.0.2175](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2175-local_user_index)] - 2026-10-22

### Added

- Include each bot notification's index in its signed payload, so a bot can drop one sent again ([#10065](https://github.com/open-chat-labs/open-chat/pull/10065))
- Let a bridge bot relay messages from Discord or Telegram into groups and channels as their authors, passing their profiles on to the UserIndex ([#10052](https://github.com/open-chat-labs/open-chat/pull/10052))
- Add `bot_edit_message` for Discord/Telegram bots to relay edits made on the other platform to the messages they relayed ([#10066](https://github.com/open-chat-labs/open-chat/pull/10066))

### Changed

- Send daily puzzle results to the DailyPuzzle canister at its `c2c_local_index` endpoint ([#10023](https://github.com/open-chat-labs/open-chat/pull/10023))
- Tell the GroupIndex of uninstalled communities through its event queue ([#10033](https://github.com/open-chat-labs/open-chat/pull/10033))
- Send its events to the UserIndex and its MultiUser canisters at `c2c_local_index`, and call the DailyPuzzle canister's event endpoint best-effort ([#10050](https://github.com/open-chat-labs/open-chat/pull/10050))

### Fixed

- Update bot record when principal or data encoding changes ([#10055](https://github.com/open-chat-labs/open-chat/pull/10055))
- Count bot notifications' payloads towards the `notifications` response's size limit ([#10065](https://github.com/open-chat-labs/open-chat/pull/10065))
- Wait out a failed batch's retry delay, rather than retrying it whenever anything else is queued ([#10069](https://github.com/open-chat-labs/open-chat/pull/10069))

## [[2.0.2166](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2166-local_user_index)] - 2026-10-20

### Added

- Add `c2c_group`, `c2c_community` and `c2c_user` for its Group, Community and MultiUser canisters' events, to replace the `_canister` and `_v2` names ([#10047](https://github.com/open-chat-labs/open-chat/pull/10047))
- Add `c2c_daily_puzzle` for the DailyPuzzle canister's puzzles, in idempotent envelopes ([#10047](https://github.com/open-chat-labs/open-chat/pull/10047))

## [[2.0.2156](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2156-local_user_index)] - 2026-10-19

### Added

- Add `c2c_user_index` for the UserIndex's events ([#10019](https://github.com/open-chat-labs/open-chat/pull/10019))
- Take groups' and communities' activity, completed imports, CSAM detections, moderation referrals and upgrade requests as events, relaying them to the GroupIndex and UserIndex ([#10029](https://github.com/open-chat-labs/open-chat/pull/10029))
- Take group and community deletions as events from the GroupIndex ([#10029](https://github.com/open-chat-labs/open-chat/pull/10029))

### Changed

- Pass avatar changes from the MultiUser canisters on to the UserIndex ([#10011](https://github.com/open-chat-labs/open-chat/pull/10011))

## [[2.0.2152](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2152-local_user_index)] - 2026-10-16

### Added

- Add `c2c_previous_user_ids`, for groups and communities checking a member's gate again ([#9970](https://github.com/open-chat-labs/open-chat/pull/9970))
- Pass the Alchemy API key set on the UserIndex on to every MultiUser canister, including any created later ([#9995](https://github.com/open-chat-labs/open-chat/pull/9995))

### Changed

- Pass on the referrer of a user joining a community by their latest id ([#9970](https://github.com/open-chat-labs/open-chat/pull/9970))
- Await work inside timers rather than spawning a task from them ([#9971](https://github.com/open-chat-labs/open-chat/pull/9971))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))

### Removed

- Remove the one-offs which replaced old user ids in the bots and dropped the User canister's wasm, now that they have run ([#9965](https://github.com/open-chat-labs/open-chat/pull/9965))
- Remove the `user_id_migrations_complete` metric, which nothing reports to any more ([#9970](https://github.com/open-chat-labs/open-chat/pull/9970))

## [[2.0.2139](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2139-local_user_index)] - 2026-10-14

### Added

- Count in the metrics how many Group, Community and MultiUser canisters have finished replacing migrated users' old ids ([#9949](https://github.com/open-chat-labs/open-chat/pull/9949))
- List up to 50 of the canisters yet to finish replacing migrated users' old ids ([#9950](https://github.com/open-chat-labs/open-chat/pull/9950))

### Removed

- Remove the User canister, along with creating, upgrading and migrating User canisters ([#9919](https://github.com/open-chat-labs/open-chat/pull/9919))
- Remove mapping user ids sent by the UserIndex and NotificationsIndex onto their latest ids, which they already are ([#9922](https://github.com/open-chat-labs/open-chat/pull/9922))
- Remove `events_for_remote_users`, which has held the same undelivered events since October 2024, and its `/remote_user_events` route ([#9923](https://github.com/open-chat-labs/open-chat/pull/9923))
- Remove `withdraw_from_icpswap`, since users swap straight from their own wallets ([#9924](https://github.com/open-chat-labs/open-chat/pull/9924))

### Fixed

- Leave a ledger's burn fee behind when moving funds from old canisters ([#9935](https://github.com/open-chat-labs/open-chat/pull/9935))
- Only move amounts which exceed the fee from old canisters, as some ledgers require ([#9936](https://github.com/open-chat-labs/open-chat/pull/9936))
- Replace migrated users' old ids with their latest in the bots' owners and permitted install locations ([#9941](https://github.com/open-chat-labs/open-chat/pull/9941))

## [[2.0.2130](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2130-local_user_index)] - 2026-10-12

### Added

- Return the new `tip_messages` permission in chat summaries ([#9900](https://github.com/open-chat-labs/open-chat/pull/9900))

### Fixed

- During account deletion, skip retrying canisters that don't expose the method for saying which groups and communities they're in ([#9903](https://github.com/open-chat-labs/open-chat/pull/9903))

## [[2.0.2126](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2126-local_user_index)] - 2026-10-09

### Removed

- Remove the one-offs which moved the subscriptions and daily puzzle data of the users migrated so far and recomputed the `web_push_subscriptions` metric, now that they have run ([#9871](https://github.com/open-chat-labs/open-chat/pull/9871))

### Fixed

- Save the solved grid on a daily puzzle solve, so other devices show the finished board ([#9865](https://github.com/open-chat-labs/open-chat/pull/9865))

## [[2.0.2116](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2116-local_user_index)] - 2026-10-08

### Fixed

- Move a migrated user's daily puzzle streak and games onto their new id ([#9841](https://github.com/open-chat-labs/open-chat/pull/9841))
- Move a migrated user's web push subscriptions and FCM tokens onto their new id, including, once, those of the users migrated so far ([#9842](https://github.com/open-chat-labs/open-chat/pull/9842))
- Only increase the `web_push_subscriptions` metric when a subscription is added, and recompute it on upgrade ([#9844](https://github.com/open-chat-labs/open-chat/pull/9844))

## [[2.0.2108](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2108-local_user_index)] - 2026-10-07

### Added

- Send bots the notifications the UserIndex asks it to, eg. that one is installed in a migrated user's direct chats under their new id ([#9819](https://github.com/open-chat-labs/open-chat/pull/9819))

### Changed

- Uninstall a deleted group's or community's canister straight away, and keep it rather than deleting it ([#9812](https://github.com/open-chat-labs/open-chat/pull/9812))
- Verify a sign in for a MultiUser canister acting for one of its users ([#9815](https://github.com/open-chat-labs/open-chat/pull/9815))

### Removed

- Remove the reclaiming of the canisters which only the old LocalGroupIndexes controlled, which has completed in prod ([#9813](https://github.com/open-chat-labs/open-chat/pull/9813))

### Fixed

- Stop sending and retrying events to deleted groups and communities ([#9812](https://github.com/open-chat-labs/open-chat/pull/9812))
- Send bot calls and access token checks naming a migrated user's direct chat by their old id to their new canister, or say they've moved if it's on another subnet ([#9818](https://github.com/open-chat-labs/open-chat/pull/9818))
- Let a migrated user install a private bot they own, or which is permitted in their direct chats, by their new id ([#9819](https://github.com/open-chat-labs/open-chat/pull/9819))

## [[2.0.2098](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2098-local_user_index)] - 2026-10-06

### Added

- Reclaim the canisters which only the old LocalGroupIndex still controls and put them into the pool, then move its ICP to the CyclesDispenser and refund its own cycles ([#9773](https://github.com/open-chat-labs/open-chat/pull/9773))

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))
- Instantiate the msgpack (de)serializers of widely shared types once, in `types`, cutting the code by 1.8MB ([#9804](https://github.com/open-chat-labs/open-chat/pull/9804))
- Bump the rmp-serde fork to one which reads numbers before visiting them, cutting the code by 933KB ([#9808](https://github.com/open-chat-labs/open-chat/pull/9808))

### Removed

- Remove the one-off refund of the pool canisters' cycles, which ran on the last upgrade ([#9770](https://github.com/open-chat-labs/open-chat/pull/9770))

## [[2.0.2094](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2094-local_user_index)] - 2026-10-05

### Changed

- Top up MultiUser canisters by 5T cycles at a time, and when below 10T ([#9735](https://github.com/open-chat-labs/open-chat/pull/9735))
- Top up a child canister which is out of cycles, then retry the call to it ([#9736](https://github.com/open-chat-labs/open-chat/pull/9736))
- Never let topping up a canister take this canister's own balance below its minimum ([#9736](https://github.com/open-chat-labs/open-chat/pull/9736))
- Use the same calculation as the child canisters themselves use when working out which canisters need top ups ([#9748](https://github.com/open-chat-labs/open-chat/pull/9748))
- Don't top up a child canister which has no code ([#9748](https://github.com/open-chat-labs/open-chat/pull/9748))
- Each child canister keeps a minimum above its freezing threshold (0.3T for a User canister while they're migrated, 1T for a group or community, 10T for a MultiUser canister), is topped up by half that at a time, and is created with its minimum plus one top up ([#9748](https://github.com/open-chat-labs/open-chat/pull/9748), [#9751](https://github.com/open-chat-labs/open-chat/pull/9751))
- Stop refilling the canister pool, and refund the cycles of the canisters in it, which are given cycles as they're used ([#9749](https://github.com/open-chat-labs/open-chat/pull/9749))
- Top up a canister which the weekly check finds low by enough to bring it back to its minimum, plus the usual amount ([#9750](https://github.com/open-chat-labs/open-chat/pull/9750))
- Refund the pool canisters' cycles ahead of the rest of the refund queue ([#9752](https://github.com/open-chat-labs/open-chat/pull/9752))

### Removed

- Remove `c2c_user_principals`, replaced by `c2c_user_principals_v2` ([#9738](https://github.com/open-chat-labs/open-chat/pull/9738))
- Remove the Registry id from the upgrade args now that every LocalUserIndex has it ([#9738](https://github.com/open-chat-labs/open-chat/pull/9738))
- Remove the code kept for User canisters on 2.0.2015, including the hold on notices of migrated users' new ids ([#9743](https://github.com/open-chat-labs/open-chat/pull/9743))
- Remove the one-off hold on the weekly cycles balance checks, so they run as soon as the LocalUserIndex is upgraded ([#9744](https://github.com/open-chat-labs/open-chat/pull/9744))

## [[2.0.2086](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2086-local_user_index)] - 2026-10-02

### Added

- Pass on when the details of each group, community and channel last changed in the summaries relayed to clients ([#9670](https://github.com/open-chat-labs/open-chat/pull/9670))
- Report a community whose canister has been uninstalled to the GroupIndex, then stop tracking it ([#9672](https://github.com/open-chat-labs/open-chat/pull/9672))
- Add `c2c_user_principals_v2`, for a community importing a group, which returns each member's latest id and records those not yet migrated as having joined the community ([#9722](https://github.com/open-chat-labs/open-chat/pull/9722))

### Changed

- Keep the recorded wasm chunk hashes when upgraded, now that every LocalUserIndex clears them whenever it clears its chunk store ([#9676](https://github.com/open-chat-labs/open-chat/pull/9676))
- Refund a deleted group's or community's cycles before deleting its canister ([#9680](https://github.com/open-chat-labs/open-chat/pull/9680))
- Name a wrong placement (line, bulb, tent, bridge or CHAT) before a wrong "no" mark in the free mistake check, since the placement is usually the cause ([#9675](https://github.com/open-chat-labs/open-chat/pull/9675))
- Serve daily puzzle hints at one level for one price: the step's outline and technique, never its conclusions. A step the user already has is re-served free, whatever level an older client asks for ([#9675](https://github.com/open-chat-labs/open-chat/pull/9675))

### Removed

- Remove the legacy user event queue now that every LocalUserIndex has drained it ([#9676](https://github.com/open-chat-labs/open-chat/pull/9676))

### Fixed

- Tell a migrated user's direct chat peers and those who have blocked them of the user's new id ([#9697](https://github.com/open-chat-labs/open-chat/pull/9697))
- Hold a migrated user's new id from User canisters behind the current wasm until they're upgraded ([#9723](https://github.com/open-chat-labs/open-chat/pull/9723))
- Compare a hint step's conclusions with its focus and target as the cells the board draws them on, so Bridges hints, whose conclusions are gaps between islands, no longer skip the steps they rest on or send an outline that names their answer ([#9675](https://github.com/open-chat-labs/open-chat/pull/9675))
- Send events for a user migrated to a MultiUser canister on to their new id rather than losing them ([#9706](https://github.com/open-chat-labs/open-chat/pull/9706))
- Tell the groups and communities a migrated user recently joined of their new id, covering joins made mid-migration ([#9721](https://github.com/open-chat-labs/open-chat/pull/9721))

## [[2.0.2077](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2077-local_user_index)] - 2026-09-30

### Added

- Add the `use_multi_user_canister` flag to `register_user`, which in test mode registers the user in a MultiUser canister (creating one if there are none) rather than in a canister of their own ([#9524](https://github.com/open-chat-labs/open-chat/pull/9524))
- Store the map of the old to the new id of each user migrated to a MultiUser canister, synced from the UserIndex ([#9536](https://github.com/open-chat-labs/open-chat/pull/9536))
- Add the `migrated_user_ids` query, which takes a list of user ids and returns the latest id of each user in it who has been migrated to a MultiUser canister ([#9538](https://github.com/open-chat-labs/open-chat/pull/9538))
- Sign a decline token into each phone's ring push and add the `video_call_declined` endpoint for the video bridge, which dismisses the ring on the decliner's other phones ([#9542](https://github.com/open-chat-labs/open-chat/pull/9542))
- Pass `UserIdMigrated` on to each of the listed groups and communities which this LocalUserIndex controls ([#9543](https://github.com/open-chat-labs/open-chat/pull/9543))
- Pass a joining user's previous ids to the group or community they are joining ([#9565](https://github.com/open-chat-labs/open-chat/pull/9565))
- Handle `StartUserMigration` from the UserIndex by upgrading the user's canister to the latest wasm if it is behind, then calling its `c2c_try_start_migration`, and reporting back to the UserIndex whether the migration started ([#9582](https://github.com/open-chat-labs/open-chat/pull/9582))
- Add the `VideoCallParticipant` access token, which proves only that the caller belongs to the chat, for declining or leaving its call through the video bridge ([#9578](https://github.com/open-chat-labs/open-chat/pull/9578))
- Handle `ImportUser` from the UserIndex by having the MultiUser canister import the user, and pass on to the UserIndex whether the MultiUser canister imported them ([#9587](https://github.com/open-chat-labs/open-chat/pull/9587))
- On `UserIdMigrated`, move the user onto their new id, and start tracking them as a local user if this LocalUserIndex controls their MultiUser canister ([#9602](https://github.com/open-chat-labs/open-chat/pull/9602))
- Once a migrated user is switched over, uninstall their old canister and refund its cycles ([#9607](https://github.com/open-chat-labs/open-chat/pull/9607))
- Pass on the migration's hash with a failed import, and let a later migration's import replace an earlier one still waiting ([#9610](https://github.com/open-chat-labs/open-chat/pull/9610))
- Pass the OpenChat bot's welcome messages to the MultiUser canister when registering a user into one ([#9643](https://github.com/open-chat-labs/open-chat/pull/9643))
- Add `move_funds_from_old_canister`, which moves the funds held by a migrated user's old canister to their wallet, by installing the call relay on the canister ([#9623](https://github.com/open-chat-labs/open-chat/pull/9623))
- Refresh the tokens known to the Registry daily, which are the only ledgers `move_funds_from_old_canister` moves funds from ([#9623](https://github.com/open-chat-labs/open-chat/pull/9623))

### Changed

- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))
- Once enabled, register new users in whichever MultiUser canister has the fewest users ([#9579](https://github.com/open-chat-labs/open-chat/pull/9579))
- Once the last upgrade in a series completes, and on start up, clear the chunk store then upload the chunks of the current User, Group, Community and MultiUser wasms again, rather than leaving the store empty, and install new canisters from those chunks ([#9583](https://github.com/open-chat-labs/open-chat/pull/9583))
- Hold the weekly cycles balance checks, as a one-off, until 09:00 UTC on 5 October 2026, rather than running them as soon as the LocalUserIndex is upgraded ([#9598](https://github.com/open-chat-labs/open-chat/pull/9598))
- Set a canister's freezing threshold to 0 before refunding its cycles, so that those it held back are refunded too ([#9629](https://github.com/open-chat-labs/open-chat/pull/9629))

### Fixed

- Reject `install_bot` and `uninstall_bot` calls whose location is the wrong type, eg. a user's own direct chat given as a `Group`, which led to the installation's events being queued for delivery to a group that doesn't exist ([#9520](https://github.com/open-chat-labs/open-chat/pull/9520))
- Don't retry c2c calls to a method the callee doesn't have, which would otherwise be retried forever ([#9521](https://github.com/open-chat-labs/open-chat/pull/9521))
- Send `c2c_bot_send_message` for a direct chat to the canister holding the user, rather than to their user id, which for a user in a MultiUser canister is not a canister id ([#9532](https://github.com/open-chat-labs/open-chat/pull/9532))
- Serve a daily puzzle hint step at level 1 until it has been served, whatever level is asked for, so a client still climbing a finished step's ladder is not sold a new step's answer ([#9535](https://github.com/open-chat-labs/open-chat/pull/9535))
- Serve a daily puzzle hint's premise first: an earlier negatives-only step that rules out a key the hint looks at, and is not yet marked on the board, rather than a hint whose reasoning doesn't hold on the player's board, but never in place of a hint already bought ([#9614](https://github.com/open-chat-labs/open-chat/pull/9614))
- Move the blocked-user pairs naming a migrated user onto their new id, including those blocked or unblocked by their old id afterwards ([#9630](https://github.com/open-chat-labs/open-chat/pull/9630))
- Fix reading direct chat events via `chat_events` and `bot_chat_events` for users in MultiUser canisters ([#9652](https://github.com/open-chat-labs/open-chat/pull/9652))
- Fix issuing access tokens for direct chats with users in MultiUser canisters ([#9654](https://github.com/open-chat-labs/open-chat/pull/9654))

## [[2.0.2063](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2063-local_user_index)] - 2026-09-23

### Added

- Add `c2c_user_canister_v2`, taking events from both User and MultiUser canisters, each naming the user it is from, which must be the calling User canister or one of the users hosted by the calling MultiUser canister ([#9435](https://github.com/open-chat-labs/open-chat/pull/9435))
- Aggregate child canister cycle top ups every 5 minutes and expose the 100 most topped up canisters over the last 7, 30, 90 and 365 days via `http_request` at `/top_up_leaderboard` ([#9444](https://github.com/open-chat-labs/open-chat/pull/9444))
- Track this LocalUserIndex's MultiUser canisters plus those elsewhere holding a registered user, and record when each local MultiUser canister was created and how many users it holds ([#9460](https://github.com/open-chat-labs/open-chat/pull/9460))
- Add `is_user_or_multi_user_canister` so User and MultiUser canisters can authenticate callers ([#9461](https://github.com/open-chat-labs/open-chat/pull/9461))
- Refund the cycles held by a deleted user's canister to the CyclesDispenser, by briefly installing the `cycles_refunder` wasm once the canister has been uninstalled, and handle the UserIndex's `RefundDeletedUserCycles` event to do the same for users deleted previously ([#9476](https://github.com/open-chat-labs/open-chat/pull/9476))
- Add call push: when a call starts in a direct chat or a private group of eight or fewer members, add the call fields to the FCM data so a phone can ring, and forward the `ended` and `answered_elsewhere` dismissals that stop it ringing. Behind the `call_push_enabled` switch, default off, set by the UserIndex or by a platform operator via `set_call_push_enabled` ([#9509](https://github.com/open-chat-labs/open-chat/pull/9509))

### Changed

- Delete users held in a MultiUser canister via its `c2c_delete_user` ([#9451](https://github.com/open-chat-labs/open-chat/pull/9451))
- Queue user events per canister, and send a MultiUser canister's in a single call via the v2 endpoint, while User canisters are still sent theirs via the original endpoint ([#9453](https://github.com/open-chat-labs/open-chat/pull/9453))
- Stop filtering out `BotUpdated` events for User canisters, which all now handle them ([#9453](https://github.com/open-chat-labs/open-chat/pull/9453))
- Build the `icp_account` returned from `register_user` from the user's id and principal ([#9505](https://github.com/open-chat-labs/open-chat/pull/9505))

### Removed

- Remove the unused `UserPrincipalUpdated` event ([#9508](https://github.com/open-chat-labs/open-chat/pull/9508))

### Fixed

- Don't uninstall a MultiUser canister when deleting one of its users, which would delete every user it holds ([#9450](https://github.com/open-chat-labs/open-chat/pull/9450))

## [[2.0.2059](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2059-local_user_index)] - 2026-09-18

### Added

- Expose the user-event sync queue's in-flight batch count in metrics, alongside the existing queued length ([#9177](https://github.com/open-chat-labs/open-chat/pull/9177))
- Add `c2c_create_multi_user_canister` and `c2c_upgrade_multi_user_canister_wasm` plus a rolling upgrade job for MultiUser canisters ([#9311](https://github.com/open-chat-labs/open-chat/pull/9311))
- Add the `multi_user_canisters_enabled` flag, set by the UserIndex and surfaced in metrics ([#9314](https://github.com/open-chat-labs/open-chat/pull/9314))
- Add the daily puzzle game engine: `daily_puzzle_fetch`, `daily_puzzle_start`, `daily_puzzle_submit`, `daily_puzzle_hint` and `daily_puzzle_save_grid` for users, `c2c_daily_puzzle_push` for the daily_puzzle canister, `set_daily_puzzle_canister_id` for platform operators, with CHIT entry fees, hints and rewards settled via `c2c_game_chit` and solves relayed to the daily_puzzle canister ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Hold the daily puzzles as a set keyed by game: `c2c_daily_puzzle_push` takes `puzzles`, `daily_puzzle_fetch` returns `puzzles` and `states`, streaks are series-level (a day counts once however many games were solved), CHIT keys are `{game_id}:{number}:...`, and today's set is pulled via `c2c_pull_puzzles` ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Drop a user's daily puzzle record per game when a push for the same number replaces that game's puzzle (new description, or the game is no longer in the set), so a `regenerate_today` does not show the old puzzle's start or solve against the new one; solved days stay credited ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Serve daily puzzle hints in three priced tiers: level 1 highlights the region the deduction looked at, level 2 adds the technique and the keys its sentence points at, level 3 adds the conclusions. No tier is free, an upgrade costs the difference between the levels, and the reward penalty applies to every step served ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Answer a daily puzzle mistake check with the single lowest wrong key rather than every disagreement, so a board-sized `filled` cannot return the solution in one call ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Keep a daily puzzle solve faster than `min_carded_solve_ms` out of the results index; it is still paid and still counts for the streak, but can back no card and move no published aggregate ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Reserve the daily puzzle start and hint step before debiting the CHIT rather than after, and release the reservation if the debit fails, so overlapping requests cannot exceed `max_hints` and a failed or raced debit cannot take a fee without giving a game ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Withhold a daily puzzle hint from state until its debit lands, so `daily_puzzle_fetch` cannot serve the conclusions to a caller whose debit is about to be refused; a release now undoes only the reservation that call made, leaving a hint another call has since paid for ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Refuse every daily puzzle call on a record whose entry fee is still in flight, so a submit racing the start call cannot collect the reward on a game whose fee is then refused ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Bound a submitted daily puzzle grid and a `filled` set by the puzzle's own solution rather than a fixed 400, which was smaller than a legitimate 14x14 loopy board ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Waive the daily puzzle entry fee for a user who has never started rather than one who has never solved, so a player who never solves does not play free forever ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Ignore an empty daily puzzle push rather than reading it as a day change, which would clear every puzzle and every in-progress record, entry fees included ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Zero a daily puzzle reward the user canister refuses outright, rather than reporting CHIT that was never credited ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Zero a daily puzzle reward from the retry queue too, not just from the call that recorded the solve, so a credit the user canister refuses or that gives up retrying stops being reported as paid ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Return the fee a user would pay in `DailyPuzzleUserState`, so the client can send it as `expected_entry_fee`. The free first play hangs off history the client cannot see, and a player who started once and never solved could not be told apart from one who had never played ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Keep a daily puzzle free first play tied to the day it was spent on, so a `regenerate_today` restart is free rather than charging the full fee to the one player who had not paid ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Charge a daily puzzle hint penalty, and publish a hint count, only for hints actually paid for: the reward and the results row are both written before a hint debit is known to have landed ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Bound the free outcomes of `daily_puzzle_hint` with `max_free_checks`, reported back as `free_checks` on the state and `max_free_checks` on the puzzle so the client can stop offering the check rather than let it come back throttled. The mistake check answers "is this key right?" for a client-chosen key, so it was an unmetered oracle: one call per key read the whole solution without spending CHIT or a submit. Every outcome that serves no paid hint is counted, and all of them refuse the same way once the budget is gone ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Refuse a second daily puzzle hint reservation on a step whose debit is still in flight, rather than overwriting it; the overwrite dropped whichever hint the first call was paying for ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Ignore a daily puzzle push carrying an older number than the one held, rather than reading it as a day change and clearing every in-progress record on the subnet, entry fees included ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Hold each user's daily puzzle history as the last number solved and the run ending there, rather than the set of every day ever solved ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Re-check for a missed daily puzzle push every 15 minutes, so a subnet that misses the rollover does not hold yesterday's puzzle until its next upgrade ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Drop `#[trace]` from `daily_puzzle_start`, `daily_puzzle_hint` and `daily_puzzle_save_grid`, whose args and responses carry hints and completed grids ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Handle the `SetDailyPuzzleCanisterId` event from the UserIndex, the same path as the platform-operator `set_daily_puzzle_canister_id` endpoint ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Pass the GroupIndex, Identity and Escrow canister ids and the video call operators when creating a MultiUser canister ([#9407](https://github.com/open-chat-labs/open-chat/pull/9407))

### Changed

- Harden the message-classification job against API throttling: rate-limit and outage rejections no longer count towards the drop-after-3-attempts limit (queue residency is bounded at 24h instead), the API's Retry-After is honoured, error bodies are logged so throttle and quota failures are distinguishable, and batches are token-capped and paced to stay under the moderation model's tokens-per-minute limit while a deep queue drains ([#9176](https://github.com/open-chat-labs/open-chat/pull/9176))
- Encode the index of a user within their canister into `UserId`, so that a canister can hold many users ([#9259](https://github.com/open-chat-labs/open-chat/pull/9259))
- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))
- Pass the target `user_id` in calls to User canisters ([#9401](https://github.com/open-chat-labs/open-chat/pull/9401))

### Fixed

- Include MultiUser canisters in the cycles top up paths, so they can report a low balance and are picked up by the weekly balance sweep ([#9311](https://github.com/open-chat-labs/open-chat/pull/9311))
- Include Group and Community canisters in the weekly cycles balance sweep - they were queued up but never selected, so the sweep silently skipped them ([#9313](https://github.com/open-chat-labs/open-chat/pull/9313))
- Key the daily puzzle entry fee and solve reward on the puzzle number alone (`{number}:entry`, `{number}:solve`), so a `regenerate_today` - with the same game or another - is a free restart for anyone mid-game and pays a day's reward once; hint keys still name the game and step ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))
- Check `daily_puzzle_hint` mistakes against the puzzle's `solution_pairs` rather than indexing the solution bytes by hint key, which was wrong for games whose keys are edges (bridges, loopy); a filled key the puzzle does not have is a mistake, and a puzzle pushed without pairs still indexes the bytes ([#9345](https://github.com/open-chat-labs/open-chat/pull/9345))

## [[2.0.2033](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2033-local_user_index)] - 2026-08-20

### Added

- Add the media scan job log plus worker-facing `media_scan_jobs` and `submit_media_scan_verdicts` endpoints, gated on the media scan config set by the user_index ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))
- Detect a stalled media scan pipeline (jobs queued but no verdicts arriving) and raise it in the internal moderation channel via the user_index, with an all-clear on recovery ([#9161](https://github.com/open-chat-labs/open-chat/pull/9161))

### Changed

- Never send message media to the OpenAI moderation API - classification is text-only ([#9149](https://github.com/open-chat-labs/open-chat/issues/9149))

### Fixed

- Fix detection of when to retry c2c calls ([#9106](https://github.com/open-chat-labs/open-chat/pull/9106))

## [[2.0.2008](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2008-local_user_index)] - 2026-08-06

### Added

- Moderation-referral config: categories scoring above the configured threshold are referred for human review via the owning chat canister ([#9119](https://github.com/open-chat-labs/open-chat/pull/9119))

## [[2.0.2000](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2000-local_user_index)] - 2026-07-22

### Added

- Forward `CommunityModerationFlagsChanged` events from group_index to communities ([#9088](https://github.com/open-chat-labs/open-chat/pull/9088))
- Forward `GroupModerationFlagsChanged` events from group_index to groups ([#9089](https://github.com/open-chat-labs/open-chat/pull/9089))
- Add `Translate` access token type for the translation proxy, issued to diamond members and platform moderators ([#9100](https://github.com/open-chat-labs/open-chat/pull/9100))

### Changed

- Classify public group and community messages via the OpenAI Moderation API, batching requests across all local canisters ([#9091](https://github.com/open-chat-labs/open-chat/pull/9091))
- Pass in `expected_claim_type` when verifying JWT claims ([#9102](https://github.com/open-chat-labs/open-chat/pull/9102))

### Fixed

- Drop pooled canisters the LocalUserIndex doesn't control instead of re-pooling them forever ([#9113](https://github.com/open-chat-labs/open-chat/pull/9113))

## [[2.0.1987](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1987-local_user_index)] - 2026-05-29

### Added

- Added `HistoryDeleted` chat event variant ([#8855](https://github.com/open-chat-labs/open-chat/pull/8855))
- Add `og_previews` field to messages for handling OpenGraph previews ([#9002](https://github.com/open-chat-labs/open-chat/pull/9002))
- Sync OpenAI API key from UserIndex ([#9021](https://github.com/open-chat-labs/open-chat/pull/9021))

### Changed

- Allow specifying which inner composite gate to check ([#8987](https://github.com/open-chat-labs/open-chat/pull/8987))
- Switch to pushing `OpenChatBotMessageV2` events ([#9026](https://github.com/open-chat-labs/open-chat/pull/9026))

## [[2.0.1948](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1948-local_user_index)] - 2026-01-14

### Added

- Add `bot_change_role` endpoint ([#8753](https://github.com/open-chat-labs/open-chat/pull/8753))
- Implement resetting PIN by providing proof of re-authentication ([#8754](https://github.com/open-chat-labs/open-chat/pull/8754))

### Changed

- Apply user re-authentication check when claiming prizes ([#8696](https://github.com/open-chat-labs/open-chat/pull/8696))
- Sync bot installation updates with `user_index` ([#8731](https://github.com/open-chat-labs/open-chat/pull/8731))
- When fetching updates prioritise chats with the latest activity ([#8739](https://github.com/open-chat-labs/open-chat/pull/8739))
- Remove `p256hd_key` from `SubscriptionRemoved` events ([#8746](https://github.com/open-chat-labs/open-chat/pull/8746))
- Remove old crypto token fields from metrics ([#8758](https://github.com/open-chat-labs/open-chat/pull/8758))
- Skip serializing fields from chat metrics where value is 0 ([#8760](https://github.com/open-chat-labs/open-chat/pull/8760))
- Skip serializing chat summary fields which are their default values ([#8769](https://github.com/open-chat-labs/open-chat/pull/8769))
- Skip serializing chat event fields which are their default values ([#8770](https://github.com/open-chat-labs/open-chat/pull/8770))
- Simplify handling of bot installation lifecycle events ([#8776](https://github.com/open-chat-labs/open-chat/pull/8776))
- Skip serializing chat details fields which are their default values ([#8778](https://github.com/open-chat-labs/open-chat/pull/8778))
- Use LUI timestamp for bot lifecycle events ([#8785](https://github.com/open-chat-labs/open-chat/pull/8785))

## [[2.0.1937](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1937-local_user_index)] - 2025-12-22

### Added

- Allow platform operators to block usernames via regex patterns ([#8719](https://github.com/open-chat-labs/open-chat/pull/8719))

### Changed

- Add optional `channel_id` to `bot_invite_user` ([#8724](https://github.com/open-chat-labs/open-chat/pull/8724))

## [[2.0.1934](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1934-local_user_index)] - 2025-12-05

### Changed

- Move `ic_root_key` to `Environment` trait ([#8701](https://github.com/open-chat-labs/open-chat/pull/8701))
- Pass in RNG seed in init args when creating Group/Community/User ([#8702](https://github.com/open-chat-labs/open-chat/pull/8702))
- Temporarily stop pushing BotUpdated events to User canisters ([#8715](https://github.com/open-chat-labs/open-chat/pull/8715))

### Removed

- Remove `c2c_diamond_membership_expiry_dates` endpoint ([#8691](https://github.com/open-chat-labs/open-chat/pull/8691))

## [[2.0.1922](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1922-local_user_index)] - 2025-11-26

### Changed

- Add `duration_ms` and `samples` to `AudioContent` ([#8669](https://github.com/open-chat-labs/open-chat/pull/8669))
- Use the endpoint as unique identifier for notification subscriptions ([#8670](https://github.com/open-chat-labs/open-chat/pull/8670))
- Use optional `email` on `register_user` as backup auth ([#8682](https://github.com/open-chat-labs/open-chat/pull/8682))

### Removed

- Remove ancient code that deleted empty and dormant accounts ([#8685](https://github.com/open-chat-labs/open-chat/pull/8685))

## [[2.0.1904](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1904-local_user_index)] - 2025-09-24

### Added

- Add claim_prize so that all criteria can be checked on the server ([#8613](https://github.com/open-chat-labs/open-chat/pull/8613))

## [[2.0.1902](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1902-local_user_index)] - 2025-09-12

### Changed

- Keep bot event subscriptions in sync ([#8600](https://github.com/open-chat-labs/open-chat/pull/8600))

## [[2.0.1897](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1897-local_user_index)] - 2025-09-11

### Fixed

- Fix User canister init args for new user creation ([#8606](https://github.com/open-chat-labs/open-chat/pull/8606))

## [[2.0.1896](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1896-local_user_index)] - 2025-09-11

### Fixed

- Don't trap for unsupported bot data encoding ([#8604](https://github.com/open-chat-labs/open-chat/pull/8604))

## [[2.0.1893](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1893-local_user_index)] - 2025-09-11

### Changed

- Send BotEventWrapper as HTTP body & signature as a header ([#8570](https://github.com/open-chat-labs/open-chat/pull/8570))
- Remove endpoint for manual bot event subscriptions ([#8594](https://github.com/open-chat-labs/open-chat/pull/8594))

## [[2.0.1879](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1879-local_user_index)] - 2025-08-27

### Changed

- Remove legacy group membership fields from backend ([#8508](https://github.com/open-chat-labs/open-chat/pull/8508))
- Post events to bots as JWTs ([#8514](https://github.com/open-chat-labs/open-chat/pull/8514))

### Fixed

- Fixed issues in FCM data which the local user index depends on ([#8535](https://github.com/open-chat-labs/open-chat/pull/8535))

## [[2.0.1872](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1872-local_user_index)] - 2025-08-20

### Changed

- Updated formatting for the native notifications pushed for group/community/channel events ([8485](https://github.com/open-chat-labs/open-chat/pull/8485))
- Added additional data to the notifications pushed to the native app ([8491](https://github.com/open-chat-labs/open-chat/pull/8491))
- Temporarily remove check that user has recently signed in ([#8497](https://github.com/open-chat-labs/open-chat/pull/8497))
- Support muting of @everyone notifications ([#8502](https://github.com/open-chat-labs/open-chat/pull/8502))

## [[2.0.1862](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1862-local_user_index)] - 2025-08-12

### Added

- Implement ability for platform operators to set cost of premium items ([#8458](https://github.com/open-chat-labs/open-chat/pull/8458))

### Changed

- Sync `total_chit_earned` to UserIndex ([#8434](https://github.com/open-chat-labs/open-chat/pull/8434))
- Send strongly typed notifications to LocalUserIndex ([#8444](https://github.com/open-chat-labs/open-chat/pull/8444))
- Remove candid versions of a few endpoints ([#8445](https://github.com/open-chat-labs/open-chat/pull/8445))
- Switch some endpoints over to using common response types ([#8447](https://github.com/open-chat-labs/open-chat/pull/8447))
- Switch more endpoints over to using common response types ([#8450](https://github.com/open-chat-labs/open-chat/pull/8450))
- Move signature verification to LocalUserIndex ([#8460](https://github.com/open-chat-labs/open-chat/pull/8460))
- Return error if attempting to pay for premium item in CHAT ([#8466](https://github.com/open-chat-labs/open-chat/pull/8466))

### Fixed

- Fix rare scenario where notification could be skipped incorrectly ([#8441](https://github.com/open-chat-labs/open-chat/pull/8441))
- Fix `chit_balance` being 0 in UserIndex ([#8461](https://github.com/open-chat-labs/open-chat/pull/8461))

## [[2.0.1854](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1854-local_user_index)] - 2025-08-05

### Fixed

- Maintain event ordering when retrying failed c2c calls ([#8429](https://github.com/open-chat-labs/open-chat/pull/8429))
- Invert the map of blocked users ([#8431](https://github.com/open-chat-labs/open-chat/pull/8431))

## [[2.0.1848](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1848-local_user_index)] - 2025-08-04

### Changed

- Maintain chit balance for all users ([#8422](https://github.com/open-chat-labs/open-chat/pull/8422))

## [[2.0.1844](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1844-local_user_index)] - 2025-07-29

### Changed

- `token:Cryptocurrency` -> `token_symbol:String` ([#8368](https://github.com/open-chat-labs/open-chat/pull/8368))
- Use full names for bot event notification fields ([#8389](https://github.com/open-chat-labs/open-chat/pull/8389))
- Add 'min_chit_earned' prize message criterion ([#8413](https://github.com/open-chat-labs/open-chat/pull/8413))

## [[2.0.1837](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1837-local_user_index)] - 2025-07-21

### Changed

- Increase max username length from 15 to 20 ([#8340](https://github.com/open-chat-labs/open-chat/pull/8340))
- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Add delay before retrying c2c call under certain error conditions ([#8355](https://github.com/open-chat-labs/open-chat/pull/8355))

## [[2.0.1832](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1832-local_user_index)] - 2025-07-11

### Fixed

- Add `serde(default)` to field which doesn't yet exist in User canisters ([#8333](https://github.com/open-chat-labs/open-chat/pull/8333))

## [[2.0.1831](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1831-local_user_index)] - 2025-07-11

### Changed

- When a bot invites a user also send an invitation ([#8320](https://github.com/open-chat-labs/open-chat/pull/8320))

### Fixed

- Skip deserializing FcmData until User canisters are upgraded ([#8331](https://github.com/open-chat-labs/open-chat/pull/8331))

## [[2.0.1827](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1827-local_user_index)] - 2025-07-09

### Added

- Introduce `Encrypted` message type ([8294](https://github.com/open-chat-labs/open-chat/pull/8294))
- Add timestamp to BotEventWrapper and MembersResult ([8300](https://github.com/open-chat-labs/open-chat/pull/8300))

### Changed

- Re-enabled fcm_data ([8298](https://github.com/open-chat-labs/open-chat/pull/8298))
- Deprecate `winners` field on prize messages ([#8302](https://github.com/open-chat-labs/open-chat/pull/8302))
- Handle deserializing FcmData from canisters on older versions ([#8313](https://github.com/open-chat-labs/open-chat/pull/8313))

### Removed

- Removed unused fields from BotChatEvent ([#8291](https://github.com/open-chat-labs/open-chat/pull/8291))
- Remove the now unused `group_and_community_summary_updates` ([#8311](https://github.com/open-chat-labs/open-chat/pull/8311))
- Remove the now unused `notifications_v2` ([#8312](https://github.com/open-chat-labs/open-chat/pull/8312))

### Fixed

- Fix proposal vote updates not propagating to frontend ([#8310](https://github.com/open-chat-labs/open-chat/pull/8310))

## [[2.0.1822](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1822-local_user_index)] - 2025-07-03

### Changed

- Introduce and backdate MemberJoined/Left events ([#8280](https://github.com/open-chat-labs/open-chat/pull/8280))

## [[2.0.1818](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1818-local_user_index)] - 2025-07-02

### Added

- Implement getting proposal tallies for a batch of chats in a single query ([#8275](https://github.com/open-chat-labs/open-chat/pull/8275))

### Changed

- Use MessagePack to serialize upgrade args for Users/Group/Communities ([#8269](https://github.com/open-chat-labs/open-chat/pull/8269))

## [[2.0.1813](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1813-local_user_index)] - 2025-07-01

### Changed

- Push full chat events to subscribed bots ([#8264](https://github.com/open-chat-labs/open-chat/pull/8264))

### Fixed

- Work around fcm_data issue ([#8272](https://github.com/open-chat-labs/open-chat/pull/8272))

## [[2.0.1809](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1809-local_user_index)] - 2025-06-27

### Changed

- Introduce and backdate a ChannelCreated event ([#8234](https://github.com/open-chat-labs/open-chat/pull/8234))

## [[2.0.1802](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1802-local_user_index)] - 2025-06-26

### Added

- Add `bot_community_events` endpoint ([#8194](https://github.com/open-chat-labs/open-chat/pull/8194))
- Add `bot_remove_user` endpoint ([#8217](https://github.com/open-chat-labs/open-chat/pull/8217))
- Add `bot_invite_users` endpoint ([#8218](https://github.com/open-chat-labs/open-chat/pull/8218))
- Add `bot_members` endpoint ([#8225](https://github.com/open-chat-labs/open-chat/pull/8225))

### Changed

- Serialize bot notifications in LUI not pusher ([#8169](https://github.com/open-chat-labs/open-chat/pull/8169))
- Use MessagePack to serialize Group/Community `init` args ([#8183](https://github.com/open-chat-labs/open-chat/pull/8183))
- Changed how the notification recipients are filtered to include those with available Firebase tokens ([8229](https://github.com/open-chat-labs/open-chat/pull/8229))

### Removed

- Remove `gate` which is superseded by `gate_config` ([#8186](https://github.com/open-chat-labs/open-chat/pull/8186))

## [[2.0.1794](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1794-local_user_index)] - 2025-06-13

### Added

- Add `bot_community_summary` endpoint ([#8135](https://github.com/open-chat-labs/open-chat/pull/8135))

### Changed

- Add optional thread to args of `bot_chat_events` ([#8128](https://github.com/open-chat-labs/open-chat/pull/8128))
- Remove bot API Keys ([#8131](https://github.com/open-chat-labs/open-chat/pull/8131))
- Remove _v2 suffix from bot_\* endpoints ([#8139](https://github.com/open-chat-labs/open-chat/pull/8139))
- Support bot making inline replies ([#8146](https://github.com/open-chat-labs/open-chat/pull/8146))
- Return newly created channel Ids after creating community ([#8156](https://github.com/open-chat-labs/open-chat/pull/8156))
- Add `initiated_by` to bot event notifications ([#8160](https://github.com/open-chat-labs/open-chat/pull/8160))
- Push a (lifecycle) registered event to bots ([#8163](https://github.com/open-chat-labs/open-chat/pull/8163))

### Fixed

- Add missing decoding for community read permissions ([#8141](https://github.com/open-chat-labs/open-chat/pull/8141))
- Update default subscriptions when bot is updated ([#8155](https://github.com/open-chat-labs/open-chat/pull/8155))

## [[2.0.1779](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1779-local_user_index)] - 2025-06-06

### Changed

- Remove all references to Notifications canisters ([#8087](https://github.com/open-chat-labs/open-chat/pull/8087))
- Remove `correlation_id` ([#8097](https://github.com/open-chat-labs/open-chat/pull/8097))

### Removed

- Remove unused `report_message_v2` ([#8110](https://github.com/open-chat-labs/open-chat/pull/8110))

### Fixed

- Fix `bot_chat_events` for direct chats ([#8096](https://github.com/open-chat-labs/open-chat/pull/8096))

## [[2.0.1778](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1778-local_user_index)] - 2025-06-02

### Changed

- Add `bot_chat_summary` including direct chat support ([#8076](https://github.com/open-chat-labs/open-chat/pull/8076))

## [[2.0.1769](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1769-local_user_index)] - 2025-05-29

### Changed

- Remove all references to LocalGroupIndexes ([#8057](https://github.com/open-chat-labs/open-chat/pull/8057))
- Add `timestamp` to `group_and_community_summary_updates_v2` responses ([#8062](https://github.com/open-chat-labs/open-chat/pull/8062))

## [[2.0.1762](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1762-local_user_index)] - 2025-05-28

### Added

- Implement improved method of getting chat summary updates ([#8016](https://github.com/open-chat-labs/open-chat/pull/8016))

### Fixed

- Include `remove_notifications` in `inspect_message` ([#8030](https://github.com/open-chat-labs/open-chat/pull/8030))

## [[2.0.1754](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1754-local_user_index)] - 2025-05-21

### Added

- Support serving notifications from LocalUserIndexes ([#7968](https://github.com/open-chat-labs/open-chat/pull/7968))
- Implement handling events from Groups and Communities ([#7971](https://github.com/open-chat-labs/open-chat/pull/7971))
- Implement handling events and notifications from User canisters ([#7972](https://github.com/open-chat-labs/open-chat/pull/7972))
- Add `bot_chat_details_c2c_v2` and `bot_chat_events_c2c_v2` ([#7988](https://github.com/open-chat-labs/open-chat/pull/7988))

### Changed

- Store blocked user mappings in LocalUserIndexes ([#7960](https://github.com/open-chat-labs/open-chat/pull/7960))
- Store notification subscriptions in LocalUserIndexes ([#7967](https://github.com/open-chat-labs/open-chat/pull/7967))
- Support autonomous bots without API keys ([#7985](https://github.com/open-chat-labs/open-chat/pull/7985))
- Increase scope of `bot_subscribe_to_events` ([#7996](https://github.com/open-chat-labs/open-chat/pull/7996))
- Allow bot to specify data encoding format ([#8004](https://github.com/open-chat-labs/open-chat/pull/8004))
- Include the api_gateway with bot notifications ([#8005](https://github.com/open-chat-labs/open-chat/pull/8005))

### Fixed

- Fix ordering of blocked user map ([#8003](https://github.com/open-chat-labs/open-chat/pull/8003))

## [[2.0.1748](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1748-local_user_index)] - 2025-05-13

### Changed

- Store `notifications_index_canister_id` within LocalUserIndexes ([#7947](https://github.com/open-chat-labs/open-chat/pull/7947))
- Store bot endpoints in LocalUserIndexes ([#7949](https://github.com/open-chat-labs/open-chat/pull/7949))
- Add `started` and `joined_by_current_user` to video call details in summary responses ([#7950](https://github.com/open-chat-labs/open-chat/pull/7950))
- Add more details to `video_call_in_progress` responses ([#7954](https://github.com/open-chat-labs/open-chat/pull/7954))

## [[2.0.1739](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1739-local_user_index)] - 2025-05-09

### Added

- Support bots deleting messages ([#7941](https://github.com/open-chat-labs/open-chat/pull/7941))
- Support bots adding reactions ([#7944](https://github.com/open-chat-labs/open-chat/pull/7944))

### Fixed

- Allow local Groups and Communities to request cycles + push events ([#7940](https://github.com/open-chat-labs/open-chat/pull/7940))

## [[2.0.1731](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1731-local_user_index)] - 2025-05-08

### Fixed

- Fix pushing events to Group/Community canisters ([#7921](https://github.com/open-chat-labs/open-chat/pull/7921))

## [[2.0.1728](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1728-local_user_index)] - 2025-05-07

### Added

- Enable notifying groups/communities of deleted users ([#7869](https://github.com/open-chat-labs/open-chat/pull/7869))
- Sync Group and Community data from LocalGroupIndex ([#7878](https://github.com/open-chat-labs/open-chat/pull/7878))
- Support creating/deleting/upgrading groups and communities ([#7880](https://github.com/open-chat-labs/open-chat/pull/7880))
- Add missing endpoints to support upgrading Groups/Communities ([#7906](https://github.com/open-chat-labs/open-chat/pull/7906))
- Support relaying GroupIndex events to Groups/Communities ([#7913](https://github.com/open-chat-labs/open-chat/pull/7913))

### Changed

- Store LocalGroupIndex canisterId in each LocalUserIndex ([#7868](https://github.com/open-chat-labs/open-chat/pull/7868))
- Migrate pending canisters in canister pool to LocalUserIndex ([#7883](https://github.com/open-chat-labs/open-chat/pull/7883))
- Clear chunk store once all pending upgrades are completed ([#7915](https://github.com/open-chat-labs/open-chat/pull/7915))

## [[2.0.1713](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1713-local_user_index)] - 2025-04-23

### Added

- Notify Groups/Communities when user deleted (currently disabled) ([#7781](https://github.com/open-chat-labs/open-chat/pull/7781))
- Allow bots to subscribe to chat events using ApiKeys ([#7836](https://github.com/open-chat-labs/open-chat/pull/7836))

### Changed

- Increase timeout of bounded-wait calls to 5 minutes ([#7730](https://github.com/open-chat-labs/open-chat/pull/7730))
- Include more details in failed c2c call errors ([#7749](https://github.com/open-chat-labs/open-chat/pull/7749))

## [[2.0.1678](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1678-local_user_index)] - 2025-04-02

### Changed

- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Support passing common state to timer job batches ([#7705](https://github.com/open-chat-labs/open-chat/pull/7705))

## [[2.0.1661](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1661-local_user_index)] - 2025-03-21

### Added

- Introduce standardised error codes ([#7599](https://github.com/open-chat-labs/open-chat/pull/7599))
- Support only upgrading users who have been active since a chosen date ([#7642](https://github.com/open-chat-labs/open-chat/pull/7642))

### Changed

- Remove the `Cryptocurrency` type from public APIs (part 2) ([#7592](https://github.com/open-chat-labs/open-chat/pull/7592))
- Support bot `direct message` scenario ([#7607](https://github.com/open-chat-labs/open-chat/pull/7607))
- Parallelise uploading wasm chunks ([#7643](https://github.com/open-chat-labs/open-chat/pull/7643))

### Removed

- Remove the old `access_token` endpoint ([#7602](https://github.com/open-chat-labs/open-chat/pull/7602))

## [[2.0.1641](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1641-local_user_index)] - 2025-03-12

### Added

- Add `DateTime` bot command parameter ([#7496](https://github.com/open-chat-labs/open-chat/pull/7496))
- Add `bot_chat_details` ([#7499](https://github.com/open-chat-labs/open-chat/pull/7499))
- Add c2c endpoints for canister bots read actions ([#7514](https://github.com/open-chat-labs/open-chat/pull/7514))
- Add `versions` to upgrade filter to filter canisters to upgrade by version ([#7531](https://github.com/open-chat-labs/open-chat/pull/7531))

### Changed

- Limit message content types from `bot_chat_events` ([#7509](https://github.com/open-chat-labs/open-chat/pull/7509))
- Remove the `Cryptocurrency` type from public APIs (part 1) ([#7510](https://github.com/open-chat-labs/open-chat/pull/7510))
- Always encode `BotPermission`s as `u32`s ([#7519](https://github.com/open-chat-labs/open-chat/pull/7519))
- Switch to using bounded-wait calls for idempotent c2c calls ([#7528](https://github.com/open-chat-labs/open-chat/pull/7528))
- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))
- Use `unbounded_wait` when installing canisters ([#7558](https://github.com/open-chat-labs/open-chat/pull/7558))

## [[2.0.1610](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1610-local_user_index)] - 2025-02-28

### Added

- Support `sync_api_key` cmd + min required cmd role ([#7439](https://github.com/open-chat-labs/open-chat/pull/7439))
- Introduce `IdempotencyChecker` in preparation for using best-effort calls ([#7457](https://github.com/open-chat-labs/open-chat/pull/7457))
- Introduce new idempotent endpoints for C2C calls ([#7492](https://github.com/open-chat-labs/open-chat/pull/7492))

### Changed

- Return `EncodedPermissions` in bot command JWTs ([#7462](https://github.com/open-chat-labs/open-chat/pull/7462))
- Relay `SetMaxStreak` events to UserIndex ([#7488](https://github.com/open-chat-labs/open-chat/pull/7488))

## [[2.0.1600](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1600-local_user_index)] - 2025-02-06

### Added

- Add `bot_create_channel` endpoint ([#7354](https://github.com/open-chat-labs/open-chat/pull/7354))
- Add `bot_delete_channel` endpoint ([#7359](https://github.com/open-chat-labs/open-chat/pull/7359))

### Changed

- Restructure to handle autonomous bots ([#7318](https://github.com/open-chat-labs/open-chat/pull/7318))
- Sync blocked users to UserIndex ([#7333](https://github.com/open-chat-labs/open-chat/pull/7333))
- Expose each bot action as a separate endpoint ([#7345](https://github.com/open-chat-labs/open-chat/pull/7345))
- Return requested permissions in bot access tokens ([#7366](https://github.com/open-chat-labs/open-chat/pull/7366))
- Allow bots to execute actions using JSON ([#7367](https://github.com/open-chat-labs/open-chat/pull/7367))
- Allow bots to execute actions using msgpack ([#7371](https://github.com/open-chat-labs/open-chat/pull/7371))

### Fixed

- Avoid retrying c2c call if recipient canister is uninstalled ([#7302](https://github.com/open-chat-labs/open-chat/pull/7302))

## [[2.0.1583](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1583-local_user_index)] - 2025-01-24

### Added

- Sync bot installation with UserIndex ([#7291](https://github.com/open-chat-labs/open-chat/pull/7291))

### Changed

- Bump user limit to 300k ([#7270](https://github.com/open-chat-labs/open-chat/pull/7270))
- Expose most recently upgraded canisters in metrics ([#7283](https://github.com/open-chat-labs/open-chat/pull/7283))
- Introduce new `Integer` bot parameter type ([#7296](https://github.com/open-chat-labs/open-chat/pull/7296))

### Fixed

- Return `message_id` as a `String` in bot command access tokens ([#7282](https://github.com/open-chat-labs/open-chat/pull/7282))

## [[2.0.1575](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1575-local_user_index)] - 2025-01-21

### Changed

- Reduce message Ids to 64 bits down from 128 bits ([#7232](https://github.com/open-chat-labs/open-chat/pull/7232))
- Reduce channel Ids to 32 bits down from 128 bits ([#7233](https://github.com/open-chat-labs/open-chat/pull/7233))
- Verified flag added to group/community summary updates ([#7240](https://github.com/open-chat-labs/open-chat/pull/7240))
- Sync platform moderators/operators to LocalUserIndexes ([#7248](https://github.com/open-chat-labs/open-chat/pull/7248))
- Support updating bot principal but not name ([#7253](https://github.com/open-chat-labs/open-chat/pull/7253))
- Handle `RemoveBot` event ([#7254](https://github.com/open-chat-labs/open-chat/pull/7254))

## [[2.0.1567](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1567-local_user_index)] - 2025-01-14

### Changed

- Use typed command in `BotCommandClaims` ([#7113](https://github.com/open-chat-labs/open-chat/pull/7113))
- Add optional `placeholder` field to `SlashCommandSchema` ([#7172](https://github.com/open-chat-labs/open-chat/pull/7172))
- Introduce `StableMemoryMap` trait to simplify storing in stable memory ([#7176](https://github.com/open-chat-labs/open-chat/pull/7176))
- Sync platform operators to LocalUserIndexes ([#7210](https://github.com/open-chat-labs/open-chat/pull/7210))
- Withdraw from ICPSwap via LocalUserIndex so authentication happens first ([#7217](https://github.com/open-chat-labs/open-chat/pull/7217))
- Use macro to create grouped timer job types ([#7224](https://github.com/open-chat-labs/open-chat/pull/7224))

## [[2.0.1547](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1547-local_user_index)] - 2025-01-06

### Changed

- Change bot cmd number param values from u16 to f64 ([#7095](https://github.com/open-chat-labs/open-chat/pull/7095))
- Rename access token `parameters` to `command_args` ([#7104](https://github.com/open-chat-labs/open-chat/pull/7104))
- Use `StringChat` in `BotCommandClaims` ([#7133](https://github.com/open-chat-labs/open-chat/pull/7133))
- Handle bot name/definition update ([#7135](https://github.com/open-chat-labs/open-chat/pull/7135))

### Fixed

- Fix unit of claims expiry ([#7106](https://github.com/open-chat-labs/open-chat/pull/7106))
- Sync full user details to new LocalUserIndexes ([#7153](https://github.com/open-chat-labs/open-chat/pull/7153))

## [[2.0.1530](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1530-local_user_index)] - 2024-12-19

### Added

- Implement streak insurance ([#7036](https://github.com/open-chat-labs/open-chat/pull/7036))

### Changed

- Rename fields in access token & c2c_handle_bot_action::Args ([#7060](https://github.com/open-chat-labs/open-chat/pull/7060))
- Handle installing large wasms onto new subnets ([#7078](https://github.com/open-chat-labs/open-chat/pull/7078))

### Removed

- Remove bot thread permissions ([#7071](https://github.com/open-chat-labs/open-chat/pull/7071))

## [[2.0.1513](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1513-local_user_index)] - 2024-12-13

### Added

- Expose the cycles top-ups of User canisters ([#7053](https://github.com/open-chat-labs/open-chat/pull/7053))

### Changed

- Set the derivation origin when checking verifiable credentials ([#6703](https://github.com/open-chat-labs/open-chat/pull/6703))
- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))
- Use `summary` instead of `c2c_summary` so that `c2c_summary` can be removed ([#6988](https://github.com/open-chat-labs/open-chat/pull/6988))
- Ensure bot has permission to execute given action ([#7014](https://github.com/open-chat-labs/open-chat/pull/7014))
- Switch to using `PrincipalToStableMemoryMap` ([#7023](https://github.com/open-chat-labs/open-chat/pull/7023))
- Make `MessageId` comparisons use their 64bit representation ([#7030](https://github.com/open-chat-labs/open-chat/pull/7030))
- Notify CHIT updates via LocalUserIndex ([#7033](https://github.com/open-chat-labs/open-chat/pull/7033))
- Include the total cycles topped up ([#7056](https://github.com/open-chat-labs/open-chat/pull/7056))

### Fixed

- Fixes to `access_token` and `execute_bot_command` ([#7031](https://github.com/open-chat-labs/open-chat/pull/7031))

## [[2.0.1495](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1495-local_user_index)] - 2024-12-04

### Added

- Added `execute_bot_command` endpoint and bot registry ([#6944](https://github.com/open-chat-labs/open-chat/pull/6944))

### Changed

- Add chat + command text to bot command claims ([#6929](https://github.com/open-chat-labs/open-chat/pull/6929))
- Enable job to check User canister cycles balances ([#6959](https://github.com/open-chat-labs/open-chat/pull/6959))
- Re-notify User canister after attempting to join if already in channel ([#6964](https://github.com/open-chat-labs/open-chat/pull/6964))

## [[2.0.1481](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1481-local_user_index)] - 2024-11-29

### Changed

- Make `ChannelId` comparisons use their 32bit representation ([#6885](https://github.com/open-chat-labs/open-chat/pull/6885))
- Add `any_missed_updates` to summary updates responses ([#6907](https://github.com/open-chat-labs/open-chat/pull/6907))

## [[2.0.1463](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1463-local_user_index)] - 2024-11-21

### Changed

- Avoid pushing events to bot users ([#6846](https://github.com/open-chat-labs/open-chat/pull/6846))
- Simplify `inspect_message` ([#6847](https://github.com/open-chat-labs/open-chat/pull/6847))
- Add the full command details when requesting a bot access token ([#6861](https://github.com/open-chat-labs/open-chat/pull/6861))
- Stop upgrade job if concurrency set to 0 ([#6863](https://github.com/open-chat-labs/open-chat/pull/6863))

### Removed

- Remove all code to migrate events to stable memory ([#6858](https://github.com/open-chat-labs/open-chat/pull/6858))

## [[2.0.1460](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1460-local_user_index)] - 2024-11-18

### Changed

- Pass in `bot_api_gateway` when installing User canisters ([#6842](https://github.com/open-chat-labs/open-chat/pull/6842))
- Revert User canister cycles top-ups back to 0.2T ([#6843](https://github.com/open-chat-labs/open-chat/pull/6843))

## [[2.0.1458](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1458-local_user_index)] - 2024-11-18

### Changed

- Modify upgrade job to top up, then migrate events, then upgrade ([#6834](https://github.com/open-chat-labs/open-chat/pull/6834))

## [[2.0.1457](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1457-local_user_index)] - 2024-11-17

### Changed

- Add `BotApiCanister` to the canister state ([#6828](https://github.com/open-chat-labs/open-chat/pull/6828))
- Add the `BotCommand` access token type ([#6830](https://github.com/open-chat-labs/open-chat/pull/6830))
- Disable job to top up canisters until we have more cycles ([#6833](https://github.com/open-chat-labs/open-chat/pull/6833))

## [[2.0.1454](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1454-local_user_index)] - 2024-11-14

### Changed

- Top up canisters which have fewer than `MIN_CYCLES_BALANCE` cycles ([#6819](https://github.com/open-chat-labs/open-chat/pull/6819))
- Reduce top up amount to 0.02T ([#6821](https://github.com/open-chat-labs/open-chat/pull/6821))

## [[2.0.1447](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1447-local_user_index)] - 2024-11-13

### Changed

- Skip check for canisters that have been topped up in the last 10 days ([#6802](https://github.com/open-chat-labs/open-chat/pull/6802))

### Fixed

- Fix calculation to determine if a canister needs a cycles top up ([#6799](https://github.com/open-chat-labs/open-chat/pull/6799))

## [[2.0.1444](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1444-local_user_index)] - 2024-11-12

### Added

- Add job to check cycles balances of child canisters every week ([#6796](https://github.com/open-chat-labs/open-chat/pull/6796))

## [[2.0.1441](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1441-local_user_index)] - 2024-11-12

### Changed

- Update the canister creation fee to 0.5T ([#6789](https://github.com/open-chat-labs/open-chat/pull/6789))

## [[2.0.1439](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1439-local_user_index)] - 2024-11-11

### Changed

- Continue creating canisters after delay if cycles balance too low ([#6783](https://github.com/open-chat-labs/open-chat/pull/6783))
- Top up User canisters if detected to be out of cycles ([#6785](https://github.com/open-chat-labs/open-chat/pull/6785))

## [[2.0.1437](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1437-local_user_index)] - 2024-11-11

### Changed

- Increase the max cycles required during upgrades ([#6725](https://github.com/open-chat-labs/open-chat/pull/6725))
- Increase size of cycles top-ups ([#6727](https://github.com/open-chat-labs/open-chat/pull/6727))
- Expose which canisters are pending migration to stable memory in metrics ([#6742](https://github.com/open-chat-labs/open-chat/pull/6742))
- Add more canisters to the pools before fee increases ([#6777](https://github.com/open-chat-labs/open-chat/pull/6777))

## [[2.0.1422](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1422-local_user_index)] - 2024-11-05

### Added

- Trigger migrating User events to stable memory using canister timer job ([#6671](https://github.com/open-chat-labs/open-chat/pull/6671))

### Changed

- Expose `bot_user_count` and `oc_controlled_bots` in metrics ([#6709](https://github.com/open-chat-labs/open-chat/pull/6709))
- Temporarily disable job to trigger migrating events to stable memory ([#6721](https://github.com/open-chat-labs/open-chat/pull/6721))

## [[2.0.1411](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1411-local_user_index)] - 2024-10-24

### Added

- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))
- Add more achievements ([#6631](https://github.com/open-chat-labs/open-chat/pull/6631))
- Expose count of User canisters per build version ([#6659](https://github.com/open-chat-labs/open-chat/pull/6659))

### Changed

- Maintain set of which canisters have not yet migrated all events to stable memory ([#6603](https://github.com/open-chat-labs/open-chat/pull/6603))

### Removed

- Remove `is_bot` which has been supplanted by `user_type` ([#6650](https://github.com/open-chat-labs/open-chat/pull/6650))

### Fixed

- Determine whether c2c call should be retried based on response error ([#6640](https://github.com/open-chat-labs/open-chat/pull/6640))

## [[2.0.1379](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1379-local_user_index)] - 2024-10-10

### Added

- Add support for expiring access gates ([#6401](https://github.com/open-chat-labs/open-chat/pull/6401))

### Changed

- Implement `GroupedTimerJobQueue` and use it for pushing user events ([#6528](https://github.com/open-chat-labs/open-chat/pull/6528))

## [[2.0.1372](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1372-local_user_index)] - 2024-10-07

### Changed

- Add `CanisterWasmBytes` to reduce duplication ([#6480](https://github.com/open-chat-labs/open-chat/pull/6480))
- Clear wasm chunks once new wasm version has been set ([#6524](https://github.com/open-chat-labs/open-chat/pull/6524))

### Removed

- Remove `push_events_v2` which is no longer used ([#6502](https://github.com/open-chat-labs/open-chat/pull/6502))

## [[2.0.1362](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1362-local_user_index)] - 2024-09-30

### Added

- Support upgrading to large wasms by uploading in chunks ([#6453](https://github.com/open-chat-labs/open-chat/pull/6453))

### Changed

- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Simplify prize winner messages to reduce size (part 1) ([#6449](https://github.com/open-chat-labs/open-chat/pull/6449))
- Add serde default attribute in preparation for skipping serialization if default ([#6475](https://github.com/open-chat-labs/open-chat/pull/6475))

### Removed

- Remove the unused `use_for_new_canisters` field from upgrade args ([#6452](https://github.com/open-chat-labs/open-chat/pull/6452))

## [[2.0.1353](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1353-local_user_index)] - 2024-09-20

### Changed

- Add `winner_count` to prizes enabling us to stop sending all winners ([#6426](https://github.com/open-chat-labs/open-chat/pull/6426))

## [[2.0.1342](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1342-local_user_index)] - 2024-09-10

### Changed

- Allow video calls started by diamond members to last 2 hours ([#6356](https://github.com/open-chat-labs/open-chat/pull/6356))
- Allow paging failed user events ([#6360](https://github.com/open-chat-labs/open-chat/pull/6360))
- Add `community_canister_timestamp` to `UserJoinedCommunityOrChannel` events ([#6361](https://github.com/open-chat-labs/open-chat/pull/6361))

## [[2.0.1339](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1339-local_user_index)] - 2024-09-10

### Fixed

- Don't push events directly to users on other subnets ([#6355](https://github.com/open-chat-labs/open-chat/pull/6355))

## [[2.0.1338](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1338-local_user_index)] - 2024-09-10

### Added

- Expose MessagePack versions of LocalUserIndex APIs ([#6318](https://github.com/open-chat-labs/open-chat/pull/6318))

### Changed

- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))
- Support community referrals ([#6317](https://github.com/open-chat-labs/open-chat/pull/6317))

## [[2.0.1310](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1310-local_user_index)] - 2024-08-29

### Changed

- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

### Fixed

- Fix referrals sometimes not being recorded ([#6290](https://github.com/open-chat-labs/open-chat/pull/6290))

## [[2.0.1299](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1299-local_user_index)] - 2024-08-20

### Changed

- Add OC dev team controller to 2 uninstalled canisters to recover funds ([#6247](https://github.com/open-chat-labs/open-chat/pull/6247))
- Ensure referrer is known by user canister ([#6250](https://github.com/open-chat-labs/open-chat/pull/6250))

## [[2.0.1288](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1288-local_user_index)] - 2024-08-13

### Added

- Add `external_url` property to channel ([#6226](https://github.com/open-chat-labs/open-chat/pull/6226))

## [[2.0.1281](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1281-local_user_index)] - 2024-08-02

### Changed

- Remove canister which holds some tokens from the canister pool ([#6188](https://github.com/open-chat-labs/open-chat/pull/6188))

## [[2.0.1278](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1278-local_user_index)] - 2024-08-01

### Fixed

- Store unique person proof if submitted to LocalUserIndex ([#6174](https://github.com/open-chat-labs/open-chat/pull/6174))

## [[2.0.1277](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1277-local_user_index)] - 2024-08-01

### Fixed

- Fix submitting unique person proof via LocalUserIndex ([#6168](https://github.com/open-chat-labs/open-chat/pull/6168))
- Use correct principal when verifying credentials ([#6170](https://github.com/open-chat-labs/open-chat/pull/6170))
- Fix incorrect canister Id being used in place of Internet Identity canister Id ([#6171](https://github.com/open-chat-labs/open-chat/pull/6171))

## [[2.0.1274](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1274-local_user_index)] - 2024-07-31

### Changed

- Configure message visibility to non-members of public channels/groups ([#6152](https://github.com/open-chat-labs/open-chat/pull/6152))

## [[2.0.1268](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1268-local_user_index)] - 2024-07-30

### Changed

- Push unique person proofs to user canisters ([#6144](https://github.com/open-chat-labs/open-chat/pull/6144))

## [[2.0.1267](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1267-local_user_index)] - 2024-07-29

### Changed

- Remove canister holding some ckBTC from canister pool ([#6137](https://github.com/open-chat-labs/open-chat/pull/6137))

## [[2.0.1257](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1257-local_user_index)] - 2024-07-26

### Added

- Add `is_oc_controlled_bot` to `GlobalUser` ([#6115](https://github.com/open-chat-labs/open-chat/pull/6115))

### Changed

- Use `UserType` rather than `is_bot` and `is_oc_controlled_bot` ([#6116](https://github.com/open-chat-labs/open-chat/pull/6116))

### Removed

- Remove `Invited` gate ([#6112](https://github.com/open-chat-labs/open-chat/pull/6112))

## [[2.0.1256](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1256-local_user_index)] - 2024-07-25

### Added

- Support submitting proof of uniqueness to LocalUserIndex ([#6068](https://github.com/open-chat-labs/open-chat/pull/6068))
- Support submitting proof of diamond membership to LocalUserIndex ([#6084](https://github.com/open-chat-labs/open-chat/pull/6084))
- Add `Locked` gate ([#6095](https://github.com/open-chat-labs/open-chat/pull/6095))
- Add `Invited` gate ([#6106](https://github.com/open-chat-labs/open-chat/pull/6106))

### Changed

- Clear old data from the failed upgrades log ([#6062](https://github.com/open-chat-labs/open-chat/pull/6062))
- Use `P256KeyPair` rather than just storing the secret key bytes ([#6083](https://github.com/open-chat-labs/open-chat/pull/6083))

### Removed

- Remove a load of unused code ([#6066](https://github.com/open-chat-labs/open-chat/pull/6066))

## [[2.0.1247](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1247-local_user_index)] - 2024-07-18

### Changed

- Expire old BTC Miami referral codes ([#6053](https://github.com/open-chat-labs/open-chat/pull/6053))

## [[2.0.1241](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1241-local_user_index)] - 2024-07-17

### Added

- Support gates with multiple verifiable credentials ([#6029](https://github.com/open-chat-labs/open-chat/pull/6029))
- Reuse canisters of deleted empty and dormant users ([#6046](https://github.com/open-chat-labs/open-chat/pull/6046))

### Changed

- Store `unique_person_proof` in User canisters ([#6029](https://github.com/open-chat-labs/open-chat/pull/6029))
- Reuse existing uninstalled user canisters ([#6047](https://github.com/open-chat-labs/open-chat/pull/6047))

### Removed

- Remove deprecated `ChitEarned` event ([#6041](https://github.com/open-chat-labs/open-chat/pull/6041))

## [[2.0.1236](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1236-local_user_index)] - 2024-07-11

### Changed

- Added lots more achievements to enum ([#6020](https://github.com/open-chat-labs/open-chat/pull/6020))

### Fixed

- Fix `delete_users` job from stopping prematurely ([#6028](https://github.com/open-chat-labs/open-chat/pull/6028))

## [[2.0.1229](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1229-local_user_index)] - 2024-07-08

### Added

- Add `LifetimeDiamondMembership` access gate ([#5986](https://github.com/open-chat-labs/open-chat/pull/5986))
- Support composite access gates ([#5988](https://github.com/open-chat-labs/open-chat/pull/5988))
- Add `UniquePerson` access gate ([#5993](https://github.com/open-chat-labs/open-chat/pull/5993))

### Changed

- In `ChitEarnedReason::Achievement` replaced `String` with `Achievement` ([#5962](https://github.com/open-chat-labs/open-chat/pull/5962))
- Delete user accounts that are empty and dormant ([#5985](https://github.com/open-chat-labs/open-chat/pull/5985))

## [[2.0.1198](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1198-local_user_index)] - 2024-06-07

### Changed

- Increase user limit from 150,000 to 200,000 ([#5916](https://github.com/open-chat-labs/open-chat/pull/5916))

## [[2.0.1187](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1187-local_user_index)] - 2024-06-04

### Changed

- Add `credential_name` to verified credential access gates ([#5853](https://github.com/open-chat-labs/open-chat/pull/5853))
- Detect canisters that need cycles topped up when pushing events ([#5891](https://github.com/open-chat-labs/open-chat/pull/5891))

## [[2.0.1179](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1179-local_user_index)] - 2024-05-23

### Added

- Allow users to delete their accounts ([#5775](https://github.com/open-chat-labs/open-chat/pull/5775))
- New user event `ChitEarned` ([#5817](https://github.com/open-chat-labs/open-chat/pull/5817))
- Implement validation of verified credential gates ([#5825](https://github.com/open-chat-labs/open-chat/pull/5825))
- Add `ChitEarnedReason::MemeContestWinner` ([#5842](https://github.com/open-chat-labs/open-chat/pull/5842))

## [[2.0.1162](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1162-local_user_index)] - 2024-05-02

### Changed

- Ensure all new users register via the Identity canister ([#5748](https://github.com/open-chat-labs/open-chat/pull/5748))

## [[2.0.1145](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1145-local_user_index)] - 2024-04-23

### Changed

- Add `block_level_markdown` flag to messages ([#5680](https://github.com/open-chat-labs/open-chat/pull/5680))
- Update `event_store` packages to v0.1.0 ([#5715](https://github.com/open-chat-labs/open-chat/pull/5715))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))

## [[2.0.1137](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1137-local_user_index)] - 2024-04-10

### Changed

- Update `event_store` packages to latest version ([#5593](https://github.com/open-chat-labs/open-chat/pull/5593))
- Include `call_type` in request to get video call access token ([#5662](https://github.com/open-chat-labs/open-chat/pull/5662))

### Fixed

- Prevent users registering twice with the same principal ([#5655](https://github.com/open-chat-labs/open-chat/pull/5655))

## [[2.0.1113](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1113-local_user_index)] - 2024-03-20

### Changed

- Update `event_store` packages to latest version ([#5535](https://github.com/open-chat-labs/open-chat/pull/5535))
- Anonymize all User canisters in events ([#5568](https://github.com/open-chat-labs/open-chat/pull/5568))
- Prevent bot users from being able to get video call access tokens ([#5573](https://github.com/open-chat-labs/open-chat/pull/5573))

### Fixed

- Fix upgrading from previous events format ([#5579](https://github.com/open-chat-labs/open-chat/pull/5579))

## [[2.0.1099](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1099-local_user_index)] - 2024-03-11

### Changed

- Pause upgrades if events queue becomes too large ([#5507](https://github.com/open-chat-labs/open-chat/pull/5507))

### Fixed

- Fix 'out of cycles' check to use new response code ([#5503](https://github.com/open-chat-labs/open-chat/pull/5503))

## [[2.0.1093](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1093-local_user_index)] - 2024-03-08

### Changed

- Include raw arg data in RNG seed used to sign access token ([#5465](https://github.com/open-chat-labs/open-chat/pull/5465))
- Add `start_video_call` permission ([#5488](https://github.com/open-chat-labs/open-chat/pull/5488))
- Use old OpenChat Bot message format until User canisters are upgraded ([#5492](https://github.com/open-chat-labs/open-chat/pull/5492))

### Fixed

- Populate username in 'Invited to group/community' notifications ([#5476](https://github.com/open-chat-labs/open-chat/pull/5476))

## [[2.0.1086](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1086-local_user_index)] - 2024-03-01

### Added

- Implement ability to push events from User canisters ([#5436](https://github.com/open-chat-labs/open-chat/pull/5436))

### Changed

- Seed rng with entropy before calling `raw_rand` to get randomness ([#5454](https://github.com/open-chat-labs/open-chat/pull/5454))
- Expose `event_sink_client_info` in metrics ([#5464](https://github.com/open-chat-labs/open-chat/pull/5464))

### Removed

- Remove `c2c_notify_events` ([#5430](https://github.com/open-chat-labs/open-chat/pull/5430))

## [[2.0.1079](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1079-local_user_index)] - 2024-02-22

### Fixed

- Fix chat summary updates ([#5423](https://github.com/open-chat-labs/open-chat/pull/5423))

## [[2.0.1070](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1070-local_user_index)] - 2024-02-22

### Added

- Add `access_token` endpoint + sync secret key ([#5398](https://github.com/open-chat-labs/open-chat/pull/5398))

### Changed

- Add `is_from_identity_canister` to `UserRegistered` events ([#5402](https://github.com/open-chat-labs/open-chat/pull/5402))
- Use `install_chunked_code` to upgrade User canisters ([#5412](https://github.com/open-chat-labs/open-chat/pull/5412))
- Fix `access_token` endpoint + integration test ([#5415](https://github.com/open-chat-labs/open-chat/pull/5415))

## [[2.0.1046](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1046-local_user_index)] - 2024-02-05

### Added

- VideoCall message + permission + summary/updates ([#5357](https://github.com/open-chat-labs/open-chat/pull/5357))

### Changed

- Handle `DiamondMembershipPaymentReceived` events from non-local users ([#5322](https://github.com/open-chat-labs/open-chat/pull/5322))
- Propagate video call operators ids for guarding ([#5374](https://github.com/open-chat-labs/open-chat/pull/5374))

## [[2.0.1041](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1041-local_user_index)] - 2024-02-02

### Changed

- Add `timestamp` to `chat_events` responses ([#5309](https://github.com/open-chat-labs/open-chat/pull/5309))

## [[2.0.1031](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1031-local_user_index)] - 2024-01-25

### Added

- Implement ability to update user principals ([#5220](https://github.com/open-chat-labs/open-chat/pull/5220))

### Changed

- Avoid usages of `make_c2c_call` and use macro instead ([#5252](https://github.com/open-chat-labs/open-chat/pull/5252))

## [[2.0.1019](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1019-local_user_index)] - 2024-01-24

### Changed

- Upgrade Diamond members first ([#5214](https://github.com/open-chat-labs/open-chat/pull/5214))
- Simplify timer jobs + make them more efficient ([#5233](https://github.com/open-chat-labs/open-chat/pull/5233))
- Avoid setting up canister timer unless job already in progress ([#5243](https://github.com/open-chat-labs/open-chat/pull/5243))

### Removed

- Remove `DiamondMembershipExpiryDate` event which is no longer needed ([#5245](https://github.com/open-chat-labs/open-chat/pull/5245))

## [[2.0.1011](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1011-local_user_index)] - 2024-01-18

### Added

- Add TokenBalance access gate ([#5120](https://github.com/open-chat-labs/open-chat/pull/5120))
- Add Escrow canister Id to metrics ([#5202](https://github.com/open-chat-labs/open-chat/pull/5202))

### Changed

- Ensure swap responses contain all transaction ids ([#5174](https://github.com/open-chat-labs/open-chat/pull/5174))
- Use "swap" instead of "trade" in vars and types ([#5175](https://github.com/open-chat-labs/open-chat/pull/5175))

## [[2.0.976](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.976-local_user_index)] - 2023-12-19

### Added

- Support getting batches of summary updates via LocalUserIndex ([#4983](https://github.com/open-chat-labs/open-chat/pull/4983))
- Add `c2c_diamond_membership_expiry_dates` ([#5036](https://github.com/open-chat-labs/open-chat/pull/5036))

### Changed

- Add `escrow_canister_id` to User canister init args ([#4897](https://github.com/open-chat-labs/open-chat/pull/4897))
- Store Diamond membership expiry dates in LocalUserIndex canisters ([#5025](https://github.com/open-chat-labs/open-chat/pull/5025))
- Make Diamond membership gate check synchronous ([#5027](https://github.com/open-chat-labs/open-chat/pull/5027))

### Fixed

- Fix incorrect `local_user_index_canister_id` values ([#5009](https://github.com/open-chat-labs/open-chat/pull/5009))

## [[2.0.959](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.959-local_user_index)] - 2023-12-05

### Added

- Introduce `Lifetime Diamond Membership` ([#4876](https://github.com/open-chat-labs/open-chat/pull/4876))

### Changed

- Remove `display_name` from `register_user` args ([#4910](https://github.com/open-chat-labs/open-chat/pull/4910))

## [[2.0.948](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.948-local_user_index)] - 2023-11-28

### Added

- Support getting batches of chat events via LocalUserIndex ([#4848](https://github.com/open-chat-labs/open-chat/pull/4848))

### Changed

- Add `local_user_index_canister_id` to group/community summaries ([#4857](https://github.com/open-chat-labs/open-chat/pull/4857))

## [[2.0.943](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.943-local_user_index)] - 2023-11-24

### Changed

- Add crypto payment access gate ([#4823](https://github.com/open-chat-labs/open-chat/pull/4823))

## [[2.0.940](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.940-local_user_index)] - 2023-11-21

### Changed

- Refund ckBTC which Dfinity provided for the Bitcoin Miami promotion ([#4795](https://github.com/open-chat-labs/open-chat/pull/4795))
- Regenerate random number generator seed across upgrades ([#4814](https://github.com/open-chat-labs/open-chat/pull/4814))

## [[2.0.936](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.936-local_user_index)] - 2023-11-16

### Changed

- Add `events_ttl_last_updated` to chat summaries ([#4711](https://github.com/open-chat-labs/open-chat/pull/4711))
- Avoid reseeding random number generator after each upgrade ([#4755](https://github.com/open-chat-labs/open-chat/pull/4755))
- Update dependencies ([#4770](https://github.com/open-chat-labs/open-chat/pull/4770))

## [[2.0.924](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.924-local_user_index)] - 2023-11-03

### Changed

- Use dynamic buffer size when reading from stable memory ([#4683](https://github.com/open-chat-labs/open-chat/pull/4683))

### Removed

- Removed old permissions code ([#4667](https://github.com/open-chat-labs/open-chat/pull/4667))

## [[2.0.906](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.906-local_user_index)] - 2023-10-27

### Added

- Add `permissions_v2` to group/channel summary ([#4620](https://github.com/open-chat-labs/open-chat/pull/4620))

## [[2.0.895](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.895-local_user_index)] - 2023-10-19

### Changed

- Adjust `MemoryManager` bucket size ([#4601](https://github.com/open-chat-labs/open-chat/pull/4601))

## [[2.0.878](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.878-local_user_index)] - 2023-10-09

### Removed

- Remove `report_message` which has been superseded by `report_message_v2` ([#4524](https://github.com/open-chat-labs/open-chat/pull/4524))

### Fixed

- Fix 'Report message' functionality ([#4523](https://github.com/open-chat-labs/open-chat/pull/4523))

## [[2.0.872](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.872-local_user_index)] - 2023-10-05

### Added

- Add a welcome message to help new users discover communities ([#4484](https://github.com/open-chat-labs/open-chat/pull/4484))

### Changed

- Store `proposals_bot_canister_id` in user canisters ([#4485](https://github.com/open-chat-labs/open-chat/pull/4485))

## [[2.0.860](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.860-local_user_index)] - 2023-09-26

### Added

- Add `mention_all_members` group permission ([#4405](https://github.com/open-chat-labs/open-chat/pull/4405))

## [[2.0.847](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.847-local_user_index)] - 2023-09-18

### Changed

- One time job to remove bot users from the set of local users ([#4301](https://github.com/open-chat-labs/open-chat/pull/4301))
- Move rules enabled into Details response + related ([#4366](https://github.com/open-chat-labs/open-chat/pull/4366))

## [[2.0.834](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.834-local_user_index)] - 2023-09-04

### Added

- Expose `user_canister_versions` from LocalUserIndex canisters ([#4293](https://github.com/open-chat-labs/open-chat/pull/4293))

## [[2.0.826](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.826-local_user_index)] - 2023-09-01

### Added

- Add optional user `display name` ([#4247](https://github.com/open-chat-labs/open-chat/pull/4247))
- Implement ability to create and update `user_groups` ([#4271](https://github.com/open-chat-labs/open-chat/pull/4271))

### Changed

- Consolidate and simplify user/group/community name validation ([#4265](https://github.com/open-chat-labs/open-chat/pull/4265))

## [[2.0.819](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.819-local_user_index)] - 2023-08-24

### Changed

- Improve upgrade version check to support multiple active versions ([#4215](https://github.com/open-chat-labs/open-chat/pull/4215))
- Extend versioned rules to communities and groups ([#4219](https://github.com/open-chat-labs/open-chat/pull/4219))

## [[2.0.805](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.805-local_user_index)] - 2023-08-11

### Changed

- Add support for versioned access rules ([#4159](https://github.com/open-chat-labs/open-chat/pull/4159))

### Removed

- Remove SNS transaction types ([#4162](https://github.com/open-chat-labs/open-chat/pull/4162))

## [[2.0.799](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.799-local_user_index)] - 2023-08-08

### Changed

- Switch referral payments over to using ICRC1 ([#4132](https://github.com/open-chat-labs/open-chat/pull/4132))
- Bump number of cycles required for upgrade ([#4155](https://github.com/open-chat-labs/open-chat/pull/4155))

## [[2.0.767](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.767-local_user_index)] - 2023-07-31

### Changed

- Replace links to OC groups with link to OC community in welcome messages ([#4060](https://github.com/open-chat-labs/open-chat/pull/4060))

## [[2.0.761](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.761-local_user_index)] - 2023-07-28

### Changed

- Mark channels as read after joining community or channel ([#4004](https://github.com/open-chat-labs/open-chat/pull/4004))

## [[2.0.752](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.752-local_user_index)] - 2023-07-20

### Changed

- Remove dependencies on IC repo ([#3970](https://github.com/open-chat-labs/open-chat/pull/3970))
- Allow users to join community and channel in a single call ([#3988](https://github.com/open-chat-labs/open-chat/pull/3988))
- Allow inviting non-community members directly into a channel ([#3990](https://github.com/open-chat-labs/open-chat/pull/3990))
- Handle `join_channel` in `inspect_message` ([#3994](https://github.com/open-chat-labs/open-chat/pull/3994))

### Removed

- Consolidate remove and block community permissions ([#4030](https://github.com/open-chat-labs/open-chat/pull/4030))

## [[2.0.741](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.741-local_user_index)] - 2023-07-07

### Changed

- Set up name change from 'SuperAdmin' to 'PlatformModerator' ([#3863](https://github.com/open-chat-labs/open-chat/pull/3863))

### Fixed

- Fix group URLs in the OpenChatBot messages for new users ([#3941](https://github.com/open-chat-labs/open-chat/pull/3941))

## [[2.0.731](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.731-local_user_index)] - 2023-06-27

### Added

- Add `report_message_v2` to handle groups and channels ([#3842](https://github.com/open-chat-labs/open-chat/pull/3842))

### Changed

- Add 'group' prefix to group invite links ([#3828](https://github.com/open-chat-labs/open-chat/pull/3828))

## [[2.0.715](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.715-local_user_index)] - 2023-06-07

### Changed

- Reinstate code for the Bitcoin Miami promo ([#3741](https://github.com/open-chat-labs/open-chat/pull/3741))

## [[2.0.714](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.714-local_user_index)] - 2023-06-02

### Changed

- Temporarily re-add deprecated `is_super_admin` field ([#3717](https://github.com/open-chat-labs/open-chat/pull/3717))

## [[2.0.712](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.712-local_user_index)] - 2023-06-02

### Added

- Integrate Communities ([#3666](https://github.com/open-chat-labs/open-chat/pull/3666)), ([#3669](https://github.com/open-chat-labs/open-chat/pull/3669))
- Add `expiry` to referral codes ([#3705](https://github.com/open-chat-labs/open-chat/pull/3705))

### Changed

- End the BtcMiami promo ([#3705](https://github.com/open-chat-labs/open-chat/pull/3705))

### Removed

- Remove out of date welcome message ([#3618](https://github.com/open-chat-labs/open-chat/pull/3618))

## [[2.0.700](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.700-local_user_index)] - 2023-05-18

### Added

- Send ckBTC to the SatoshiDice bot for Bitcoin Miami ([#3616](https://github.com/open-chat-labs/open-chat/pull/3616))

### Changed

- Join users to groups via the UserIndex rather than directly ([#3613](https://github.com/open-chat-labs/open-chat/pull/3613))

### Removed

- Remove `JoinUserToGroup` event ([#3613](https://github.com/open-chat-labs/open-chat/pull/3613))

## [[2.0.694](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.694-local_user_index)] - 2023-05-17

### Added

- Register new Bitcoin Miami users with the SatoshiDice bot ([#3591](https://github.com/open-chat-labs/open-chat/pull/3591))

## [[2.0.687](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.687-local_user_index)] - 2023-05-12

### Added

- Re-introduce invite by code on backend ([#3552](https://github.com/open-chat-labs/open-chat/pull/3552))

### Changed

- Register users via LocalUserIndex to improve speed ([#3557](https://github.com/open-chat-labs/open-chat/pull/3557))
- Make BTC Miami promo work on test and on prod ([#3565](https://github.com/open-chat-labs/open-chat/pull/3565))
- Update BTC Miami welcome messages ([#3566](https://github.com/open-chat-labs/open-chat/pull/3566))
- Return `icp_account` in `register_user` responses ([#3581](https://github.com/open-chat-labs/open-chat/pull/3581))

## [[2.0.681](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.681-local_user_index)] - 2023-05-08

### Fixed

- One time fix for currently pending group invites ([#3548](https://github.com/open-chat-labs/open-chat/pull/3548))

## [[2.0.680](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.680-local_user_index)] - 2023-05-08

### Fixed

- Fix group invite messages ([#3543](https://github.com/open-chat-labs/open-chat/pull/3543))

## [[2.0.674](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.674-local_user_index)] - 2023-04-28

### Added

- Added ability to `report_message` ([#3497](https://github.com/open-chat-labs/open-chat/pull/3497))
- Supports inviting of specific users ([#3499](https://github.com/open-chat-labs/open-chat/pull/3499))

### Changed

- Encapsulate pushing events and starting sync job ([#3452](https://github.com/open-chat-labs/open-chat/pull/3452))
- Reduce a few timer job intervals ([#3515](https://github.com/open-chat-labs/open-chat/pull/3515))
- Pass OpenChat bot messages in user canister init args ([#3517](https://github.com/open-chat-labs/open-chat/pull/3517))

## [[2.0.663](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.663-local_user_index)] - 2023-04-17

### Added

- Implement 'Gated Groups' ([#3406](https://github.com/open-chat-labs/open-chat/pull/3406))

### Changed

- Store `diamond_membership_expires_at` in each user canister ([#3428](https://github.com/open-chat-labs/open-chat/pull/3428))

### Removed

- Removed temporary code needed for release ([#3375](https://github.com/open-chat-labs/open-chat/pull/3375))

## [[2.0.646](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.646-local_user_index)] - 2023-03-27

### Changed

- Pass is_platform_moderator to group::c2c_join_group ([#3340](https://github.com/open-chat-labs/open-chat/pull/3340))

### Removed

- Remove owner_id from group summary ([#3340](https://github.com/open-chat-labs/open-chat/pull/3340))

## [[2.0.634](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.634-local_user_index)] - 2023-03-14

### Added

- Event for setting user upgrade concurrency ([#3268](https://github.com/open-chat-labs/open-chat/pull/3268))
- Added `OpenChatBotMessage` event type ([#3274](https://github.com/open-chat-labs/open-chat/pull/3274))
- Return group summary if user tries to join group they are already in ([#3296](https://github.com/open-chat-labs/open-chat/pull/3296))

### Changed

- Switch to using the new `c2c_notify_events` endpoint ([#3283](https://github.com/open-chat-labs/open-chat/pull/3283))
- Set upgrade concurrency to 10 ([#3302](https://github.com/open-chat-labs/open-chat/pull/3302))

### Removed

- Removed code only needed for previous upgrade ([#3248](https://github.com/open-chat-labs/open-chat/pull/3248))
- Removed super_admin role from groups([#3319](https://github.com/open-chat-labs/open-chat/pull/3319))

## [[2.0.616](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.616-local_user_index)] - 2023-02-28

### Changed

- Consolidate code to install / upgrade canisters ([#3152](https://github.com/open-chat-labs/open-chat/pull/3152))
- Skip upgrades where new wasm version matches current version ([#3158](https://github.com/open-chat-labs/open-chat/pull/3158))
- Allow both users and user canisters to pass the `is_caller_openchat_user` guard ([#3163](https://github.com/open-chat-labs/open-chat/pull/3163))

## [[2.0.595](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.595-local_user_index)] - 2023-02-16

### Added

- Added `c2c_user_principals` for looking up the principals of multiple users at a time ([#3128](https://github.com/open-chat-labs/open-chat/pull/3128))
- Support upgrading a filtered set of canisters ([#3145](https://github.com/open-chat-labs/open-chat/pull/3145))

### Fixed

- Fix-up ledger ids ([#3143](https://github.com/open-chat-labs/open-chat/pull/3143))

## [[2.0.592](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.592-local_user_index)] - 2023-02-11

### Changed

- Update cdk to v0.7.0 ([#3115](https://github.com/open-chat-labs/open-chat/pull/3115))
- Drop user canister stable memory after upgrade ([#3116](https://github.com/open-chat-labs/open-chat/pull/3116))

## [[2.0.587](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.587-local_user_index)] - 2023-02-10

### Added

- Added `DiamondMembershipPaymentReceived` event type ([#3069](https://github.com/open-chat-labs/open-chat/pull/3069))

### Changed

- Deserialize using `MemoryManager` within `post_upgrade` ([#3046](https://github.com/open-chat-labs/open-chat/pull/3046))
- Use `raw_rand` to seed rng ([#3076](https://github.com/open-chat-labs/open-chat/pull/3076))

## [[2.0.573](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.573-local_user_index)] - 2023-02-01

### Changed

- Use `MemoryManager` so that we can use stable memory at run time ([#3040](https://github.com/open-chat-labs/open-chat/pull/3040))

### Removed

- Remove one time fix to user date created ([#2994](https://github.com/open-chat-labs/open-chat/pull/2994))
- Removed code only needed for the previous upgrade ([#3003](https://github.com/open-chat-labs/open-chat/pull/3003))

## [[2.0.563](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.563-local_user_index)] - 2023-01-23

### Changed

- Simplify code by using shared `UpgradeCanisterWasmArgs` ([#2990](https://github.com/open-chat-labs/open-chat/pull/2990))

## [[2.0.554](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.554-local_user_index)] - 2023-01-20

### Changed

- Use `canister_logger` and `canister_tracing_macros` from [ic-utils](https://github.com/open-chat-labs/ic-utils) ([#2985](https://github.com/open-chat-labs/open-chat/pull/2985))

## [[2.0.545](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.545-local_user_index)] - 2023-01-08

### Added

- Added `join_group` which avoids having to wait for any inter subnet updates ([#2955](https://github.com/open-chat-labs/open-chat/pull/2955))
- Added `c2c_notify_events` which deprecates `c2c_notify_user_index_events` ([#2955](https://github.com/open-chat-labs/open-chat/pull/2955))

### Changed

- Reduce log level of job started / stopped messages ([#2951](https://github.com/open-chat-labs/open-chat/pull/2951))

### Removed

- Removed one-time code only needed for initializing the first local user index ([#2953](https://github.com/open-chat-labs/open-chat/pull/2953))
- Removed one-time code only needed for previous upgrade ([#2954](https://github.com/open-chat-labs/open-chat/pull/2954))
