# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

## [[2.0.2248](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2248-escrow)] - 2026-12-08

### Removed

- Remove the one-off which moved the pending swap status notifications onto the event queue, now that it has run ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

### Fixed

- Arithmetic overflow in release builds now traps instead of silently wrapping ([#10920](https://github.com/open-chat-labs/open-chat/pull/10920))
- Validate the amount plus ledger fee when a swap is created ([#10924](https://github.com/open-chat-labs/open-chat/pull/10924))

## [[2.0.2180](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2180-escrow)] - 2026-10-22

### Changed

- Await work inside timers rather than spawning a task from them ([#9971](https://github.com/open-chat-labs/open-chat/pull/9971))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))
- Send each swap's status changes to the canister it names as events at `c2c_escrow`, from a queue per canister ([#10050](https://github.com/open-chat-labs/open-chat/pull/10050))

### Removed

- Remove the one-off which cancelled the open swaps set to stay open for more than 90 days, now that it has run ([#9871](https://github.com/open-chat-labs/open-chat/pull/9871))

### Fixed

- Wait out a failed batch's retry delay, rather than retrying it whenever anything else is queued ([#10069](https://github.com/open-chat-labs/open-chat/pull/10069))

## [[2.0.2124](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2124-escrow)] - 2026-10-08

### Changed

- Cap swaps at 90 days, cancelling the open swaps created longer ago than that ([#9832](https://github.com/open-chat-labs/open-chat/pull/9832))

## [[2.0.2100](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2100-escrow)] - 2026-10-06

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))
- Take payment retry delays from the shared `utils::payment_retries` ([#9794](https://github.com/open-chat-labs/open-chat/pull/9794))

### Removed

- Remove the unused cache of the latest ids of users migrated to MultiUser canisters ([#9617](https://github.com/open-chat-labs/open-chat/pull/9617))

### Fixed

- Retry failed swap status notifications after a delay rather than every round, and drop those to uninstalled canisters ([#9785](https://github.com/open-chat-labs/open-chat/pull/9785))
- Retry payments whose ledger can't be called after a growing delay rather than every round, and park those to uninstalled or deleted ledgers ([#9789](https://github.com/open-chat-labs/open-chat/pull/9789))
- Handle each ledger error from a payment rather than dropping the payment: retry, remake if too old, record duplicates as made, or park ([#9791](https://github.com/open-chat-labs/open-chat/pull/9791))
- Lock a deposit while its balance is checked, and while it's refunded for being too low, so it can't be topped up and recorded before its refund is made ([#9793](https://github.com/open-chat-labs/open-chat/pull/9793))

## [[2.0.2069](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2069-escrow)] - 2026-09-29

### Added

- Add a cache of the latest ids of users migrated to MultiUser canisters, which nothing fills yet ([#9540](https://github.com/open-chat-labs/open-chat/pull/9540))

### Changed

- Pay swap funds and refunds to principals again rather than users' wallets, reverting [#9273](https://github.com/open-chat-labs/open-chat/pull/9273), since users in MultiUser canisters hold their own funds in their principal's account ([#9505](https://github.com/open-chat-labs/open-chat/pull/9505))
- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))

### Removed

- Remove `user_to_notify` and `SwapStatusChange::user_id`, identifying users by principal alone ([#9529](https://github.com/open-chat-labs/open-chat/pull/9529))

### Fixed

- Refund a deposit whose swap was cancelled, expired or accepted by someone else while the deposit was being checked, rather than recording it ([#9503](https://github.com/open-chat-labs/open-chat/pull/9503))
- Don't retry c2c calls to a method the callee doesn't have, which would otherwise be retried forever ([#9521](https://github.com/open-chat-labs/open-chat/pull/9521))
- Leave a recorded deposit in place when it is notified again, rather than refunding funds the swap holds for its payouts ([#9527](https://github.com/open-chat-labs/open-chat/pull/9527))

## [[2.0.2056](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2056-escrow)] - 2026-09-18

### Changed

- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))
- Pass `user_to_notify` through to `SwapStatusChange` so that a canister hosting multiple users knows which user a swap belongs to ([#9401](https://github.com/open-chat-labs/open-chat/pull/9401))

### Fixed

- Fix detection of when to retry c2c calls ([#9106](https://github.com/open-chat-labs/open-chat/pull/9106))
- Support paying out to users whose wallets use subaccounts (to support multiple users per canister) ([#9273](https://github.com/open-chat-labs/open-chat/pull/9273))

## [[2.0.1985](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1985-escrow)] - 2026-05-20

### Changed

- Check for refund if `notify_deposit` called after swap canceled/expired ([#8986](https://github.com/open-chat-labs/open-chat/pull/8986))

## [[2.0.1867](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1867-escrow)] - 2025-08-12

### Changed

- Extend admins to include offerer and accepter ([#8366](https://github.com/open-chat-labs/open-chat/pull/8366))
- `token:Cryptocurrency` -> `token_symbol:String` ([#8368](https://github.com/open-chat-labs/open-chat/pull/8368))
- Make `token1_deposit_address` optional in response ([#8423](https://github.com/open-chat-labs/open-chat/pull/8423))
- Switch some endpoints over to using common response types ([#8450](https://github.com/open-chat-labs/open-chat/pull/8450))

## [[2.0.1836](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1836-escrow)] - 2025-07-18

### Changed

- Only `admins` can call `lookup_swap` for private swaps ([#8364](https://github.com/open-chat-labs/open-chat/pull/8364))

## [[2.0.1835](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1835-escrow)] - 2025-07-17

### Changed

- Allow caller of `create_swap` to call `cancel_swap` ([#8362](https://github.com/open-chat-labs/open-chat/pull/8362))

## [[2.0.1834](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1834-escrow)] - 2025-07-17

### Changed

- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Add delay before retrying c2c call under certain error conditions ([#8355](https://github.com/open-chat-labs/open-chat/pull/8355))
- Generalise Escrow so it can be used by 3rd parties ([#8356](https://github.com/open-chat-labs/open-chat/pull/8356))

### Fixed

- Fix call to `c2c_notify_p2p_swap_status_change` ([#8359](https://github.com/open-chat-labs/open-chat/pull/8359))

## [[2.0.1694](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1694-escrow)] - 2025-04-09

### Added

- Introduce standardised error codes ([#7599](https://github.com/open-chat-labs/open-chat/pull/7599))

### Changed

- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Include more details in failed c2c call errors ([#7749](https://github.com/open-chat-labs/open-chat/pull/7749))
- Expose status notification queue length in metrics ([#7765](https://github.com/open-chat-labs/open-chat/pull/7765))

### Fixed

- Fix swap statuses not updating ([#7763](https://github.com/open-chat-labs/open-chat/pull/7763))

## [[2.0.1650](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1650-escrow)] - 2025-03-13

### Changed

- Remove the `Cryptocurrency` type from public APIs (part 1) ([#7510](https://github.com/open-chat-labs/open-chat/pull/7510))
- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))
- Remove the `Cryptocurrency` type from public APIs (part 2) ([#7592](https://github.com/open-chat-labs/open-chat/pull/7592))

## [[2.0.1597](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1597-escrow)] - 2025-01-31

### Changed

- Reduce message Ids to 64 bits down from 128 bits ([#7232](https://github.com/open-chat-labs/open-chat/pull/7232))
- Reduce channel Ids to 32 bits down from 128 bits ([#7233](https://github.com/open-chat-labs/open-chat/pull/7233))

### Removed

- Remove unused candid endpoints ([#7264](https://github.com/open-chat-labs/open-chat/pull/7264))

### Fixed

- Avoid retrying c2c call if recipient canister is uninstalled ([#7302](https://github.com/open-chat-labs/open-chat/pull/7302))

## [[2.0.1526](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1526-escrow)] - 2024-12-19

### Changed

- Disallow P2P swaps of disabled tokens ([#7057](https://github.com/open-chat-labs/open-chat/pull/7057))

## [[2.0.1512](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1512-escrow)] - 2024-12-13

### Added

- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))

### Changed

- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))
- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Make `ChannelId` comparisons use their 32bit representation ([#6885](https://github.com/open-chat-labs/open-chat/pull/6885))
- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))
- Include the ledger canister Id in transfer failed error logs ([#7011](https://github.com/open-chat-labs/open-chat/pull/7011))
- Expose transfer errors that occur during swaps ([#7055](https://github.com/open-chat-labs/open-chat/pull/7055))

## [[2.0.1316](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1316-escrow)] - 2024-09-02

### Changed

- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

## [[2.0.1252](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1252-escrow)] - 2024-07-25

### Changed

- Don't retry c2c calls after getting a `CanisterMethodNotFound` error ([#5747](https://github.com/open-chat-labs/open-chat/pull/5747))
- Fix fee then retry transfer if fee too high ([#6063](https://github.com/open-chat-labs/open-chat/pull/6063))
- Handle transfer fee changing in either direction ([#6064](https://github.com/open-chat-labs/open-chat/pull/6064))

## [[2.0.1158](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1158-escrow)] - 2024-05-01

### Changed

- Seed rng with entropy before calling `raw_rand` to get randomness ([#5454](https://github.com/open-chat-labs/open-chat/pull/5454))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))
- Don't retry c2c calls after getting a `DestinationInvalid` error ([#5732](https://github.com/open-chat-labs/open-chat/pull/5732))

## [[2.0.1063](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1063-escrow)] - 2024-02-15

### Changed

- Another attempt at refunding the failed SNEED transfers ([#5375](https://github.com/open-chat-labs/open-chat/pull/5375))

## [[2.0.1062](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1062-escrow)] - 2024-02-14

### Changed

- Refund 2 more failed SNEED p2p swaps ([#5359](https://github.com/open-chat-labs/open-chat/pull/5359))

## [[2.0.1050](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1050-escrow)] - 2024-02-08

### Changed

- Another attempt to refund SNEED from failed p2p swaps ([#5339](https://github.com/open-chat-labs/open-chat/pull/5339))

## [[2.0.1049](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1049-escrow)] - 2024-02-08

### Changed

- Avoid usages of `make_c2c_call` and use macro instead ([#5252](https://github.com/open-chat-labs/open-chat/pull/5252))
- Hack to cater for SNEED's unique handling of transfer fees ([#5280](https://github.com/open-chat-labs/open-chat/pull/5280))
- Refund failed SNEED p2p swaps ([#5332](https://github.com/open-chat-labs/open-chat/pull/5332))

## [[2.0.1020](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1020-escrow)] - 2024-01-24

### Changed

- Include `created_by` on `SwapStatusChange` messages ([#5230](https://github.com/open-chat-labs/open-chat/pull/5230))
- Simplify timer jobs + make them more efficient ([#5233](https://github.com/open-chat-labs/open-chat/pull/5233))

## [[2.0.1014](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1014-escrow)] - 2024-01-19

### Added

- Introduce the Escrow canister for supporting p2p trades ([#4903](https://github.com/open-chat-labs/open-chat/pull/4903))
- Implement `create_offer` and `notify_deposit` ([#4904](https://github.com/open-chat-labs/open-chat/pull/4904))
- Transfer out funds once trade is complete ([#4906](https://github.com/open-chat-labs/open-chat/pull/4906))
- Implement `cancel_offer` ([#4907](https://github.com/open-chat-labs/open-chat/pull/4907))
- Support notifying a chosen canister when trade is completed ([#5167](https://github.com/open-chat-labs/open-chat/pull/5167))
- Notify user canisters when p2p swaps complete ([#5191](https://github.com/open-chat-labs/open-chat/pull/5191))
- Refund deposits if swap gets cancelled ([#5192](https://github.com/open-chat-labs/open-chat/pull/5192))
- Refund deposits if swap expires ([#5195](https://github.com/open-chat-labs/open-chat/pull/5195))
- Support `additional_admins` for p2p swaps ([#5204](https://github.com/open-chat-labs/open-chat/pull/5204))
- Expose count of swaps in metrics ([#5210](https://github.com/open-chat-labs/open-chat/pull/5210))

### Changed

- Rename input/output to token0/token1 ([#5174](https://github.com/open-chat-labs/open-chat/pull/5174))
- Use "swap" instead of "trade" in vars and types ([#5175](https://github.com/open-chat-labs/open-chat/pull/5175))
- Rename "offer" to "swap" ([#5187](https://github.com/open-chat-labs/open-chat/pull/5187))
