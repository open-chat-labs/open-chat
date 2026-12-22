<!-- Someone's profile card, opened by a name clicked in a message (`<profile-link>`): their name,
     avatar, cover, bio, when they were last online, when they joined, their CHIT, their Diamond,
     streak and CHIT badges and their roles where the card was opened, with Block / Unblock where
     the card was opened, the Chat button, and suspend / unsuspend for platform moderators. Your own
     card has a way to your profile instead. Opened from your DM
     with them (`dmTab`), it has Profile / This chat tabs with the DM's mute, favourite and
     disappearing messages, as the design's DM profile. -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        buildUserBackgroundUrl,
        lastOnlineStatus,
        chatListScopeStore,
        chatSummariesListStore,
        currentUserIdStore,
        favouritesStore,
        OpenChat,
        selectedChatSummaryStore,
        platformModeratorStore,
        publish,
        selectedChatMembersStore,
        selectedChatWebhooksStore,
        selectedCommunityMembersStore,
        userBadges,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import UserDialog from "@openchat/ui/src/features/components/UserDialog.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { profileCardChat, profileCardRoles } from "@src/logic/profile/profileCard";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { askToSignIn } from "@src/logic/auth/guestPass";
    import { chatWithRoute } from "@src/logic/appEvents/appEvents";
    import {
        profileModeratorAction,
        unsuspend as unsuspendAction,
    } from "@src/logic/moderation/chatModeration";
    import { getPendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
    import { runInPendingToast } from "../../shell/pendingToast";
    import { ProfileCardBlock, ProfileCardData } from "@src/logic/profile/profileCardData.svelte";
    import { disableChit } from "@src/stores/settings";
    import { blobUrlPattern } from "@src/utils/openchatClient";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { ttlDurationId } from "@src/logic/chats/disappearingMessages";
    import { favouriteDm, muteDm, setDmDisappearing } from "@src/logic/chats/dmSettings";
    import { OFFERED_MUTE_SPANS } from "@src/logic/chats/muteChat";
    import { userDialogLoadingProps, userDialogProps } from "./user.adapter";
    import { profileAvatarUrl } from "@src/logic/profile/profileAvatar";

    let { dialog, onClose, dialogs }: DialogProps<Extract<LocalDialog, { kind: "user" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    // the card's user is fixed for its life: another name opens another card
    const userId = dialog.userId;
    const card = new ProfileCardData(client, userId, onClose, dialog.shown);

    const [lastSeen, online] = $derived(lastOnlineStatus($_, Date.now(), card.lastOnline));

    const isMe = $derived(userId === $currentUserIdStore);

    // as the users store has it, so a moderator's suspend or unsuspend shows at once; the card's
    // own copy of the user is loaded once
    const suspended = $derived(
        $allUsersStore.get(userId)?.suspended ?? card.user?.suspended ?? false,
    );

    // their name where the card was opened: a community display name in a community
    const name = $derived(
        client.getDisplayName(
            userId,
            dialog.inGlobalContext ? undefined : $selectedCommunityMembersStore,
            dialog.inGlobalContext ? undefined : $selectedChatWebhooksStore,
        ),
    );

    // their roles in the chat the card was opened over, not on their global profile
    const roles = $derived(
        dialog.inGlobalContext
            ? []
            : profileCardRoles(
                  userId,
                  $selectedChatSummaryStore,
                  $selectedChatMembersStore,
                  $selectedCommunityMembersStore,
              ),
    );

    const userProps = $derived.by(() => {
        const { user, profile } = card;
        if (user === undefined || profile === undefined) return undefined;
        const badges = userBadges(
            {
                diamondStatus: user.diamondStatus,
                streak: user.streak,
                chitEarned: user.totalChitEarned,
            },
            $disableChit,
        );
        return userDialogProps({
            name,
            profile,
            userId,
            avatarUrl: profileAvatarUrl(blobUrlPattern, userId, profile.avatarId),
            coverUrl: buildUserBackgroundUrl(blobUrlPattern, userId, profile.backgroundId),
            online,
            suspended,
            lastSeen,
            joined: client.toMonthYearString(new Date(Number(profile.created))),
            chit: badges.chit,
            roles: roles.map((role) => interpolateNewUi($_, role)),
        });
    });

    // their Diamond, streak and CHIT badges after the name, as the users store has them (the card's
    // own copy of the user is loaded once), the same object while they're the same; none till the
    // card's loaded
    const keepBadges = badgeKeeper();
    const shownBadges = $derived(
        userProps === undefined
            ? null
            : keepBadges(userId, badgeData($allUsersStore.get(userId) ?? card.user, $disableChit)),
    );

    // the DM it was opened from, while it's still the open chat
    const dm = $derived(
        dialog.dmTab !== undefined &&
            $selectedChatSummaryStore?.kind === "direct_chat" &&
            $selectedChatSummaryStore.them.userId === userId
            ? $selectedChatSummaryStore
            : undefined,
    );

    const cardBlock = new ProfileCardBlock(client, userId, dialog.inGlobalContext);
    const block = $derived(cardBlock.current);

    // UserDialog shows its own error when the promise rejects
    async function blockUser() {
        if (block.kind !== "block" || !(await client.blockUserInContext(block.context, userId))) {
            throw new Error("block failed");
        }
    }

    async function unblockUser() {
        if (
            block.kind !== "unblock" ||
            !(await client.unblockUserInContext(block.context, userId))
        ) {
            throw new Error("unblock failed");
        }
    }

    // a guest is asked to sign in, staying where they are, and the DM opens once they have
    // (logic/auth/guestPass)
    function chat() {
        onClose();
        const chatId = profileCardChat(dialog);
        if ($anonUserStore) {
            askToSignIn(
                client,
                chatWithRoute(chatId, chatSummariesListStore.value, chatListScopeStore.value),
            );
        } else {
            publish("chatWith", chatId);
        }
    }

    // your own card's way to your profile and settings (?profile)
    function openProfile() {
        onClose();
        publish("profile");
    }

    // the app's pending toast, which outlasts the card: "Un-suspending …", then how it went
    const pendingToasts = getPendingToastHost();

    function unsuspend() {
        void runInPendingToast(
            pendingToasts,
            unsuspendAction(client, userId, allUsersStore.value),
            $_,
        );
    }

    // the suspend dialog takes the card's place over the same backdrop, with a back arrow to it,
    // which shows the card again at once, as it was (`shown`)
    function suspend() {
        const back = { ...dialog, shown: card.shown };
        dialogs.handOff(dialog, { kind: "suspend_user", userId, card: back });
    }

    // TODO(design): the design has no place for a moderator's suspend / unsuspend
    const moderatorKind = $derived(
        profileModeratorAction(
            $platformModeratorStore,
            card.user === undefined ? undefined : suspended,
        ),
    );
    const moderatorAction = $derived(
        moderatorKind === undefined
            ? undefined
            : moderatorKind === "unsuspend"
              ? { label: $_("unsuspendUser"), onAction: unsuspend }
              : { label: $_("suspendUser"), onAction: suspend, handOff: true },
    );
</script>

<!-- open at once: in its loading state until their profile is in (#10779), where nothing showed;
     the same dialog then fills in, so it neither closes nor opens again -->
<UserDialog
    {...userProps ?? userDialogLoadingProps(userId, !$disableChit)}
    isSelf={isMe}
    userBadges={shownBadges}
    userBadgesMine={isMe}
    blocked={block.kind === "unblock"}
    onBlock={block.kind === "block" ? blockUser : undefined}
    onUnblock={block.kind === "unblock" ? unblockUser : undefined}
    onMessage={dialog.chatButton && !isMe ? chat : undefined}
    {moderatorAction}
    profileAction={isMe ? { label: $_("profile.card.edit"), onAction: openProfile } : undefined}
    dmTabs={dm !== undefined}
    initialTab={dialog.dmTab}
    muted={dm?.membership.notificationsMuted ? "always" : null}
    fav={dm !== undefined && $favouritesStore.has(dm.id)}
    disappearOn={dm?.eventsTTL !== undefined}
    disappearAfter={ttlDurationId(dm?.eventsTTL)}
    muteSpans={OFFERED_MUTE_SPANS}
    onMuteChange={dm && ((key) => dm && muteDm(client, dm, key !== null, $_))}
    onToggleFavourite={dm && ((fav) => dm && favouriteDm(client, dm, fav))}
    onDisappearChange={dm && ((setting) => dm && setDmDisappearing(client, dm, setting))}
    onCancel={onClose}
>
    {#snippet aboutContent()}
        <Markdown inline={false} text={userProps?.about ?? ""} />
    {/snippet}
</UserDialog>
