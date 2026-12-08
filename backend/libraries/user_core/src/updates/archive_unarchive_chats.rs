use crate::Channel;
use crate::User;
use multi_user_canister::archive_unarchive_chats::{Response::*, *};
use oc_error_codes::OCErrorCode;
use types::{Chat, TimestampMillis, Timestamped};

pub fn archive_unarchive_chats(user: &mut User, args: Args, now: TimestampMillis) -> Response {
    let chats_to_update = args.to_archive.len() + args.to_unarchive.len();

    let to_archive = args.to_archive.into_iter().map(|chat| (chat, true));
    let to_unarchive = args.to_unarchive.into_iter().map(|chat| (chat, false));
    let chats_not_found: Vec<_> = to_archive
        .chain(to_unarchive)
        .filter(|(chat, archive)| !update_chat(user, chat, *archive, now))
        .map(|(chat, _)| chat)
        .collect();

    if chats_not_found.is_empty() {
        Success
    } else if chats_not_found.len() == chats_to_update {
        Error(OCErrorCode::NoChange.into())
    } else {
        PartialSuccess(PartialSuccessResult { chats_not_found })
    }
}

// Returns whether the chat was found. An archived chat is also unpinned.
fn update_chat(user: &mut User, chat: &Chat, archive: bool, now: TimestampMillis) -> bool {
    let found = match chat {
        Chat::Direct(chat_id) => {
            let found = if let Some(mut direct_chat) = user.direct_chats.get_mut(chat_id) {
                direct_chat.archived = Timestamped::new(archive, now);
                true
            } else {
                false
            };
            if found && archive {
                user.direct_chats.unpin(chat_id, now);
            }
            found
        }
        Chat::Group(chat_id) => {
            let found = if let Some(mut group) = user.group_chats.get_mut(chat_id) {
                group.archived = Timestamped::new(archive, now);
                true
            } else {
                false
            };
            if found && archive {
                user.group_chats.unpin(chat_id, now);
            }
            found
        }
        // The user's record of a community holds a channel only once something in it has been
        // marked read, or the user joined it through the local user index. A channel they created
        // or were joined to by the community isn't there yet, so archiving adds it, as marking it
        // read would. Unarchiving one that isn't there succeeds without adding it, since it isn't
        // archived.
        Chat::Channel(community_id, channel_id) => match user.communities.get_mut(community_id) {
            Some(mut community) => {
                if archive {
                    community
                        .channels
                        .entry(*channel_id)
                        .or_insert_with(|| Channel::new(*channel_id))
                        .archived = Timestamped::new(true, now);
                    community.unpin(channel_id, now);
                } else if let Some(channel) = community.channels.get_mut(channel_id) {
                    channel.archived = Timestamped::new(false, now);
                }
                true
            }
            None => false,
        },
    };

    if found && archive {
        user.favourite_chats.unpin(chat, now);
    }

    found
}
