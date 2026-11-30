use serde::{Deserialize, Serialize};
use ts_export::ts_export;
use types::{ChannelId, MessageId, MessageIndex, ReportReason, UnitResult};

#[ts_export(community, report_message)]
#[derive(Serialize, Deserialize, Debug)]
pub struct Args {
    pub channel_id: ChannelId,
    pub thread_root_message_index: Option<MessageIndex>,
    pub message_id: MessageId,
    pub delete: bool,
    // The reporter asserts the message contains child sexual abuse content: the auto-sanction
    // (quarantine + delete + suspend) is applied immediately, ahead of the human verdict
    #[serde(default)]
    pub csam: bool,
    // Why the reporter reported the message. Optional so that older clients can still report
    #[serde(default)]
    #[ts(optional)]
    pub reason: Option<ReportReason>,
}

pub type Response = UnitResult;
