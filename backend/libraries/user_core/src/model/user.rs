use crate::{
    BlockedUsers, ChitEvents, Communities, Community, Contacts, FavouriteChats, GameChitKeys, GroupChat, GroupChats,
    HotGroupExclusions, Membership, MessageActivityEvents, P2PSwaps, PinNumber, PremiumItems, ProfileDocument, Referrals,
    SavedCryptoAccounts, Streak, ThreadsRead, TokenSwaps,
};
use candid::Principal;
use constants::{MAX_WALLET_TOKENS, OPENCHAT_BOT_USER_ID};
use direct_chat::{DirectChat, DirectChats};
use installed_bots::InstalledBots;
use multi_user_canister::{MessageActivityEvent, WalletConfig};
use oc_error_codes::OCErrorCode;
use serde::{Deserialize, Serialize};
use stable_memory_map::BaseKeyPrefix;
use std::collections::HashSet;
use types::{
    Achievement, BotDefinitionUpdate, BotInitiator, BotPermissions, BotUpdated, Chat, ChatId, ChitEvent, ChitEventType,
    CommunityId, MultiUserChat, ReferralStatus, TimestampMillis, Timestamped, UniquePersonProof, UserId,
};

// The state of a single user, many of whom are held in each MultiUser canister.
//
// Any stable memory map entries a user holds are keyed under that user's index, so a `User` must
// only be accessed within its key scope, which `Users` takes care of.
#[derive(Serialize, Deserialize)]
pub struct User {
    pub principal: Principal,
    pub username: Timestamped<String>,
    pub display_name: Timestamped<Option<String>>,
    pub bio: Timestamped<String>,
    pub avatar: ProfileDocument,
    pub profile_background: ProfileDocument,
    pub user_created: TimestampMillis,
    pub suspended: Timestamped<bool>,
    pub referred_by: Option<UserId>,
    #[serde(default)]
    pub hot_group_exclusions: HotGroupExclusions,
    #[serde(default)]
    pub saved_crypto_accounts: SavedCryptoAccounts,
    #[serde(default)]
    pub pin_number: PinNumber,
    pub direct_chats: DirectChats,
    pub favourite_chats: FavouriteChats,
    pub blocked_users: BlockedUsers,
    pub contacts: Contacts,
    pub wallet_config: Timestamped<WalletConfig>,
    #[serde(default)]
    pub message_activity_events: MessageActivityEvents,
    // When the earliest event due to expire in any of the user's direct chats expires, which is
    // when the job to remove the user's expired events next runs
    #[serde(default)]
    pub next_event_expiry: Option<TimestampMillis>,
    #[serde(default)]
    pub chit_events: ChitEvents,
    #[serde(default)]
    pub streak: Streak,
    #[serde(default)]
    pub achievements: HashSet<Achievement>,
    #[serde(default)]
    pub achievements_last_seen: TimestampMillis,
    #[serde(default)]
    pub game_chit_keys: GameChitKeys,
    #[serde(default)]
    pub group_chats: GroupChats,
    #[serde(default)]
    pub communities: Communities,
    #[serde(default)]
    pub diamond_membership_expires_at: Option<TimestampMillis>,
    #[serde(default)]
    pub phone_is_verified: bool,
    #[serde(default)]
    pub storage_limit: u64,
    #[serde(default)]
    pub unique_person_proof: Option<UniquePersonProof>,
    #[serde(default)]
    pub external_achievements: HashSet<String>,
    #[serde(default)]
    pub referrals: Referrals,
    #[serde(default)]
    pub token_swaps: TokenSwaps,
    #[serde(default)]
    pub p2p_swaps: P2PSwaps,
    #[serde(default)]
    pub btc_address: Option<Timestamped<String>>,
    #[serde(default)]
    pub one_sec_address: Option<Timestamped<String>>,
    #[serde(default)]
    pub sol_address: Option<Timestamped<String>>,
    // The ckSOL minter's id of the latest SOL deposit forwarded to the user's wallet, ids being
    // assigned in order, so that each deposit is forwarded once
    #[serde(default)]
    pub latest_sol_deposit_id: Option<u64>,
    // Whether one of the user's SOL deposits has been seen minted, its sweep having left the minter's
    // rent reserve on their deposit address, so that later deposits are charged the lower fee
    #[serde(default)]
    pub sol_deposit_address_funded: bool,
    #[serde(default)]
    pub bots: InstalledBots,
    #[serde(default)]
    pub premium_items: PremiumItems,
}

