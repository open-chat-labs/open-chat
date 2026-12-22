<!-- The right column's panel for a DM: the other person (avatar, name, bio, when they joined, their
     CHIT), mute, favourite, disappearing messages and block. Changes apply at once, and DmPanel
     rolls a field back with its own error when the change fails. -->
<script lang="ts">
    import {
        allUsersStore,
        blockedUsersStore,
        buildUserBackgroundUrl,
        currentUserIdStore,
        favouritesStore,
        lastOnlineStatus,
        OpenChat,
        selectedChatSummaryStore,
        userBadges,
        type DirectChatSummary,
    } from "@client";
    import DmPanel from "@openchat/ui/src/features/components/DmPanel.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { ProfileCardData } from "@src/logic/profile/profileCardData.svelte";
    import { disableChit } from "@src/stores/settings";
    import { blobUrlPattern } from "@src/utils/openchatClient";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { closeRightColumn } from "../app/rightPanel";
    import type { RightRegion, ScreenProps } from "../app/screens";
    import { dmChatProps, dmLoadingProps, dmPanelProps } from "./dm.adapter";
    import { profileAvatarUrl } from "@src/logic/profile/profileAvatar";
    import { favouriteDm, muteDm, setDmDisappearing } from "@src/logic/chats/dmSettings";
    import { OFFERED_MUTE_SPANS } from "@src/logic/chats/muteChat";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";

    let { region, context }: ScreenProps<Extract<RightRegion, { kind: "direct_chat_details" }>> =
        $props();

    const client = getContext<OpenChat>("client");

    const chat = $derived<DirectChatSummary | undefined>(
        $selectedChatSummaryStore?.kind === "direct_chat" ? $selectedChatSummaryStore : undefined,
    );
    const userId = $derived(chat?.them.userId);

    // loaded once per person, not on every change to the chat's summary
    const card = $derived.by(() => {
        const id = userId;
        return id === undefined
            ? undefined
            : untrack(() => new ProfileCardData(client, id, () => undefined));
    });

    const panel = $derived.by(() => {
        if (chat === undefined || userId === undefined || card === undefined) return undefined;
        const { user, profile } = card;
        if (user === undefined || profile === undefined) return undefined;
        // the users store, read below for `suspended`, also refreshes the name
        return dmPanelProps({
            name: client.getDisplayName(userId),
            profile,
            userId,
            avatarUrl: profileAvatarUrl(blobUrlPattern, userId, profile.avatarId),
            coverUrl: buildUserBackgroundUrl(blobUrlPattern, userId, profile.backgroundId),
            online: lastOnlineStatus($_, Date.now(), card.lastOnline)[1],
            // the users store's, so a moderator's suspend or unsuspend shows at once
            suspended: $allUsersStore.get(userId)?.suspended ?? user.suspended,
            joined: client.toMonthYearString(new Date(Number(profile.created))),
            chit: userBadges(
                {
                    diamondStatus: user.diamondStatus,
                    streak: user.streak,
                    chitEarned: user.totalChitEarned,
                },
                $disableChit,
            ).chit,
            eventsTTL: chat.eventsTTL,
            muted: chat.membership.notificationsMuted,
            favourite: $favouritesStore.has(chat.id),
            blocked: $blockedUsersStore.has(userId),
        });
    });

    // their badges under the handle, as the users store has them (the card's copy is loaded once),
    // the same object while they're the same; none till the panel's loaded
    const keepBadges = badgeKeeper();
    const badges = $derived(
        userId === undefined || panel === undefined
            ? null
            : keepBadges(
                  userId,
                  badgeData($allUsersStore.get(userId) ?? card?.user, $disableChit),
              ),
    );

    // DmPanel shows its own error and rolls back when one of these rejects
    function succeeded(success: boolean) {
        if (!success) throw new Error("not saved");
    }

    async function block(blocking: boolean) {
        if (userId === undefined) return;
        succeeded(
            await (blocking
                ? client.blockUserInContext({ kind: "direct_chat" }, userId)
                : client.unblockUserInContext({ kind: "direct_chat" }, userId)),
        );
    }

    function close() {
        if (region.back) {
            client.popRightPanelHistory();
        } else {
            closeRightColumn(context.rightColumn);
        }
    }
</script>

<!-- One panel, loading until the person's profile is in (#10779; the column was blank), then
     filled in place: its chrome, the DM's own settings and anything under way stay as they are.
     OpenChat has no read receipts setting, so the panel gets no handler and hides the row -->
<!-- keyed by the person, so one DM's panel state (a Block confirm, a mute under way, an open
     menu) never carries into the next; within one DM it loads and fills in place -->
{#key userId}
<DmPanel
    {...panel ??
        dmLoadingProps(
            chat &&
                dmChatProps({
                    eventsTTL: chat.eventsTTL,
                    muted: chat.membership.notificationsMuted,
                    favourite: $favouritesStore.has(chat.id),
                    blocked: $blockedUsersStore.has(chat.them.userId),
                }),
        )}
    loading={panel === undefined}
    userBadges={badges}
    userBadgesMine={userId !== undefined && userId === $currentUserIdStore}
    coverHandlers={{ close }}
    muteSpans={OFFERED_MUTE_SPANS}
    onMuteChange={(key) => chat && muteDm(client, chat, key !== null, $_)}
    onToggleFavourite={(fav) => chat && favouriteDm(client, chat, fav)}
    onDisappearChange={(setting) => chat && setDmDisappearing(client, chat, setting)}
    onOpenProfile={() =>
        userId !== undefined &&
        context.dialogs.open({
            kind: "user",
            userId,
            chatButton: false,
            inGlobalContext: true,
            dmTab: "profile",
        })}
    onBlock={() => block(true)}
    onUnblock={() => block(false)}
>
    {#snippet aboutContent()}
        <Markdown inline={false} text={panel?.about ?? ""} />
    {/snippet}
</DmPanel>
{/key}
