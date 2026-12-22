# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [unreleased]

### Removed

- Remove the fire-and-forget handler, which nothing has sent through since the switch to event queues ([#10172](https://github.com/open-chat-labs/open-chat/pull/10172))

### Fixed

- Retry or park payments which their ledger rejects, rather than dropping them ([#11312](https://github.com/open-chat-labs/open-chat/pull/11312))

## [[2.0.2183](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2183-translations)] - 2026-10-22

### Changed

- Send OpenChat bot messages to the UserIndex as events ([#10033](https://github.com/open-chat-labs/open-chat/pull/10033))
- Call the UserIndex's event endpoints best-effort ([#10050](https://github.com/open-chat-labs/open-chat/pull/10050))

### Removed

- Remove the one-off which rewrote migrated users' old ids to their latest, now that it has run ([#10002](https://github.com/open-chat-labs/open-chat/pull/10002))

### Fixed

- Wait out a failed batch's retry delay, rather than retrying it whenever anything else is queued ([#10069](https://github.com/open-chat-labs/open-chat/pull/10069))

## [[2.0.2146](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2146-translations)] - 2026-10-16

### Changed

- Run the repeating jobs on `PerRoundTimer` rather than `set_timer_interval` ([#9772](https://github.com/open-chat-labs/open-chat/pull/9772))
- Await work inside timers rather than spawning a task from them ([#9971](https://github.com/open-chat-labs/open-chat/pull/9971))
- Stop tracking the async work in progress, since nothing reads it any more ([#9972](https://github.com/open-chat-labs/open-chat/pull/9972))

### Fixed

- Retry payments whose ledger can't be called after a growing delay rather than every round, and park those to uninstalled or deleted ledgers ([#9794](https://github.com/open-chat-labs/open-chat/pull/9794))
- Read the log buffers in the order `pre_upgrade` writes them, so upgrades no longer rotate errors, logs and traces ([#9856](https://github.com/open-chat-labs/open-chat/pull/9856))
- Pay approved translations to the proposer's wallet rather than their old User canister's, and rewrite migrated users' old ids to their latest ([#9937](https://github.com/open-chat-labs/open-chat/pull/9937))

## [[2.0.2072](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2072-translations)] - 2026-09-29

### Changed

- Track the spawned tasks in progress using `utils::async_work` ([#9546](https://github.com/open-chat-labs/open-chat/pull/9546))

### Fixed

- Don't retry c2c calls to a method the callee doesn't have, which would otherwise be retried forever ([#9521](https://github.com/open-chat-labs/open-chat/pull/9521))

## [[2.0.2062](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.2062-translations)] - 2026-09-23

### Changed

- Update `ic-stable-structures` to a fork which supports choosing the page size of a map ([#9347](https://github.com/open-chat-labs/open-chat/pull/9347))

### Fixed

- Fix detection of when to retry c2c calls ([#9106](https://github.com/open-chat-labs/open-chat/pull/9106))

## [[2.0.1889](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1889-translations)] - 2025-09-11

### Changed

- Filter trace level events globally so they are dropped earlier ([#7678](https://github.com/open-chat-labs/open-chat/pull/7678))
- Expose `liquid_cycles_balance` in metrics ([#8350](https://github.com/open-chat-labs/open-chat/pull/8350))
- Switch some endpoints over to using common response types ([#8450](https://github.com/open-chat-labs/open-chat/pull/8450))

## [[2.0.1653](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1653-translations)] - 2025-03-13

### Added

- Add MessagePack versions of canister endpoints ([#7347](https://github.com/open-chat-labs/open-chat/pull/7347))

### Changed

- Remove the `Cryptocurrency` type from public APIs (part 1) ([#7510](https://github.com/open-chat-labs/open-chat/pull/7510))
- Log total instructions consumed at end of upgrade ([#7551](https://github.com/open-chat-labs/open-chat/pull/7551))

## [[2.0.1559](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1559-translations)] - 2025-01-09

### Added

- Add an error log with http endpoint ([#6608](https://github.com/open-chat-labs/open-chat/pull/6608))

### Changed

- Serialize large integers as strings when using MessagePack ([#6315](https://github.com/open-chat-labs/open-chat/pull/6315))
- Increase max stable memory read / write buffer size ([#6440](https://github.com/open-chat-labs/open-chat/pull/6440))
- Refactor transfers to differentiate between transfers that failed due to c2c error vs transfer error ([#6500](https://github.com/open-chat-labs/open-chat/pull/6500))
- Expose size of each virtual stable memory in metrics ([#6981](https://github.com/open-chat-labs/open-chat/pull/6981))

### Fixed

- Use composite query to authorize caller via UserIndex ([#7187](https://github.com/open-chat-labs/open-chat/pull/7187))

## [[2.0.1326](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1326-translations)] - 2024-09-03

### Changed

- Fix fee then retry transfer if fee too high ([#6063](https://github.com/open-chat-labs/open-chat/pull/6063))
- Handle transfer fee changing in either direction ([#6064](https://github.com/open-chat-labs/open-chat/pull/6064))
- Support deserializing u128 and i128 values from strings ([#6259](https://github.com/open-chat-labs/open-chat/pull/6259))

## [[2.0.1220](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1220-translations)] - 2024-07-03

### Changed

- Seed rng with entropy before calling `raw_rand` to get randomness ([#5454](https://github.com/open-chat-labs/open-chat/pull/5454))
- Expose both heap and stable memory in metrics ([#5718](https://github.com/open-chat-labs/open-chat/pull/5718))
- Don't retry c2c calls after getting a `DestinationInvalid` error ([#5732](https://github.com/open-chat-labs/open-chat/pull/5732))
- Don't retry c2c calls after getting a `CanisterMethodNotFound` error ([#5747](https://github.com/open-chat-labs/open-chat/pull/5747))

## [[2.0.1068](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1068-translations)] - 2024-02-21

### Fixed

- Use slightly different timestamps to avoid duplicates ([#5392](https://github.com/open-chat-labs/open-chat/pull/5392))

## [[2.0.1067](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1067-translations)] - 2024-02-16

### Fixed

- Specify `created_at_time` in nanoseconds rather than milliseconds ([#5391](https://github.com/open-chat-labs/open-chat/pull/5391))

## [[2.0.1066](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1066-translations)] - 2024-02-16

### Fixed

- Resend translation payments which failed due to being too old ([#5388](https://github.com/open-chat-labs/open-chat/pull/5388))

## [[2.0.1064](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1064-translations)] - 2024-02-05

### Fixed

- Start job to make pending payments each time a payment is added ([#5379](https://github.com/open-chat-labs/open-chat/pull/5379))
- Trim proposed translations ([#5381](https://github.com/open-chat-labs/open-chat/pull/5381))

## [[2.0.1045](https://github.com/open-chat-labs/open-chat/releases/tag/v2.0.1045-translations)] - 2024-02-05

### Added

- Implement translations API ([#5299](https://github.com/open-chat-labs/open-chat/pull/5299))
- Send periodic OC bot messages to translators ([#5318](https://github.com/open-chat-labs/open-chat/pull/5318))

### Changed

- Only pay user once for translating a given record ([#5312](https://github.com/open-chat-labs/open-chat/pull/5312))
- Simplify translations impl ([#5315](https://github.com/open-chat-labs/open-chat/pull/5315))