impl User {
    pub fn new(principal: Principal, username: String, referred_by: Option<UserId>, now: TimestampMillis) -> User {
        User {
            principal,
            username: Timestamped::new(username, now),
            display_name: Timestamped::default(),
            bio: Timestamped::new(String::new(), now),
            avatar: ProfileDocument::default(),
            profile_background: ProfileDocument::default(),
            user_created: now,
            suspended: Timestamped::default(),
            referred_by,
            hot_group_exclusions: HotGroupExclusions::default(),
            saved_crypto_accounts: SavedCryptoAccounts::default(),
            pin_number: PinNumber::default(),
            direct_chats: DirectChats::default(),
            favourite_chats: FavouriteChats::default(),
            blocked_users: BlockedUsers::default(),
            contacts: Contacts::default(),
            wallet_config: Timestamped::default(),
            message_activity_events: MessageActivityEvents::default(),
            next_event_expiry: None,
            chit_events: ChitEvents::default(),
            streak: Streak::default(),
            achievements: HashSet::new(),
            achievements_last_seen: 0,
            game_chit_keys: GameChitKeys::default(),
            group_chats: GroupChats::default(),
            communities: Communities::default(),
            diamond_membership_expires_at: None,
            phone_is_verified: false,
            storage_limit: 0,
            unique_person_proof: None,
            external_achievements: HashSet::new(),
            referrals: Referrals::default(),
            token_swaps: TokenSwaps::default(),
            p2p_swaps: P2PSwaps::default(),
            btc_address: None,
            one_sec_address: None,
            sol_address: None,
            latest_sol_deposit_id: None,
            sol_deposit_address_funded: false,
            bots: InstalledBots::default(),
            premium_items: PremiumItems::default(),
        }
    }

    // Whether the bot may act for this user, whose id is `my_user_id`. Only the user themselves can
    // have a bot act by command, since the bot acts within their own chats.
    pub fn is_bot_permitted(
        &self,
        my_user_id: UserId,
        bot_id: &UserId,
        initiator: &BotInitiator,
        required: BotPermissions,
    ) -> bool {
        if initiator.user().is_some_and(|initiator| initiator != my_user_id) {
            return false;
        }

        // Try to get the installed bot
        let Some(bot) = self.bots.get(bot_id) else {
            return false;
        };

        // Get the granted permissions when initiated by command or API key
        let granted = match initiator {
            BotInitiator::Command(_) => {
                &BotPermissions::union(&bot.permissions, &bot.autonomous_permissions.clone().unwrap_or_default())
            }
            BotInitiator::Autonomous => match bot.autonomous_permissions.as_ref() {
                Some(permissions) => permissions,
                None => return false,
            },
        };

        // The permissions required must be a subset of the permissions granted to the bot
        required.is_subset(granted)
    }

    pub fn handle_bot_definition_updated(&mut self, update: BotDefinitionUpdate, now: TimestampMillis) {
        let bot_id = update.bot_id;

        if self.bots.update_from_definition(update, now) {
            self.apply_bot_update(bot_id, Some(OPENCHAT_BOT_USER_ID), now);
        }
    }

