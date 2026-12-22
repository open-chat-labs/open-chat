use serde::{Deserialize, Serialize};
use types::{MessageIndex, PinnedMessage, TimestampMillis, UserId};

// A pinned message, when it was pinned and who pinned it (not recorded for messages pinned before
// the pinner was). Ordered by when it was pinned.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct PinnedMessageInternal {
    pub timestamp: TimestampMillis,
    pub message_index: MessageIndex,
    pub pinned_by: Option<UserId>,
}

impl From<&PinnedMessageInternal> for PinnedMessage {
    fn from(value: &PinnedMessageInternal) -> Self {
        PinnedMessage {
            message_index: value.message_index,
            timestamp: value.timestamp,
            pinned_by: value.pinned_by,
        }
    }
}
