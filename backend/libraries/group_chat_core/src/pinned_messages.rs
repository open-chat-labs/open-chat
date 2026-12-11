use serde::{Deserialize, Serialize};
use types::{MessageIndex, PinnedMessage, TimestampMillis, UserId};

// A pinned message, when it was pinned and who pinned it (not recorded for messages pinned before
// the pinner was). Ordered by when it was pinned.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(from = "PinnedMessageInternalCombined")]
pub struct PinnedMessageInternal {
    pub timestamp: TimestampMillis,
    pub message_index: MessageIndex,
    pub pinned_by: Option<UserId>,
}

// TODO remove once released: state from before the pinner was recorded holds the pinned messages
// as (timestamp, message index) pairs
#[derive(Deserialize)]
#[serde(untagged)]
enum PinnedMessageInternalCombined {
    Old((TimestampMillis, MessageIndex)),
    New {
        timestamp: TimestampMillis,
        message_index: MessageIndex,
        pinned_by: Option<UserId>,
    },
}

impl From<PinnedMessageInternalCombined> for PinnedMessageInternal {
    fn from(value: PinnedMessageInternalCombined) -> Self {
        match value {
            PinnedMessageInternalCombined::Old((timestamp, message_index)) => PinnedMessageInternal {
                timestamp,
                message_index,
                pinned_by: None,
            },
            PinnedMessageInternalCombined::New {
                timestamp,
                message_index,
                pinned_by,
            } => PinnedMessageInternal {
                timestamp,
                message_index,
                pinned_by,
            },
        }
    }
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    // Invariant (#10838): the pinned messages in state from before the pinner was recorded still
    // load after an upgrade, in the order they were pinned, without a pinner
    #[test]
    fn pinned_messages_from_before_the_pinner_was_recorded_still_load() {
        let old: BTreeSet<(TimestampMillis, MessageIndex)> = [(40, 1.into()), (30, 2.into())].into();

        let loaded: BTreeSet<PinnedMessageInternal> = msgpack::deserialize_then_unwrap(&msgpack::serialize_then_unwrap(&old));

        let pin = |timestamp, message_index: u32| PinnedMessageInternal {
            timestamp,
            message_index: message_index.into(),
            pinned_by: None,
        };
        assert_eq!(loaded.into_iter().collect::<Vec<_>>(), vec![pin(30, 2), pin(40, 1)]);
    }
}