    pub fn update_bot_permissions(
        &mut self,
        bot_id: UserId,
        command_permissions: BotPermissions,
        autonomous_permissions: Option<BotPermissions>,
        now: TimestampMillis,
    ) -> bool {
        if self
            .bots
            .update_permissions(bot_id, command_permissions, autonomous_permissions, now)
        {
            self.apply_bot_update(bot_id, None, now);
            true
        } else {
            false
        }
    }

    // Reinstates the daily claims the user missed, returning how many were and the streak this
    // leaves them with
    pub fn reinstate_missed_daily_claims(&mut self, days_to_reinstate: Vec<u16>, now: TimestampMillis) -> (usize, u16) {
        let daily_claims = self.chit_events.daily_claims();
        let new_events = self
            .streak
            .reinstate_missed_daily_claims(days_to_reinstate, daily_claims, now);
        let count = new_events.len();
        for event in new_events {
            self.chit_events.push(event);
        }
        (count, self.streak.days(now))
    }

    // Removes the bot and the user's chat with it, returning the chat's stable memory prefixes for
    // the caller to garbage collect
    pub fn uninstall_bot(&mut self, bot_id: UserId, now: TimestampMillis) -> Vec<BaseKeyPrefix> {
        self.bots.remove(bot_id, now);
        self.remove_direct_chat(bot_id, now)
            .map(|chat| chat.stable_memory_key_prefixes())
            .unwrap_or_default()
    }

    // Removes the user's chat with `them`, along with its pin and their favourite of it
    pub fn remove_direct_chat(&mut self, them: UserId, now: TimestampMillis) -> Option<DirectChat> {
        self.favourite_chats.remove(&Chat::Direct(them.into()), now);
        self.direct_chats.remove(them.into(), now)
    }

    // Sets the wallet config, keeping at most `MAX_WALLET_TOKENS` distinct tokens in a manual wallet.
    // Any more are dropped rather than the config being rejected, since there are far fewer tokens.
    pub fn set_wallet_config(&mut self, mut config: WalletConfig, now: TimestampMillis) {
        if let WalletConfig::Manual(manual) = &mut config {
            let mut seen = HashSet::new();
            manual.tokens.retain(|token| seen.insert(*token));
            manual.tokens.truncate(MAX_WALLET_TOKENS);
        }
        self.wallet_config = Timestamped::new(config, now);
    }

    fn apply_bot_update(&mut self, bot_id: UserId, updated_by: Option<UserId>, now: TimestampMillis) {
        // The user may have deleted their chat with the bot while keeping it installed
        let Some(mut chat) = self.direct_chats.get_mut(&bot_id.into()) else {
            return;
        };

        // Push a chat event
        if let Some(updated_by) = updated_by {
            chat.push_bot_updated_event(
                BotUpdated {
                    user_id: bot_id,
                    updated_by,
                },
                now,
            );
        }

        // Re-apply event subscriptions given the changes to permissions and/or subscriptions
        let bot = self.bots.get(&bot_id).unwrap();

        let permissions = &bot.autonomous_permissions.clone().unwrap_or_default();
        let permitted_categories = permissions.permitted_chat_event_categories_to_read();
        let subscriptions = bot.default_subscriptions.clone().unwrap_or_default();

        chat.subscribe_bot_to_events(bot_id, subscriptions.chat, &permitted_categories);
    }

    pub fn membership(&self, now: TimestampMillis) -> Membership {
        Membership::new(self.diamond_membership_expires_at, now)
    }

    // Removes the group, returning the prefix of its entries in the stable memory map, which the
    // caller garbage collects
    pub fn remove_group(&mut self, chat_id: ChatId, now: TimestampMillis) -> Option<(GroupChat, BaseKeyPrefix)> {
        self.favourite_chats.remove(&Chat::Group(chat_id), now);
        self.hot_group_exclusions.add(chat_id, None, now);
        let group = self.group_chats.remove(chat_id, now)?;
        Some((group, ThreadsRead::stable_memory_key_prefix(MultiUserChat::Group(chat_id))))
    }

