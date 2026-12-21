import {
    anythingUnread,
    defaultChat,
    ROLE_NONE,
    selectedChatIdStore,
    selectedCommunitySummaryStore,
    type CombinedUnreadCounts,
    type CommunityIdentifier,
    type CommunitySummary,
    type MessageFormatter,
    type OpenChat,
} from "@client";
import type { MenuItem } from "@openchat/ui/src/lib/types";
import type { PendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
import { signInFirst } from "@src/logic/auth/guestPass";
import {
    communityDetailsPermissions,
    communityMenuPermissions,
} from "@src/logic/groupOrCommunity/detailsPermissions";
import { tick } from "svelte";
import type { DialogStack } from "../../shell/dialogStack.svelte";
import type { LocalDialog } from "../app/dialogs";
import { freezeItem } from "../conversation/chatMenu";
import { communityHeaderMenu } from "./chatList.adapter";

// A community's menu: the chat list header's, and its pin's on the rail (#10801).

/**
 * The community's menu items (communityHeaderMenu), with the user's rights in it and what its
 * channels have `unread` (none known is nothing unread).
 */
export function communityMenuItems(
    client: OpenChat,
    community: CommunitySummary,
    anon: boolean,
    platformModerator: boolean,
    unread: CombinedUnreadCounts | undefined,
    label: (key: string) => string,
): (MenuItem & { id: string })[] {
    return communityHeaderMenu({
        ...communityMenuPermissions(client, community),
        member: community.membership.role !== ROLE_NONE,
        anyUnread: unread !== undefined && anythingUnread(unread),
        canManageUserGroups: communityDetailsPermissions(client, community, anon)
            .canManageUserGroups,
        moderation: platformModerator ? { frozen: community.frozen } : undefined,
        label,
    });
}

/**
 * Whether the item opens a dialog that needs its community open (Manage, a new channel or user
 * group read the selected community).
 */
export function opensOverCommunity(item: string): boolean {
    switch (item) {
        case "members":
        case "invite":
        case "editCommunity":
        case "newChannel":
        case "embedChannel":
        case "newUserGroup":
            return true;
        default:
            return false;
    }
}

/** What picking one of the community's menu items does. */
export function pickCommunityMenuItem(
    client: OpenChat,
    community: CommunitySummary,
    item: string,
    dialogs: DialogStack<LocalDialog>,
    pendingToasts: PendingToastHost | undefined,
    formatter: MessageFormatter,
): void {
    switch (item) {
        case "markAllRead":
            // a guest has read nothing: they're asked to sign in (logic/auth/guestPass)
            if (signInFirst(client)) return;
            client.markAllReadForCommunity(community.id);
            break;
        case "members":
            dialogs.open({ kind: "manage", target: community.id, section: "members" });
            break;
        case "newChannel":
        case "embedChannel":
            dialogs.open({
                kind: "new_channel",
                communityId: community.id,
                embedded: item === "embedChannel",
            });
            break;
        case "newUserGroup":
            dialogs.open({ kind: "user_group", communityId: community.id, mode: "create" });
            break;
        case "invite":
            dialogs.open({ kind: "manage", target: community.id, section: "invite" });
            break;
        // a platform moderator's (TODO(design): no place for it in the design), here only: a
        // channel's menu doesn't offer it (the user's decision, 2026-11-12). Freezing asks
        // first; unfreezing runs in a pending toast
        case "freezeCommunity":
        case "unfreezeCommunity":
            freezeItem(
                client,
                { kind: "community", id: community.id },
                community.name,
                item === "freezeCommunity",
                dialogs,
                pendingToasts,
                formatter,
            );
            break;
        case "editCommunity":
            dialogs.open({ kind: "manage", target: community.id, section: "main" });
            break;
        case "delete":
        case "leave":
            dialogs.open({
                kind: "leave_or_delete",
                action: {
                    kind: item === "delete" ? "delete_community" : "leave_community",
                    id: community.id,
                },
                name: community.name,
            });
            break;
    }
}

/**
 * The community once it's open, after a navigation to it, with the channel it opens on picked
 * (the router's redirect to it closes the dialogs, so a dialog opened before then would go):
 * undefined if the user went elsewhere first, or it didn't open within `timeoutMs`.
 */
export function communityOpened(
    id: CommunityIdentifier,
    timeoutMs = 10_000,
): Promise<CommunitySummary | undefined> {
    return new Promise((resolve) => {
        let reached = false;
        let done = false;
        const unsubscribes: (() => void)[] = [];
        const finish = (community: CommunitySummary | undefined) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            unsubscribes.forEach((u) => u());
            resolve(community);
        };
        const check = async () => {
            if (done) return;
            const community = selectedCommunitySummaryStore.value;
            if (community?.id.communityId !== id.communityId) {
                if (reached) finish(undefined);
                return;
            }
            reached = true;
            const chat = selectedChatIdStore.value;
            const settled =
                (chat?.kind === "channel" && chat.communityId === id.communityId) ||
                defaultChat(community.channels, undefined) === undefined;
            if (!settled) return;
            // what else this change sets off (Back's popstate closing the dialogs) goes first
            await tick();
            finish(
                selectedCommunitySummaryStore.value?.id.communityId === id.communityId
                    ? selectedCommunitySummaryStore.value
                    : undefined,
            );
        };
        const timer = setTimeout(() => finish(undefined), timeoutMs);
        unsubscribes.push(
            selectedCommunitySummaryStore.subscribe(() => void check()),
            selectedChatIdStore.subscribe(() => void check()),
        );
        if (done) unsubscribes.forEach((u) => u());
    });
}
