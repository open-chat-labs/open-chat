<!-- The route effects every new tree runs (src/web's router and src/native's), so the client sees the
     same calls whichever tree is mounted. They're the existing desktop router's
     (components/Router.svelte) and Home.svelte's route handling; the legacy trees keep their own
     copies until they go. Renders nothing.
     What a tree does on top: `onPreviewWithoutChat` when a previewed community opens with no channel
     selected (the web selects its default chat), `onRoute` for each route once the chats are in
     and the shared handling hasn't redirected it (the web's ?profile and ?share),
     `onGuestSignIn` when a guest goes to a page that needs an account (the web's guest pass), and
     `onCommunityNotFound` and `onChatNotFound` when the URL's community or chat can't be found (the
     native pages' no access). -->
<script lang="ts">
    import {
        anonUserStore,
        chatIdentifiersEqual,
        chatListScopeStore,
        chatsInitialisedStore,
        communityIdentifiersEqual,
        currentUserChatsLoadedStore,
        currentUserIdStore,
        messageIndexStore,
        OpenChat,
        querystringReferralCodeStore,
        routeKindStore,
        routeStore,
        selectedChatIdStore,
        selectedCommunityIdStore,
        threadMessageIndexStore,
        threadOpenStore,
        type ChatIdentifier,
        type CommunityIdentifier,
        type RouteParams,
    } from "@client";
    import { guestRouteAccess } from "@src/logic/auth/guestPass";
    import { RouteCommunitySelection } from "@src/logic/communities/selectRouteCommunity";
    import { RouteChatSelection, type ChatRoute } from "@src/logic/conversation/selectRouteChat";
    import { startWebPush } from "@src/logic/notifications/webPush";
    import { navigate } from "@src/utils/navigation";
    import { removeQueryStringParam } from "@src/utils/urls";
    import { getContext, untrack } from "svelte";

    let {
        onPreviewWithoutChat,
        onRoute,
        onGuestSignIn,
        onCommunityNotFound,
        onChatNotFound,
    }: {
        onPreviewWithoutChat?: () => void;
        // the URL's community isn't the user's and couldn't be looked up (private and not
        // invited, or not there)
        onCommunityNotFound?: (id: CommunityIdentifier) => void;
        // nor could the URL's chat
        onChatNotFound?: (id: ChatIdentifier) => void;
        onRoute?: (route: RouteParams) => void;
        // a guest went to a page that needs an account (guestRouteAccess); the URL is still its
        onGuestSignIn?: () => void;
    } = $props();

    const client = getContext<OpenChat>("client");

    // Drop a previewed community once we navigate away from it
    let previousCommunityId: CommunityIdentifier | undefined = undefined;
    $effect(() => {
        const id = $selectedCommunityIdStore;
        untrack(() => {
            if (
                previousCommunityId !== undefined &&
                !communityIdentifiersEqual(previousCommunityId, id)
            ) {
                client.removeCommunityIfPreviewing(previousCommunityId);
            }
            previousCommunityId = id;
        });
    });

    // Load the selected community. One that isn't there is looked up again for the account a guest
    // makes, as the chat is below
    const communitySelection = new RouteCommunitySelection();
    $effect(() => {
        void $currentUserIdStore;
        if ($chatsInitialisedStore && $selectedCommunityIdStore !== undefined) {
            const id = $selectedCommunityIdStore;
            untrack(() => loadCommunity(id));
        } else {
            communitySelection.reset();
        }
    });

    async function loadCommunity(id: CommunityIdentifier) {
        const outcome = await communitySelection.select(client, id);
        // a previewed community's first channel has to be selected by hand
        if (outcome === "previewed" && $selectedChatIdStore === undefined) {
            onPreviewWithoutChat?.();
        }
        // not the user's, and the lookup found none they may see (the client said so: noAccess,
        // restrictedContent)
        if (outcome === "not_found") {
            onCommunityNotFound?.(id);
        }
    }

    // This browser's web push and service worker (logic/notifications/webPush), once someone is
    // signed in and the chats are in, as the old trees' Home starts theirs. Never in the apps.
    $effect(() => {
        const session = { chatsIn: $chatsInitialisedStore, guest: $anonUserStore };
        untrack(() => startWebPush(client, session, () => selectedChatIdStore.value));
    });

    // This component's effects first run before the router has read the URL (its parent's onMount),
    // so this follows the URL's `ref` (#11451)
    $effect(() => {
        const code = $querystringReferralCodeStore ?? undefined;
        untrack(() => {
            if (client.captureReferralCode(code)) navigate(removeQueryStringParam("ref"));
        });
    });

    // A thread opened from the URL in the chat that's already selected
    let previousChatId: ChatIdentifier | undefined = undefined;
    $effect(() => {
        if (
            $threadOpenStore &&
            $messageIndexStore !== undefined &&
            $selectedChatIdStore !== undefined &&
            chatIdentifiersEqual(previousChatId, $selectedChatIdStore)
        ) {
            const chatId = $selectedChatIdStore;
            const idx = $messageIndexStore;
            const threadIdx = $threadMessageIndexStore;
            untrack(() => client.openThreadFromMessageIndex(chatId, idx, threadIdx));
        }
        previousChatId = $selectedChatIdStore;
    });

    $effect(() => {
        if (!$threadOpenStore) {
            untrack(() =>
                client.filterRightPanelHistory((panel) => panel.kind !== "message_thread_panel"),
            );
        }
    });

    // Select the chat the route names. One that isn't there yet is selected again when the client
    // takes its link out of the favourites, and for the account a guest makes (its chats count as
    // loaded all along): the chat's id stays the same then
    const selection = new RouteChatSelection();
    const inFavourites = $derived($chatListScopeStore.kind === "favourite");
    $effect(() => {
        void inFavourites;
        void $currentUserIdStore;
        if (
            $chatsInitialisedStore &&
            $selectedChatIdStore !== undefined &&
            ($routeKindStore === "selected_channel_route" ||
                $routeKindStore === "global_chat_selected_route")
        ) {
            untrack(() => {
                const route = $routeStore;
                if (
                    route.kind === "selected_channel_route" ||
                    route.kind === "global_chat_selected_route"
                ) {
                    void selectChat(route);
                }
            });
        } else {
            selection.reset();
        }
    });

    async function selectChat(route: ChatRoute) {
        if ((await selection.select(client, route)) === "not_found") {
            onChatNotFound?.(route.chatId);
        }
    }

    // Home.svelte's route change handling, once the current user's own chats are in: a new
    // account's chats count as loaded all along (the anonymous session's stand in until its own
    // come in), so this waits for them, and runs again then, so "/" goes on to the account's
    // default list
    $effect(() => {
        const initialised = $currentUserChatsLoadedStore;
        const route = $routeStore;
        untrack(() => {
            if (!initialised) return;
            client.filterRightPanelHistory((panel) => panel.kind !== "community_filters");
            // a guest going to a page that needs an account (the favourites, a DM, the wallet …):
            // the tree's own guest pass where it has one (logic/auth/guestPass), else the old
            // trees' sign-in over /chats, for the favourites only
            if ($anonUserStore && onGuestSignIn !== undefined) {
                if (guestRouteAccess(route) === "sign_in") {
                    onGuestSignIn();
                    return;
                }
            } else if (
                $anonUserStore &&
                client.isChatListRoute(route) &&
                route.scope.kind === "favourite"
            ) {
                client.updateIdentityState({ kind: "logging_in" });
                navigate("/chats");
                return;
            }
            if (client.setChatListScopeAndRedirect(route)) return;
            onRoute?.(route);
        });
    });
</script>