    // Removes the community, returning the prefixes of its channels' entries in the stable memory
    // map, which the caller garbage collects
    pub fn remove_community(
        &mut self,
        community_id: CommunityId,
        now: TimestampMillis,
    ) -> Option<(Community, Vec<BaseKeyPrefix>)> {
        let community = self.communities.remove(community_id, now)?;
        let mut prefixes = Vec::new();
        for channel_id in community.channels.keys() {
            self.favourite_chats.remove(&Chat::Channel(community_id, *channel_id), now);
            prefixes.push(ThreadsRead::stable_memory_key_prefix(MultiUserChat::Channel(
                community_id,
                *channel_id,
            )));
        }
        Some((community, prefixes))
    }

    pub fn verify_not_suspended(&self) -> Result<(), OCErrorCode> {
        if self.suspended.value { Err(OCErrorCode::InitiatorSuspended) } else { Ok(()) }
    }

    // Blocks the user, returning false if they already were. The caller refuses a User canister's
    // id, which users had before being migrated to MultiUser canisters, and tells the LocalUserIndex
    // (`UserBlocked`) if the user is newly blocked.
    pub fn block_user(&mut self, user_id: UserId, now: TimestampMillis) -> bool {
        self.blocked_users.block(user_id, now)
    }

    // Unblocks the user, returning false if they weren't blocked. The caller tells the LocalUserIndex
    // (`UserUnblocked`) if the user is newly unblocked.
    pub fn unblock_user(&mut self, user_id: UserId, now: TimestampMillis) -> bool {
        self.blocked_users.unblock(user_id, now)
    }

    pub fn has_blocked(&self, user_id: UserId) -> bool {
        self.blocked_users.contains(&user_id)
    }

    // Awards the achievement along with its CHIT, returning false if the user already had it. The
    // caller tells the LocalUserIndex of the user's new CHIT balance.
    pub fn award_achievement(&mut self, achievement: Achievement, now: TimestampMillis) -> bool {
        if self.achievements.insert(achievement) {
            self.chit_events.push(ChitEvent {
                amount: achievement.chit_reward() as i32,
                timestamp: now,
                reason: ChitEventType::Achievement(achievement),
            });
            true
        } else {
            false
        }
    }

    // Awards the external achievement along with its CHIT, returning whether it was newly awarded
    pub fn award_external_achievement(&mut self, name: String, chit_reward: u32, now: TimestampMillis) -> bool {
        if self.external_achievements.insert(name.clone()) {
            self.chit_events.push(ChitEvent {
                amount: chit_reward as i32,
                timestamp: now,
                reason: ChitEventType::ExternalAchievement(name),
            });
            true
        } else {
            false
        }
    }

    // Records the status a user this user referred has reached, as sent in a
    // `SetReferralStatus` event, returning whether CHIT was awarded for it
    pub fn set_referral_status(&mut self, user_id: UserId, status: ReferralStatus, now: TimestampMillis) -> bool {
        let chit_reward = self.referrals.set_status(user_id, status, now);
        let mut rewarded = false;

        if chit_reward > 0 {
            self.chit_events.push(ChitEvent {
                amount: chit_reward as i32,
                timestamp: now,
                reason: ChitEventType::Referral(status),
            });
            rewarded = true;
        }

        if let Some(achievement) = match self.referrals.total_verified() {
            1 => Some(Achievement::Referred1stUser),
            3 => Some(Achievement::Referred3rdUser),
            10 => Some(Achievement::Referred10thUser),
            20 => Some(Achievement::Referred20thUser),
            50 => Some(Achievement::Referred50thUser),
            _ => None,
        } {
            rewarded |= self.award_achievement(achievement, now);
        }

        rewarded
    }

