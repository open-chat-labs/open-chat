<!-- The native tree's router: registers the route table the web tree has (utils/routeTable) with
     page.js, so both read the same URLs, keeps the route stores up to date through
     client.setRouteParams, and runs the route effects every new tree runs (core/RouteEffects). Where
     each route is in the tabs is the child's (router/locations.ts, the shell).
     A native app's cold start: the native setup registers its listeners before svelteReady
     (utils/native/nativeApp), and what they park (an answered call, a deep link, a notification tap)
     is opened here as soon as it lands once the chats are in. -->
<script lang="ts">
    import RouteEffects from "@src/core/RouteEffects.svelte";
    import { missingChats, missingCommunities } from "./missing.svelte";
    import {
        flushPendingNavigation,
        initNavigationHistoryTracking,
        navigate,
    } from "@src/utils/navigation";
    import { redirectTable, routeTable } from "@src/utils/routeTable";
    import { handleLinkClick } from "@src/utils/urls";
    import { runCallAction } from "@utils/native/call_bridge";
    import { coldStartIntents, consumeColdStartIntent } from "@utils/native/coldStart.svelte";
    import { openDeepLink } from "@utils/native/notification_channels";
    import {
        anonUserStore,
        chatsInitialisedStore,
        notFoundStore,
        OpenChat,
        routeForScope,
        routerReadyStore,
        routeStore,
        selectedChatIdStore,
        selectedCommunityIdStore,
        sharedDraftText,
        subscribe,
        type RouteParams,
    } from "@client";
    import { pendingShareStore } from "@stores/pendingShare";
    import page from "page";
    import { BackEntries, provideBackEntries } from "../shell/backEntries";
    import { getContext, onMount, untrack, type Snippet } from "svelte";

    let { children }: { children: Snippet } = $props();

    const client = getContext<OpenChat>("client");

    // a browser's back closes what's open over the page first (the shell says what is)
    const backEntries = new BackEntries(!client.isNativeApp());
    provideBackEntries(backEntries);

    function parsePathParams(fn: (ctx: PageJS.Context) => RouteParams) {
        return (ctx: PageJS.Context, next: () => void) => {
            client.setRouteParams(ctx, fn(ctx));
            next();
        };
    }

    function track(ctx: PageJS.Context, next: () => void) {
        gtag("event", "page_view", { page_location: ctx.pathname });
        next();
    }

    onMount(() => {
        const onLinkClick = handleLinkClick(client, navigate);
        document.addEventListener("click", onLinkClick, { capture: true });

        for (const { path, to } of redirectTable) {
            page(path, (ctx) => page.redirect(to(ctx.params)));
        }
        for (const { path, parse } of routeTable) {
            // not found isn't a page view, as in the existing routers
            const tracking = path === "*" ? [] : [track];
            page(path, parsePathParams(parse), ...tracking, () => {
                notFoundStore.set(path === "*");
            });
        }
        const stopBackEntries = backEntries.listen();
        page.start({ click: false });
        const stopHistoryTracking = initNavigationHistoryTracking();
        // navigate() waits until what's open over the page has no entries left in the history
        const unsubscribe = subscribe("closeModalStack", () =>
            backEntries.onPage(flushPendingNavigation),
        );
        routerReadyStore.set(true);

        return () => {
            unsubscribe();
            stopHistoryTracking();
            stopBackEntries();
            document.removeEventListener("click", onLinkClick, { capture: true });
            page.stop();
        };
    });

    // What a cold start parked (an answered native ring, else a deep link, else a notification
    // tap: coldStart.svelte.ts), opened as soon as it lands once the chats are in and "/" has gone
    // to its chat list, whatever the user is looking at by then. The parked intents are reactive,
    // so one that lands after this first looks is still opened at once, not on some later visit.
    $effect(() => {
        if (
            $chatsInitialisedStore &&
            $routeStore.kind !== "home_route" &&
            coldStartIntents.pending
        ) {
            untrack(openColdStartIntent);
        }
    });

    // a community or chat selected again is looked up again (RouteEffects): its page waits for
    // that lookup (an invite link's) rather than saying it wasn't found last time
    $effect(() => {
        const id = $selectedCommunityIdStore;
        if (id !== undefined) untrack(() => missingCommunities.lookupStarted(id));
    });
    $effect(() => {
        const id = $selectedChatIdStore;
        if (id !== undefined) untrack(() => missingChats.lookupStarted(id));
    });

    // What was shared to the installed web app (/share?title&text&url, the manifest's share target)
    // goes where the native apps' shares do: the chat picker (AppShareSheet), over the chat list.
    // The list takes the link's place in the history, so neither a refresh nor Back shares it
    // again. Signed out, the link stays in the URL, and this runs once they're signed in.
    function onRoute(route: RouteParams) {
        if (!client.isShareRoute(route) || $anonUserStore) return;
        const { title, text, url } = route;
        if (sharedDraftText(route) !== "") pendingShareStore.set({ title, text, url, files: [] });
        navigate(routeForScope(client.getDefaultScope()), "auto");
    }

    function openColdStartIntent() {
        const intent = consumeColdStartIntent();
        switch (intent?.kind) {
            case "call":
                runCallAction(intent.action);
                break;
            case "deep_link":
                // a landing page link opens outside the app (openDeepLink), leaving the list
                openDeepLink(intent.url);
                break;
            case "notification":
                navigate(intent.path, "notification");
                break;
        }
    }
</script>

<RouteEffects
    onCommunityNotFound={(id) => missingCommunities.add(id)}
    onChatNotFound={(id) => missingChats.add(id)}
    {onRoute}
/>

{@render children()}
