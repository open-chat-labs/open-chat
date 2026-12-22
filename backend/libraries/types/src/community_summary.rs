use crate::user_groups::UserGroupSummary;
use crate::{
    AccessGateConfig, CanisterId, ChannelId, ChatMetrics, CommunityCanisterChannelSummary,
    CommunityCanisterChannelSummaryUpdates, CommunityId, CommunityPermissions, CommunityRole, EventIndex, FrozenGroupInfo,
    GateCheckFailedReason, OptionUpdate, TimestampMillis, is_default,
};
use candid::CandidType;
use oc_error_codes::OCError;
use serde::{Deserialize, Serialize};
use ts_export::ts_export;

#[ts_export]
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CommunityCanisterCommunitySummary {
    pub community_id: CommunityId,
    pub local_user_index_canister_id: CanisterId,
    pub last_updated: TimestampMillis,
    // When the details returned by `selected_initial` last changed. Unlike `last_updated` this
    // doesn't move on with each message in each channel, so a client can tell whether the details
    // it holds are still up to date. Not set by canisters which predate it.
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<TimestampMillis>", optional)]
    pub details_last_updated: TimestampMillis,
    // Not set by canisters which predate it
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<TimestampMillis>", optional)]
    pub date_created: TimestampMillis,
    pub name: String,
    pub description: String,
    pub avatar_id: Option<u128>,
    pub banner_id: Option<u128>,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<bool>", optional)]
    pub is_public: bool,
    pub member_count: u32,
    pub permissions: CommunityPermissions,
    pub frozen: Option<FrozenGroupInfo>,
    pub gate_config: Option<AccessGateConfig>,
    pub primary_language: String,
    pub latest_event_index: EventIndex,
    pub channels: Vec<CommunityCanisterChannelSummary>,
    pub membership: Option<CommunityMembership>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<UserGroupSummary>>", optional)]
    pub user_groups: Vec<UserGroupSummary>,
    pub is_invited: Option<bool>,
    pub metrics: ChatMetrics,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<bool>", optional)]
    pub verified: bool,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<u32>", optional)]
    pub moderation_flags: u32,
}

// Joining a channel of a community the user wasn't in joined them to the community, but not the
// channel
#[ts_export]
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct JoinedCommunityNotChannel {
    pub community: CommunityCanisterCommunitySummary,
    pub channel_failure: JoinChannelFailure,
}

#[ts_export]
#[derive(Serialize, Deserialize, Clone, Debug)]
pub enum JoinChannelFailure {
    GateCheckFailed(GateCheckFailedReason),
    Error(OCError),
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug)]
pub struct CommunityMembership {
    pub joined: TimestampMillis,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<CommunityRole>", optional)]
    pub role: CommunityRole,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<bool>", optional)]
    pub rules_accepted: bool,
    pub display_name: Option<String>,
    #[serde(default, skip_serializing_if = "is_default")]
    #[ts(as = "Option<bool>", optional)]
    pub lapsed: bool,
}

#[ts_export]
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CommunityCanisterCommunitySummaryUpdates {
    pub community_id: CommunityId,
    pub last_updated: TimestampMillis,
    // As in `CommunityCanisterCommunitySummary`. Always sent by canisters which support it.
    pub details_last_updated: Option<TimestampMillis>,
    pub name: Option<String>,
    pub description: Option<String>,
    #[serde(default, skip_serializing_if = "OptionUpdate::is_empty")]
    #[ts(as = "Option<crate::OptionUpdateU128>", optional)]
    pub avatar_id: OptionUpdate<u128>,
    #[serde(default, skip_serializing_if = "OptionUpdate::is_empty")]
    #[ts(as = "Option<crate::OptionUpdateU128>", optional)]
    pub banner_id: OptionUpdate<u128>,
    pub is_public: Option<bool>,
    pub member_count: Option<u32>,
    pub permissions: Option<CommunityPermissions>,
    #[serde(default, skip_serializing_if = "OptionUpdate::is_empty")]
    #[ts(as = "Option<crate::OptionUpdateFrozenGroupInfo>", optional)]
    pub frozen: OptionUpdate<FrozenGroupInfo>,
    #[serde(default, skip_serializing_if = "OptionUpdate::is_empty")]
    #[ts(as = "Option<crate::OptionUpdateAccessGateConfig>", optional)]
    pub gate_config: OptionUpdate<AccessGateConfig>,
    pub primary_language: Option<String>,
    pub latest_event_index: Option<EventIndex>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<CommunityCanisterChannelSummary>>", optional)]
    pub channels_added: Vec<CommunityCanisterChannelSummary>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<CommunityCanisterChannelSummaryUpdates>>", optional)]
    pub channels_updated: Vec<CommunityCanisterChannelSummaryUpdates>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<ChannelId>>", optional)]
    pub channels_removed: Vec<ChannelId>,
    pub membership: Option<CommunityMembershipUpdates>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<UserGroupSummary>>", optional)]
    pub user_groups: Vec<UserGroupSummary>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(as = "Option<Vec<u32>>", optional)]
    pub user_groups_deleted: Vec<u32>,
    pub metrics: Option<ChatMetrics>,
    pub verified: Option<bool>,
    pub moderation_flags: Option<u32>,
}

#[ts_export]
#[derive(CandidType, Serialize, Deserialize, Clone, Debug)]
pub struct CommunityMembershipUpdates {
    pub role: Option<CommunityRole>,
    pub rules_accepted: Option<bool>,
    #[serde(default, skip_serializing_if = "OptionUpdate::is_empty")]
    #[ts(as = "Option<crate::OptionUpdateString>", optional)]
    pub display_name: OptionUpdate<String>,
    pub lapsed: Option<bool>,
}