    // Adds an event to the user's message activity feed, unless it was caused by a user they have
    // blocked
    pub fn push_message_activity(&mut self, event: MessageActivityEvent, now: TimestampMillis) {
        if event.user_id.is_none_or(|user_id| !self.blocked_users.contains(&user_id)) {
            self.message_activity_events.push(event, now);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ic_stable_structures::DefaultMemoryImpl;
    use ic_stable_structures::memory_manager::{MemoryId, MemoryManager};
    use multi_user_canister::ManualWallet;

    use types::{CanisterId, UserType};

    // Invariant: a bot acts by command for a user only when that user initiated the command
    #[test]
    fn bot_commands_are_only_permitted_when_initiated_by_the_user_themselves() {
        let me: UserId = Principal::from_slice(&[1; 10]).into();
        let other: UserId = Principal::from_slice(&[2; 10]).into();
        let bot: UserId = Principal::from_slice(&[3; 10]).into();
        let permissions = BotPermissions::text_only();
        let mut user = User::new(Principal::from_slice(&[1]), "user".to_string(), None, 0);
        user.bots.add(bot, me, permissions.clone(), None, None, 0);

        let command = |initiator| {
            BotInitiator::Command(types::BotCommand {
                name: "echo".to_string(),
                args: Vec::new(),
                initiator,
                meta: None,
            })
        };

        assert!(user.is_bot_permitted(me, &bot, &command(me), permissions.clone()));
        assert!(!user.is_bot_permitted(me, &bot, &command(other), permissions.clone()));

        // Nor is an access token issued for the command of anyone else
        let token_args = |initiator| {
            types::c2c_can_issue_access_token::AccessTypeArgs::BotActionByCommand(
                types::c2c_can_issue_access_token::BotActionByCommandArgs {
                    bot_id: bot,
                    initiator,
                    initiator_role: Default::default(),
                    requested_permissions: permissions.clone(),
                },
            )
        };
        assert!(crate::queries::c2c_can_issue_access_token(&user, me, &token_args(me)));
        assert!(!crate::queries::c2c_can_issue_access_token(&user, me, &token_args(other)));
    }

    #[test]
    fn manual_wallet_tokens_are_deduplicated_and_limited() {
        let mut user = User::new(Principal::from_slice(&[1]), "user".to_string(), None, 0);
        let token = |i: u32| CanisterId::from_slice(&i.to_be_bytes());
        let tokens: Vec<_> = (0..MAX_WALLET_TOKENS as u32 + 10)
            .flat_map(|i| [token(i), token(i)])
            .collect();

        user.set_wallet_config(WalletConfig::Manual(ManualWallet { tokens }), 10);

        let WalletConfig::Manual(manual) = &user.wallet_config.value else {
            panic!("Not a manual wallet");
        };
        assert_eq!(manual.tokens, (0..MAX_WALLET_TOKENS as u32).map(token).collect::<Vec<_>>());
        assert_eq!(user.wallet_config.timestamp, 10);
    }

    #[test]
    fn removing_a_direct_chat_removes_its_pin_and_favourite() {
        let memory = MemoryManager::init(DefaultMemoryImpl::default());
        stable_memory_map::init_with_small_entries_map(memory.get(MemoryId::new(1)), memory.get(MemoryId::new(2)));
        let me: UserId = Principal::from_slice(&[1; 10]).into();
        let them: UserId = Principal::from_slice(&[2; 10]).into();
        let mut user = User::new(Principal::from_slice(&[1]), "user".to_string(), None, 0);
        user.direct_chats.get_or_create(me, them, UserType::User, || 1, 10);
        user.direct_chats.pin(them.into(), 20).unwrap();
        user.favourite_chats.pin(Chat::Direct(them.into()), 20).unwrap();

        assert!(user.remove_direct_chat(them, 30).is_some());

        assert!(user.direct_chats.pinned_chats().is_empty());
        assert!(user.favourite_chats.is_empty());
        assert!(user.favourite_chats.pinned().is_empty());
        assert!(user.remove_direct_chat(them, 40).is_none());
    }
}
