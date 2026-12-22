<!-- Someone's profile sheet, wherever a sender's name or avatar or an @mention is tapped (#11206):
     a conversation, its pinned messages, a message's info, a chat's or community's details, rules.
     The tap raises `profile-clicked` (webcomponents' profile-link, profileClickedEvent), heard here
     on the body, as the old UI's Home and the web's DialogHost hear it. A bot's opens the bot's
     screen. One sheet at a time, and any navigation closes it. The members list's rows open a
     sheet of their own (Members). -->
<script lang="ts">
    import {
        allUsersStore,
        botState,
        chatIdentifierToString,
        chatListScopeStore,
        chatSummariesListStore,
        currentUserIdStore,
        selectedChatSummaryStore,
        subscribe,
        type BlockContext,
        type OpenChat,
    } from "@client";
    import { chatWithRoute } from "@src/logic/appEvents/appEvents";
    import { clickedBot } from "@src/logic/bots/botProfile";
    import { unsuspend } from "@src/logic/moderation/chatModeration";
    import { profileCardShows } from "@src/logic/profile/profileCard";
    import { navigate } from "@src/utils/navigation";
    import type { ProfileLinkClickedEvent } from "@webcomponents/profileLink";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../features/app/screens";
    import { blockFromProfile, memberRemovalKey } from "../features/details/profileBlock";
    import ProfileSheet, { type ProfilePerson } from "../features/details/ProfileSheet.svelte";
    import SuspendSheet from "../features/details/SuspendSheet.svelte";
    import { runInPendingToast } from "../features/moderation/moderationToast";
    import { useOverlay } from "./overlays.svelte";

    type Props = {
        context: Pick<ScreenContext, "overlays" | "push" | "toast" | "pendingToast" | "removals">;
    };

    let { context }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    let profile = $state<ProfilePerson>();
    useOverlay(
        overlays,
        () => profile !== undefined,
        () => (profile = undefined),
    );
    let suspending = $state<string>();
    useOverlay(
        overlays,
        () => suspending !== undefined,
        () => (suspending = undefined),
    );

    onMount(() => {
        document.body.addEventListener("profile-clicked", opened);
        const unsubscribe = subscribe("closeModalStack", () => {
            profile = undefined;
            suspending = undefined;
        });
        return () => {
            document.body.removeEventListener("profile-clicked", opened);
            unsubscribe();
        };
    });

    function opened(e: Event) {
        const userId = (e as CustomEvent<ProfileLinkClickedEvent>).detail.userId;
        const bot = clickedBot(userId, selectedChatSummaryStore.value, botState.externalBots);
        if (bot !== undefined) {
            void context.push({ kind: "bot", ...bot });
            return;
        }
        const user = allUsersStore.value.get(userId);
        if (!profileCardShows(user)) return;
        profile = {
            userId,
            name: client.displayName(user),
            isMe: userId === currentUserIdStore.value,
        };
    }

    function message(userId: string) {
        profile = undefined;
        navigate(
            chatWithRoute(
                { kind: "direct_chat", userId },
                chatSummariesListStore.value,
                chatListScopeStore.value,
            ),
        );
    }

    // the sheet's Block and Unblock, in the chat that's open (the group, or a channel's community),
    // with Undo, as the members list's
    function block(person: ProfilePerson, blocking: boolean, where: BlockContext) {
        profile = undefined;
        const chat = selectedChatSummaryStore.value;
        if (chat === undefined) return;
        blockFromProfile(
            client,
            context,
            memberRemovalKey(chatIdentifierToString(chat.id), person.userId),
            person.userId,
            blocking,
            where,
            $_(
                blocking
                    ? "native.conversation.toast.blocked"
                    : "native.details.members.unblockedRejoin",
                { values: { name: person.name } },
            ),
        );
    }
</script>

<ProfileSheet
    person={profile}
    onMessage={message}
    onBlock={block}
    onSuspend={(person) => {
        profile = undefined;
        suspending = person.userId;
    }}
    onUnsuspend={(person) => {
        profile = undefined;
        void runInPendingToast(context, unsuspend(client, person.userId, allUsersStore.value), $_);
    }}
    onClose={() => (profile = undefined)} />

<SuspendSheet userId={suspending} {context} onClose={() => (suspending = undefined)} />
