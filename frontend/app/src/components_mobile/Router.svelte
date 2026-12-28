
<script lang="ts">
    import { initNavigationHistoryTracking, navigate } from "@src/utils/navigation";
    import { runCallAction } from "@utils/native/call_bridge";
    import { consumeColdStartIntent } from "@utils/native/coldStart.svelte";
    import { openDeepLink } from "@utils/native/notification_channels";
    import { handleLinkClick, removeQueryStringParam } from "@src/utils/urls";
    import type { TransitionType } from "component-lib";
    import { type ChatIdentifier, type CommunityIdentifier, mobileWidth, OpenChat, type RouteParams, adminRoute, chatIdentifiersEqual, chatListRoute, chatListScopeStore, chatsInitialisedStore, communitesRoute, communitiesStore, communityIdentifiersEqual, eventsStore, exploringStore, globalDirectChatSelectedRoute, globalGroupChatSelectedRoute, isMessageIndexRoute, messageIndexStore, notFoundStore, notificationsRoute, profileSummaryRoute, publish, routeKindStore, routeStore, routerReadyStore, selectedChannelRoute, selectedChatIdStore, selectedCommunityIdStore, selectedCommunityRoute, shareRoute, threadMessageIndexStore, threadOpenStore, walletRoute, welcomeRoute } from "@client";
    import { listGoesToMessage } from "@src/logic/threads/threadRoot";
    import page from "page";
    import { type Component, getContext, onMount, tick, untrack } from "svelte";
    import Home from "./home/HomeRoute.svelte";
    import EmailLinkPage from "./EmailLinkPage.svelte";
    import NotFound from "./NotFound.svelte";

    const client = getContext<OpenChat>("client");

    const bottomBarRoutes: RouteParams["kind"][] = [
        "chat_list_route",
        "selected_community_route",
        "welcome_route",
        "favourites_route",
        "notifications_route",
        "wallet_route",
        "profile_summary_route",
        "global_chat_selected_route",
        "selected_channel_route",
    ];

    function disambiguateRouteKind(route: RouteParams): RouteParams["kind"] {
        if (route.kind === "chat_list_route" && route.scope.kind === "favourite") {
            return "favourites_route";
        }
        return route.kind;
    }

    function routeToTransitionType(next: RouteParams, current: RouteParams): TransitionType {
        if (
            isMessageIndexRoute(next) &&
            isMessageIndexRoute(current) &&
            chatIdentifiersEqual(next.chatId, current.chatId)
        ) {
            // we don't want to slide when opening and closing threads because
            // threads are implemented as sliding modals
            // we have opened a thread
            if (next.open && !current.open) {
                return "fade";
            }
            // we have closed a thread
            if (!next.open && current.open) {
                return "fade";
            }
        }

        if (
            next.kind === "selected_community_route" &&
            current.kind === "selected_community_route"
        ) {
            if (communityIdentifiersEqual(next.communityId, current.communityId)) {
                return "fade";
            }
            const nextCommunity = $communitiesStore.get(next.communityId);
            const currentCommunity = $communitiesStore.get(current.communityId);
            if (nextCommunity !== undefined && currentCommunity !== undefined) {
                return nextCommunity.membership.index > currentCommunity.membership.index
                    ? "slide_right"
                    : "slide_left";
            }
            return "fade";
        }
        const nextIdx = bottomBarRoutes.indexOf(disambiguateRouteKind(next));
        const currIdx = bottomBarRoutes.indexOf(disambiguateRouteKind(current));
        if (nextIdx === currIdx) return "fade";
        if (nextIdx === -1 || currIdx === -1) return "fade";
        return nextIdx > currIdx ? "slide_left" : "slide_right";
    }

    let route: Component | undefined = $state(undefined);

    const svt = (document as any).startViewTransition;
    const supportsObjectForm = (() => {
        try {
            const probe = (document as any).startViewTransition({ update: () => {} });
            // A feature probe, not a transition: skip it, and swallow the rejections a skipped
            // transition settles its promises with. Left alone they surface at startup as an
            // unhandled "InvalidStateError: Transition was aborted because of invalid state".
            probe.skipTransition?.();
            probe.ready?.catch(() => {});
            probe.finished?.catch(() => {});
            probe.updateCallbackDone?.catch(() => {});
            return true;
        } catch {
            return false;
        }
    })();

    function parsePathParams(fn: (ctx: PageJS.Context) => RouteParams) {
        return (ctx: PageJS.Context, next: () => any) => {
            const params = fn(ctx);

            if (ctx.init || !svt || !supportsObjectForm) {
                client.setRouteParams(ctx, params);
                scrollToTop();
                next();
                return;
            }

            // Finally - we are in a position to specify the *type* of transition
            const transitionType = routeToTransitionType(params, routeStore.value);
            const trans = (document as any).startViewTransition({
                update: () => {
                    client.setRouteParams(ctx, params);
                    scrollToTop();
                    next();
                    return tick();
                },
                types: [transitionType],
            });
            trans.ready.catch(() => {});
            trans.finished.catch(() => {
                console.debug("Transition was skipped or interrupted");
            });
        };
    }

    onMount(() => {
        const onLinkClick = handleLinkClick(client, navigate);
        document.addEventListener("click", onLinkClick, { capture: true });

        // this is for explore mode
        page("/communities", parsePathParams(communitesRoute), track, () => (route = Home));
        // global direct chat selected
        page(
            "/user/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalDirectChatSelectedRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        // global group chat selected
        page(
            "/group/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalGroupChatSelectedRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        // selected community group
        page(
            "/community/:communityId",
            parsePathParams(selectedCommunityRoute),
            track,
            () => (route = Home),
        );
        // selected community channel
        page(
            "/community/:communityId/channel/:channelId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(selectedChannelRoute(false)),
            track,
            () => (route = Home),
        );
        // global direct and group chats
        page(
            "/chats",
            parsePathParams(chatListRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        page(
            "/chats/user/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalDirectChatSelectedRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        page(
            "/chats/group/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalGroupChatSelectedRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        // favourites
        page(
            "/favourite",
            parsePathParams(chatListRoute({ kind: "favourite" })),
            track,
            () => (route = Home),
        );
        // selected global group favourite
        page(
            "/favourite/group/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalGroupChatSelectedRoute({ kind: "favourite" })),
            track,
            () => (route = Home),
        );
        // selected global direct favourite
        page(
            "/favourite/user/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalDirectChatSelectedRoute({ kind: "favourite" })),
            track,
            () => (route = Home),
        );
        // selected favourite channel
        page(
            "/favourite/community/:communityId/channel/:channelId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(selectedChannelRoute(true)),
            track,
            () => (route = Home),
        );
        page("/share", parsePathParams(shareRoute), track, () => (route = Home));
        page("/admin", parsePathParams(adminRoute), track, () => (route = Home));
        page("/profile_summary", parsePathParams(profileSummaryRoute), track, () => (route = Home));
        page("/welcome", parsePathParams(welcomeRoute), track, () => (route = Home));
        page("/wallet", parsePathParams(walletRoute), track, () => (route = Home));
        page("/notifications", parsePathParams(notificationsRoute), track, () => (route = Home));
        page(
            "/",
            parsePathParams(() => ({ kind: "home_route", scope: { kind: "none" } })),
            track,
            () => (route = Home),
        );
        // the page an emailed link opens (the landing pages' /home, which this tree doesn't have)
        page(
            "/home",
            parsePathParams(() => ({ kind: "home_route", scope: { kind: "none" } })),
            () => (route = EmailLinkPage),
        );
        // legacy route
        page(
            "/:chatId/:messageIndex?/:threadMessageIndex?",
            parsePathParams(globalGroupChatSelectedRoute({ kind: "chats" })),
            track,
            () => (route = Home),
        );
        page(
            "*",
            parsePathParams(() => ({ kind: "not_found_route", scope: { kind: "none" } })),
            () => {
                notFoundStore.set(true);
                route = NotFound;
            },
        );

        page.start({ click: false });
        const cleanupNavigationHistoryTracking = initNavigationHistoryTracking();

        routerReadyStore.set(true);

        return () => {
            cleanupNavigationHistoryTracking();
            document.removeEventListener("click", onLinkClick, { capture: true });
            page.stop();
        };
    });

    function scrollToTop() {
        window.scrollTo({
            behavior: "auto",
            top: 0,
        });
    }

    function track(ctx: PageJS.Context, next: () => any) {
        console.debug("GA: page_view", ctx.pathname);
        gtag("event", "page_view", {
            page_location: ctx.pathname,
        });
        next();
    }

    // This is where our general effects are going to go. They don't *really* belong in a component at all
    // but unfortunately unowned effects do not respond to store value changes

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

    // Set selected community
    $effect(() => {
        if ($chatsInitialisedStore && $selectedCommunityIdStore !== undefined) {
            const id = $selectedCommunityIdStore;

            // this untrack is not really necessary in this case but it's probably a good pattern to follow to
            // make double sure we are only reacting to the things we want to react to
            untrack(() => {
                client.setSelectedCommunity(id).then((preview) => {
                    if (preview && $selectedChatIdStore === undefined) {
                        // if we are previewing the community we need to select the first chat manually
                        client.selectDefaultChat(mobileWidth.value);
                    }
                });
            });
        }
    });

    $effect(() => {
        if (client.captureReferralCode()) {
            navigate(removeQueryStringParam("ref"));
        }
    });

    let previousChatId: ChatIdentifier | undefined = undefined;
    $effect(() => {
        /**
         * The purpose of this effect is to capture the thread open when we click a thread when we already have a chat open
         * Therefore this will not run when we click on a thread preview (because at that point both previousChatId will be undefined)
         */
        if (
            $threadOpenStore &&
            $messageIndexStore !== undefined &&
            $selectedChatIdStore !== undefined &&
            chatIdentifiersEqual(previousChatId, $selectedChatIdStore)
        ) {
            const chatId = $selectedChatIdStore;
            const idx = $messageIndexStore;
            const threadIdx = $threadMessageIndexStore;
            untrack(() => {
                client.openThreadFromMessageIndex(chatId, idx, threadIdx);
                // the list loads the message and opens its thread, once no other thread covers it
                if (listGoesToMessage(idx, true, eventsStore.value)) publish("closeThread");
            });
        }
        previousChatId = $selectedChatIdStore;
    });

    $effect(() => {
        if (!$threadOpenStore) {
            untrack(() => {
                publish("closeThread");
            });
        }
    });

    $effect(() => {
        if (
            $selectedChatIdStore === undefined &&
            $chatListScopeStore.kind !== "none" &&
            !$exploringStore
        ) {
            // An answered native ring beats any other cold-start intent. Taken untracked, so taking
            // it doesn't run this again and fall through to the default chat.
            const intent = untrack(consumeColdStartIntent);
            if (intent?.kind === "call") {
                untrack(() => runCallAction(intent.action));
            } else if (intent?.kind === "deep_link") {
                untrack(() => {
                    // a landing page link opens outside the app, so show the default chat here
                    if (!openDeepLink(intent.url)) client.selectDefaultChat(mobileWidth.value);
                });
            } else if (intent?.kind === "notification") {
                untrack(() => navigate(intent.path, "notification"));
            } else {
                client.selectDefaultChat(mobileWidth.value);
            }
        }
    });

    // Set selected chat
    $effect(() => {
        // we have to be *so* careful with the reactivity here. Is this actually better?
        if (
            $chatsInitialisedStore &&
            $selectedChatIdStore !== undefined &&
            ($routeKindStore === "selected_channel_route" ||
                $routeKindStore === "global_chat_selected_route")
        ) {
            untrack(() => {
                if (
                    $routeStore.kind === "selected_channel_route" ||
                    $routeStore.kind === "global_chat_selected_route"
                ) {
                    const id = $selectedChatIdStore;
                    const messageIndex = $routeStore.messageIndex;
                    const threadMessageIndex = $routeStore.threadMessageIndex;
                    if (id !== undefined) {
                        client.setSelectedChat(id, messageIndex, threadMessageIndex);
                    }
                }
            });
        }
    });

    // forget the previous chat once none is selected
    $effect(() => {
        if ($selectedChatIdStore === undefined) {
            previousChatId = undefined;
        }
    });
</script>

{#if route !== undefined}
    {@const RouteComponent = route}
    <RouteComponent />
{/if}
