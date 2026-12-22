<!-- Someone's profile, from a member's row (native plan 10: "tapping a member opens their profile
     sheet"): a bottom sheet with their avatar, name, @username, when they were last online and their badges, About (bio, member since, CHIT
     earned: the web's user card's facts, filled in as their profile loads, logic/profile's
     ProfileCardData), and the web's user card's actions: Message, which opens your DM with them
     (on your own, Profile instead, which opens the You tab), and Block or Unblock where the card offers it here (ProfileCardBlock: in the
     group, for a role that may block; in a channel, its community's), and for a platform moderator
     Suspend user (SuspendSheet, opened by the host) or Un-suspend user (profileModeratorAction). -->
<script lang="ts" module>
    /** Whose profile: their name where it was opened, and whether it's yours. */
    export type ProfilePerson = { userId: string; name: string; isMe: boolean };
</script>

<script lang="ts">
    import {
        allUsersStore,
        platformModeratorStore,
        lastOnlineStatus,
        toMonthYearString,
        userBadges,
        ownUserAvatarUrl,
        type BlockContext,
        type OpenChat,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import UserBadges from "@openchat/ui/src/lib/components/UserBadges.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { profileModeratorAction } from "@src/logic/moderation/chatModeration";
    import {
        closeIfShowing,
        ProfileCardBlock,
        ProfileCardData,
    } from "@src/logic/profile/profileCardData.svelte";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { disableChit } from "@src/stores/settings";
    import { navigate } from "@src/utils/navigation";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import FactRow from "./FactRow.svelte";
    import TextRow from "./TextRow.svelte";

    type Props = {
        /** None keeps the sheet closed. */
        person: ProfilePerson | undefined;
        onMessage: (userId: string) => void;
        /** Blocks or unblocks them where the sheet was opened; the sheet closes first. */
        onBlock: (person: ProfilePerson, blocking: boolean, context: BlockContext) => void;
        /** A platform moderator suspends them (with a reason: SuspendSheet); the sheet closes first.
         * Without both handlers the sheet offers no suspend or unsuspend. */
        onSuspend?: (person: ProfilePerson) => void;
        /** A platform moderator lifts their suspension; the sheet closes first. */
        onUnsuspend?: (person: ProfilePerson) => void;
        onClose: () => void;
    };

    let { person, onMessage, onBlock, onSuspend, onUnsuspend, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // the last person shown stays while the sheet slides away
    let lastShown: ProfilePerson | undefined;
    const shown = $derived.by(() => {
        if (person !== undefined) lastShown = person;
        return lastShown;
    });
    const shownId = $derived(shown?.userId);

    // loaded once per person shown, the sheet closing if it can't be, as long as it's still theirs
    // (an answer about someone shown before comes too late to close it on another)
    const card = $derived.by(() => {
        const id = shownId;
        return id === undefined
            ? undefined
            : untrack(
                  () => new ProfileCardData(client, id, closeIfShowing(id, () => person?.userId, onClose)),
              );
    });

    // what it offers to block or unblock, in the chat it's opened in (the web card's)
    const cardBlock = $derived.by(() => {
        const id = shownId;
        return id === undefined ? undefined : untrack(() => new ProfileCardBlock(client, id, false));
    });
    const block = $derived(cardBlock?.current);

    const user = $derived(shownId === undefined ? undefined : $allUsersStore.get(shownId));
    // their own picture, else their swatch (no identicon), as the web's
    const photoUrl = $derived(ownUserAvatarUrl(user));
    const isBot = $derived(user?.kind === "bot");
    // "" until it's known
    const lastSeen = $derived(lastOnlineStatus($_, Date.now(), card?.lastOnline)[0]);

    // their Diamond, streak and CHIT badges, as the users store has them, the same object while
    // they're the same
    const keepBadges = badgeKeeper();
    const badges = $derived(
        shownId === undefined
            ? null
            : keepBadges(shownId, badgeData(user ?? card?.user, $disableChit)),
    );

    // suspend or unsuspend, for a platform moderator only, as the web's user card: as the users
    // store has it, so a moderator's change shows at once, once their profile is in
    const moderatorAction = $derived(
        profileModeratorAction(
            $platformModeratorStore,
            card?.user === undefined ? undefined : (user?.suspended ?? card.user.suspended),
        ),
    );

    const profile = $derived(card?.profile);
    const memberSince = $derived(
        profile !== undefined && profile.created > 0n
            ? toMonthYearString(new Date(Number(profile.created)), $locale ?? "en")
            : "",
    );
    const chit = $derived(
        card?.user === undefined
            ? undefined
            : userBadges(
                  {
                      diamondStatus: card.user.diamondStatus,
                      streak: card.user.streak,
                      chitEarned: card.user.totalChitEarned,
                  },
                  $disableChit,
              ).chit,
    );

    /** From your own: the You tab, with your profile and settings. */
    function openYou() {
        onClose();
        navigate("/profile_summary");
    }
</script>

<BottomSheet open={person !== undefined} {onClose} label={shown?.name ?? ""}>
    {#if shown !== undefined && shownId !== undefined}
        <div class="profile">
            <div class="identity">
                {#if photoUrl !== undefined}
                    <img class="photo" src={photoUrl} alt="" />
                {:else}
                    <Avatar size={72} color={senderColor(shownId)} />
                {/if}
                <span class="name">{shown.name}</span>
                {#if user !== undefined}<span class="handle">@{user.username}</span>{/if}
                {#if lastSeen !== "" && !isBot}<span class="seen">{lastSeen}</span>{/if}
                {#if badges}
                    <span class="badges">
                        <UserBadges {...badges} variant="chips" size="md" mine={shown.isMe} />
                    </span>
                {/if}
            </div>

            {#if profile !== undefined && (profile.bio !== "" || memberSince !== "" || chit !== undefined)}
                <SettingsGroup label={$_("native.you.about")}>
                    {#if profile.bio !== ""}
                        <TextRow text={profile.bio} />
                    {/if}
                    {#if memberSince !== ""}
                        <FactRow label={$_("native.you.memberSince")} value={memberSince} />
                    {/if}
                    {#if chit !== undefined}
                        <FactRow
                            label={$_("native.details.chitEarned")}
                            value={chit.earned.toLocaleString($locale ?? "en")}
                            mono />
                    {/if}
                </SettingsGroup>
            {/if}

            {#if shown.isMe}
                <Button
                    label={$_("profile.label")}
                    icon="person"
                    size="lg"
                    fullWidth
                    onClick={openYou} />
            {:else if !isBot}
                <Button
                    label={$_("native.details.members.message")}
                    icon="chat"
                    size="lg"
                    fullWidth
                    onClick={() => shownId !== undefined && onMessage(shownId)} />
            {/if}

            {#if block !== undefined && block.kind !== "none" && !isBot}
                {@const context = block.context}
                {@const blocking = block.kind === "block"}
                <SettingsGroup>
                    <SettingsAction
                        icon="ban"
                        label={$_(
                            blocking ? "native.conversation.menu.block" : "native.details.unblock",
                            { values: { name: shown.name } },
                        )}
                        danger={blocking}
                        onClick={() => onBlock(shown, blocking, context)} />
                </SettingsGroup>
            {/if}

            {#if moderatorAction !== undefined && onSuspend !== undefined && onUnsuspend !== undefined}
                {@const suspending = moderatorAction === "suspend"}
                <!-- TODO(design): the design has no place for a moderator's suspend / unsuspend -->
                <SettingsGroup>
                    <SettingsAction
                        icon="ban"
                        label={$_(suspending ? "suspendUser" : "unsuspendUser")}
                        danger={suspending}
                        onClick={() => (suspending ? onSuspend?.(shown) : onUnsuspend?.(shown))} />
                </SettingsGroup>
            {/if}
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .profile {
        display: flex;
        flex-direction: column;
        gap: 20px;
        // clear of the sheet's handle above the avatar
        padding: var(--space-18) var(--space-16) calc(var(--safe-bottom) + 16px);
    }

    .identity {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        text-align: center;
    }

    .photo {
        width: 72px;
        height: 72px;
        border-radius: var(--radius-circle);
        object-fit: cover;
    }

    .name {
        margin-top: 6px;
        font: 800 text-size(20px) / 1.2 var(--font-sans);
        overflow-wrap: anywhere;
    }

    .handle {
        font: var(--weight-medium) text-size(13.5px) / 1.2 var(--font-mono);
        color: var(--ink-4);
        overflow-wrap: anywhere;
    }

    .seen {
        font: var(--weight-regular) text-size(13.5px) / 1.3 var(--font-sans);
        color: var(--ink-3);
    }

    // on narrow phones or in long languages the chips wrap
    .badges {
        display: flex;
        margin-top: 4px;

        :global(.user-badges) {
            flex: 0 1 auto;
            flex-wrap: wrap;
            justify-content: center;
        }
    }
</style>
