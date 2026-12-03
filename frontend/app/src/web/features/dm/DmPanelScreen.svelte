<!-- The right column's panel for a DM: the other person (avatar, name, bio, when they joined, their
     CHIT), mute, favourite, disappearing messages and block. Changes apply at once, and DmPanel
     rolls a field back with its own error when the change fails. -->
<script lang="ts">
    import {
        allUsersStore,
        blockedUsersStore,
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
    import { dmChatProps, dmPanelProps } from "./dm.adapter";
    import DmPanelLoading from "./DmPanelLoading.svelte";
    import { profileAvatarUrl } from "../profile/profile.adapter";
    import { favouriteDm, muteDm, setDmDisappearing } from "@src/logic/chats/dmSettings";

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

{#if panel !== undefined && userId !== undefined}
    <!-- OpenChat has no read receipts setting, so the panel gets no handler and hides the row -->
    <DmPanel
        {...panel}
        coverHandlers={{ close }}
        onMuteChange={(key) => chat && muteDm(client, chat, key !== null, $_)}
        onToggleFavourite={(fav) => chat && favouriteDm(client, chat, fav)}
        onDisappearChange={(setting) => chat && setDmDisappearing(client, chat, setting)}
        onOpenProfile={() =>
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
            <Markdown inline={false} text={panel.about} />
        {/snippet}
    </DmPanel>
{:else}
    <!-- the person's profile (or the DM) still loading: the panel's loading state, its chrome and
         the DM's own settings real (#10779), where the column was blank -->
    <DmPanelLoading
        settings={chat &&
            dmChatProps({
                eventsTTL: chat.eventsTTL,
                muted: chat.membership.notificationsMuted,
                favourite: $favouritesStore.has(chat.id),
                blocked: $blockedUsersStore.has(chat.them.userId),
            })}
        onClose={close}
        onMuteChange={(key) => chat && muteDm(client, chat, key !== null, $_)}
        onToggleFavourite={(fav) => chat && favouriteDm(client, chat, fav)}
        onDisappearChange={(setting) => chat && setDmDisappearing(client, chat, setting)} />
{/if}
