use ic_principal::Principal;
use oc_error_codes::OCError;
use serde::{Deserialize, Serialize};
use types::{
    ChannelId, CommunityCanisterChannelSummary, CommunityCanisterCommunitySummary, GateCheckFailedReason,
    JoinedCommunityNotChannel, TimestampMillis, UniquePersonProof, UserId, UserType, VerifiedCredentialGateArgs,
};

#[derive(Serialize, Deserialize, Debug)]
pub struct Args {
    pub user_id: UserId,
    pub principal: Principal,
    pub channel_id: ChannelId,
    pub invite_code: Option<u64>,
    pub referred_by: Option<UserId>,
    pub is_platform_moderator: bool,
    pub user_type: UserType,
    pub diamond_membership_expires_at: Option<TimestampMillis>,
    pub verified_credential_args: Option<VerifiedCredentialGateArgs>,
    pub unique_person_proof: Option<UniquePersonProof>,
    #[serde(default)]
    pub total_chit_earned: i32,
    pub composite_gate_index: Option<u8>,
    // The ids the user had before being migrated to a MultiUser canister, ordered oldest first
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub previous_user_ids: Vec<UserId>,
}

#[derive(Serialize, Deserialize, Debug)]
pub enum Response {
    Success(Box<CommunityCanisterChannelSummary>),
    SuccessJoinedCommunity(Box<CommunityCanisterCommunitySummary>),
    AlreadyInChannel(Box<CommunityCanisterChannelSummary>),
    GateCheckFailed(GateCheckFailedReason),
    Error(OCError),
    // Every LocalUserIndex must handle this before a community returns it
    JoinedCommunityNotChannel(Box<JoinedCommunityNotChannel>),
}
