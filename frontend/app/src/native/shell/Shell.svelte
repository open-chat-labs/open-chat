<!-- The native shell (native design notes §1 Structure): five tabs, each with its own push stack.
     The URL names the screen showing (router/locations.ts); each tab keeps its stack (TabStacks), so
     it comes back as it was left. The tab bar shows only on a tab's root; a pushed screen has the
     whole window (showsTabBar). While the app updates itself over the air, a row above the tab bar
     shows it (UpdateRow). A pushed screen slides in from the inline end over the screen under
     it, which moves 28% of the way out the other side (a tab's root with its tab bar, as one), in
     .34s, and Back slides it off again as the one under it comes back, in .24s (motion.ts). Android's
     system back closes an open sheet or menu first, then pops (back.ts). In the iOS app, a drag from the window's inline
     start edge drags the top screen off the same way, following the finger (edgeSwipe.ts). On a tab's root, a sideways
     drag swipes to the neighbouring tab (tabSwipe.ts); switching tabs slides only the two screens, old and new.
     Signed out, it's the signed-out start instead (features/start), whatever the URL; the
     marketing pages are the web tree's, outside the tabs. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import TabBar from "@openchat/ui/src/native/TabBar.svelte";
    import UpdateRow from "@openchat/ui/src/native/UpdateRow.svelte";
    import { UPDATE_ROW_HEIGHT } from "@openchat/ui/src/native/updateRow";
    import { Presence } from "@openchat/ui/src/native/presence.svelte";
    import { useBundleUpdate } from "@src/logic/appUpdate/bundleUpdate.svelte";
    import { dismissedRoute, subscribeAppEvents } from "@src/logic/appEvents/appEvents";
    import { previewingCommunity } from "@src/logic/join/previewBar";
    import { shownAsPreview } from "../features/communities/community.adapter";
    import { disableWalletFeature } from "@src/utils/features";
    import { loadAhead } from "@src/utils/loadAhead";
    import {
        loadsAnotherTree,
        STARTUP_LAYOUT_CONTEXT,
        type StartupLayout,
    } from "@src/utils/layout";
    import { navigate } from "@src/utils/navigation";
    import {
        allUsersStore,
        anonUserStore,
        chatsInitialisedStore,
        communitiesStore,
        communityRestricted,
        currentUserIdStore,
        defaultCommunity,
        eventsStore,
        identityStateStore,
        lastSelectedCommunityIdStore,
        messageActivitySummaryStore,
        messagesRead,
        OpenChat,
        pathContextStore,
        querystringStore,
        routeStore,
        selectedChatSummaryStore,
        serverGroupChatsStore,
        sortedCommunitiesStore,
        identityLoadFailedStore,
        storageUnavailableStore,
        unreadCommunityChannelCountsStore,
        unreadDirectCountsStore,
        unreadGroupCountsStore,
        unrestrictedChatsUnread,
        unrestrictedCommunities,
        unrestrictedCommunitiesUnread,
        chatIdentifierToString,
        ownUserAvatarUrl,
        type ChatIdentifier,
        type CommunityIdentifier,
        signedInHere,
    } from "@client";
    import { PendingRemovals } from "@src/logic/chats/pendingRemovals.svelte";
    import { communitySearchState } from "@src/stores/search.svelte";
    import { UNDO_TOAST_MS } from "@openchat/ui/src/native/toastQueue.svelte";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { MediaQuery } from "svelte/reactivity";
    import { _ } from "svelte-i18n";
    import { minimizeApp } from "tauri-plugin-oc-api";
    import { activeVideoCall } from "@src/stores/video";
    import { screenBackground, type ScreenBackground } from "../browserBars";
    import ScreenHost from "../features/app/ScreenHost.svelte";
    import { callScreenShows } from "../features/call/call.adapter";
    import CallHost from "../features/call/CallHost.svelte";
    import AchievementToastHost from "../features/chit/AchievementToastHost.svelte";
    import FullScreenRingAlert from "../features/call/FullScreenRingAlert.svelte";
    import TokenPriceSheet from "../features/cashtag/TokenPriceSheet.svelte";
    import AppShareSheet from "../features/share/AppShareSheet.svelte";
    import { screenModules, type ScreenContext } from "../features/app/screens";
    import { messagesIn, messagesShown } from "../features/conversation/messagesIn";
    import { StartStack, startEntry, startStepFor } from "../features/start/startStack.svelte";
    import {
        showsTabBar,
        toastsAbove,
        locationFor,
        NATIVE_TABS,
        openChat,
        tabRootStep,
        tabRootUrl,
        type LocalScreen,
        type NativeLocation,
        type NativeTabId,
        type TabsLocation,
    } from "../router/locations";
    import { releaseVelocity, type DragSample } from "@openchat/ui/src/native/sheetDrag";
    import {
        ToastQueue,
        type PendingToast,
        type ToastAction,
        type ToastUndo,
    } from "@openchat/ui/src/native/toastQueue.svelte";
    import { toastStore } from "@src/stores/toast";
    import { backAction } from "./back";
    import { useBackEntries } from "./backEntries";
    import { listenForSystemBack } from "./systemBack";
    import { openOnWeb, websiteOpener } from "./onWeb";
    import {
        edgeBackTransforms,
        edgeRelease,
        popOut,
        pushIn,
        TAB_BAR_HIDE_MS,
        underneathMs,
    } from "./motion";
    import { atStartEdge, backProgress } from "@openchat/ui/src/lib/edgeSwipe";
    import { tauriApp } from "../systemBars";
    import { providePushScreen } from "./pushScreen";
    import { scrollToTop } from "./scrollToTop";
    import { Overlays, useOverlay } from "./overlays.svelte";
    import { tabBarTabs } from "./tabBar.adapter";
    import { TabBarHides } from "./tabBarHides.svelte";
    import { TabStacks } from "./tabStacks.svelte";
    import {
        startsSwipe,
        swipeAxis,
        swipeOffset,
        swipeRelease,
        swipeStep,
        tabSlide,
        type SwipeAxis,
    } from "./tabSwipe";
    import { useOfflineIndicator } from "@src/logic/network/offlineIndicator.svelte";
    import OfflineStrip from "@openchat/ui/src/lib/components/OfflineStrip.svelte";
    import { ToastFloors } from "./toastFloors.svelte";
    import Toasts from "./Toasts.svelte";
    import AppUpdateSheet from "./AppUpdateSheet.svelte";
    import PinSheet from "./PinSheet.svelte";
    import RecoveryEmailPrompt from "./RecoveryEmailPrompt.svelte";
    import NotificationsPrompt from "./NotificationsPrompt.svelte";
    import TermsSheet from "./TermsSheet.svelte";

    type Props = {
        /** The background showing, now and as it changes: what a browser's bars take. */
        onBackground: (background: ScreenBackground) => void;
    };

    let { onBackground }: Props = $props();

    const client = getContext<OpenChat>("client");

    const stacks = new TabStacks();
    // leaves and deletes waiting out their Undo, for the whole app (ScreenContext.removals);
    // anything still waiting is sent when the shell goes (a sign-out)
    const removals = new PendingRemovals(UNDO_TOAST_MS);
    onDestroy(() => removals.flush());
    const overlays = new Overlays();
    // the screens' own toasts (Undo), in place of the app's (Toasts)
    const toasts = new ToastQueue();
    onMount(() => () => toasts.dispose());

    // A store build turns away a link to restricted content (the client's `restrictedContent`):
    // "Content not available", and closing it goes away from what can't be shown (dismissedRoute,
    // as v2 and the web do)
    let restricted = $state(false);
    function closeRestricted() {
        restricted = false;
        navigate(dismissedRoute(client));
    }
    useOverlay(overlays, () => restricted, closeRestricted);

    // The client's app-wide events, as every tree handles them (logic/appEvents): the user's own
    // suspension changing starts the app again, a push brings its chat up to date, and a call
    // started elsewhere rings
    onMount(() =>
        subscribeAppEvents(client, (outcome) => {
            switch (outcome.kind) {
                case "show":
                    // a chat or community that isn't there, or can't be seen, is said in its place
                    // (router/missing), and suspending someone is SuspendSheet's
                    if (outcome.dialog.kind === "restricted_content") restricted = true;
                    break;
                case "join":
                    // a ?autojoin link opens its chat, and the user presses Join there
                    break;
                case "failed":
                    toastStore.showFailureToast(outcome.message);
                    break;
                case "navigate":
                    // the chat that's open has gone (the user was removed from it)
                    navigate(outcome.path);
                    break;
                default:
                    outcome satisfies never;
            }
        }),
    );
    // the offline strip across the top, while the app is offline (#10564): its height, 0 while
    // it's closed, goes on the root as --offline-strip, so the screens under it (the stage's
    // --safe-top) and the call's overlays outside the shell keep clear of it
    const offline = useOfflineIndicator();
    let offlineStripHeight = $state(0);

    // The Communities tab's community when a URL doesn't name one (Explore): the one the tab shows,
    // else the default (the last selected, else the first), never one only being previewed, nor in
    // a store build a restricted one
    const defaultCommunityId = $derived(
        defaultCommunity(
            $lastSelectedCommunityIdStore,
            (id) => {
                const community = $communitiesStore.get(id);
                return community !== undefined &&
                    !previewingCommunity(community) &&
                    !communityRestricted(community)
                    ? community
                    : undefined;
            },
            unrestrictedCommunities($sortedCommunitiesStore).filter((c) => !previewingCommunity(c)),
        )?.id,
    );
    // a community being previewed, or on its way to be, is pushed over Explore (locations:
    // communitySteps; shownAsPreview)
    function previewing(id: CommunityIdentifier): boolean {
        return shownAsPreview($communitiesStore.get(id), $chatsInitialisedStore, (c) =>
            previewingCommunity(c),
        );
    }

    function communityShown(): CommunityIdentifier | undefined {
        const root = stacks.root("communities")?.screen;
        return root?.kind === "communities" ? root.communityId : undefined;
    }

    const url = $derived(
        $pathContextStore?.path ?? `${window.location.pathname}${window.location.search}`,
    );

    // Signed out, the signed-out start shows (features/start): from someone signed out until
    // there's a user, a sign-in or sign-up started there included; a spinner while a session from
    // before loads. It starts again each time it shows (after a sign-out, at Welcome; for an
    // identity without an account, at Pick a username). A link's `?auth=` is read now, before "/"
    // goes on to the chat list without it (#11015).
    const start = new StartStack(querystringStore.value.getAll("auth"));
    let onStart = $state(false);
    const entry = $derived(
        startEntry(
            $identityStateStore,
            $anonUserStore,
            onStart,
            $identityLoadFailedStore,
            $storageUnavailableStore,
        ),
    );
    $effect(() => {
        const now = entry;
        untrack(() => {
            if (now === "start" && !onStart) start.reset(startStepFor($identityStateStore));
            if (now !== "loading" && now !== "failed") onStart = now === "start";
        });
    });

    // "/" for someone signed out is the website's home page in a phone's browser (#11247). main.ts
    // loads that straight away; the start only finds out here when the session it went by has expired
    const startup = getContext<StartupLayout | undefined>(STARTUP_LAYOUT_CONTEXT);
    const homePage = $derived.by(() => {
        // the record is made as the identity changes
        void $identityStateStore;
        const { pathname } = new URL(url, window.location.origin);
        return (
            entry === "start" &&
            startup !== undefined &&
            loadsAnotherTree(startup, pathname, signedInHere())
        );
    });

    const location: NativeLocation = $derived(
        locationFor($routeStore, url, {
            signedOut: entry !== "app",
            homePage,
            // what the tab shows is the stacks' own state, not something to recompute on
            community: untrack(communityShown) ?? defaultCommunityId,
            previewing,
            exploreText: communitySearchState.term,
            // an app store build has no wallet to go to
            wallet: !disableWalletFeature,
        }),
    );

    // the offline strip's height while it's open, in the tabs only
    const offlineStrip = $derived(
        location.area === "tabs" && offline.shown ? offlineStripHeight : 0,
    );
    $effect(() => {
        document.documentElement.style.setProperty("--offline-strip", `${offlineStrip}px`);
    });
    onDestroy(() => document.documentElement.style.removeProperty("--offline-strip"));

    // An update of the app over the air (#10566): a row above the tab bar, on every tab's root, with
    // the download and then Reload, which stays until it's pressed (closing the app and opening it
    // again takes the update too). The row's height goes on the root as --update-row, which
    // --tab-bar-h counts in, so the roots, the FAB, the toasts and the call's pill make room for it
    const bundleUpdate = useBundleUpdate();
    const updateRow = $derived(location.area === "tabs" ? bundleUpdate.row : undefined);
    const updateRowHeight = $derived(updateRow === undefined ? "0px" : UPDATE_ROW_HEIGHT);
    $effect(() => {
        document.documentElement.style.setProperty("--update-row", updateRowHeight);
    });
    onDestroy(() => document.documentElement.style.removeProperty("--update-row"));

    // The stacks go where the URL is once the screens it shows can show at once (their chunks in:
    // screenModules), so the screen before stays until then rather than a blank one or a spinner.
    // The shell preloads every screen's chunk once the chats are in, so that's almost always at once. A
    // conversation pushed anew also waits for its first messages, from the device's cache, so it
    // slides in with them (messagesIn), up to MESSAGES_WAIT_MS.
    const MESSAGES_WAIT_MS = 600;
    let arrival = 0;
    // where the stacks last went
    let arrived = $state.raw<TabsLocation>();
    $effect(() => {
        const here = location;
        if (here.area !== "tabs") return;
        const at: TabsLocation = here;
        untrack(() => {
            const mine = ++arrival;
            const kinds = at.steps.map((s) => s.screen.kind);
            const opening = newConversation(at);
            if (
                screenModules.ready(kinds) &&
                (opening === undefined ||
                    messagesShown(opening, selectedChatSummaryStore.value, eventsStore.value))
            ) {
                arriveAt(at);
                return;
            }
            void ready();

            async function ready() {
                try {
                    await screenModules.loadAll(kinds);
                } catch (err) {
                    // ScreenHost says it didn't load, with a retry
                    console.warn("Couldn't load a screen", err);
                }
                if (opening !== undefined) {
                    await messagesIn(
                        opening,
                        { selected: selectedChatSummaryStore, events: eventsStore },
                        MESSAGES_WAIT_MS,
                    );
                }
                // unless the URL has moved on meanwhile
                if (mine === arrival) arriveAt(at);
            }
        });
    });

    // the chat of a conversation `at` pushes that its tab's stack doesn't have yet
    function newConversation(at: TabsLocation): ChatIdentifier | undefined {
        const top = at.steps[at.steps.length - 1];
        if (top?.screen.kind !== "conversation") return undefined;
        const current = stacks.stackOf(at.tab) ?? [];
        return current.some((s) => s.key === top.key) ? undefined : top.screen.route.chatId;
    }

    function arriveAt(at: TabsLocation) {
        stacks.arrive(at);
        arrived = at;
        // a chat opened while its leave or delete waits out the Undo: opening it takes that back,
        // or it would go while they're in it (search, New chat, a link alike)
        const chat = openChat(at);
        if (chat !== undefined) removals.undo(chatIdentifierToString(chat));
    }

    // A screen with no URL is pushed once its chunk is in, as one with a URL is, over the screen
    // that's showing then: one the user has left meanwhile isn't (the screens under it may have been
    // worked out again, as a link opening the app does)
    async function push(screen: LocalScreen): Promise<boolean> {
        if (!screenModules.ready([screen.kind])) {
            const top = topKey();
            try {
                await screenModules.load(screen.kind);
            } catch (err) {
                console.warn("Couldn't load a screen", err);
            }
            if (topKey() !== top) return false;
        }
        stacks.push(screen);
        return true;
    }

    // every screen's chunk, the tabs' roots first
    $effect(() => loadAhead($chatsInitialisedStore, () => void screenModules.preload()));

    // the marketing pages (Landing, Learn, the terms …) are the website's: one the app is sent to
    // opens in the browser, and the app goes back where it was (the start or the chats when it was
    // the first page). In a browser the page loads in this tab instead (onWeb)
    $effect(() => {
        if (location.area !== "marketing") return;
        untrack(() => {
            const opener = websiteOpener(client.isNativeApp());
            if (openOnWeb(url, client.canonicalOrigin(), opener, true) === "left") return;
            if (history.length > 1) history.back();
            else navigate("/", "auto");
        });
    });

    const pushed = $derived(stacks.steps.slice(1));
    // A tab's root that takes the whole window for now (the Chats tab's search): the top
    // screen's say (ScreenContext.hideTabBar)
    const hides = new TabBarHides();
    const barHidden = $derived(hides.hidden(stacks.steps[stacks.steps.length - 1]?.key));
    // only a browser's bars ask, where the app draws the calls itself
    const background = $derived(
        screenBackground(location.area, stacks.steps, callScreenShows($activeVideoCall, true)),
    );
    $effect(() => onBackground(background));

    // the tab bar stays under pushed screens, but not inside a conversation
    const barShown = $derived(showsTabBar(stacks.steps, barHidden));
    // The root reaches the window's bottom as soon as the bar starts down, so what it shows takes
    // the room at once (the bar slides off over it, nothing opens up behind), and keeps it until
    // the bar is back up over it again (`TAB_BAR_HIDE_MS`): no gap either way
    const rootFull = new Presence(TAB_BAR_HIDE_MS);
    $effect.pre(() => {
        const hidden = barHidden;
        untrack(() => rootFull.set(hidden));
    });
    onDestroy(() => rootFull.dispose());
    // with reduced motion the bar snaps back at once, so the root gives its room back at once too
    const reducedMotionQuery = new MediaQuery("(prefers-reduced-motion: reduce)");
    const rootIsFull = $derived(barHidden || (rootFull.mounted && !reducedMotionQuery.current));
    // a tab's root and its bar, under a pushed screen, move out as one as it's pushed
    const covered = $derived(pushed.length > 0);
    // the screen iOS's edge swipe took off (below), which goes without popOut's slide
    let swipedBack = $state<string | undefined>();
    // how long the screen under the top one takes to move, with the top one's slide; at once
    // after an edge swipe took the top one off, as it's moved back already
    const underneath = $derived(
        `${stacks.change === "pop" && swipedBack !== undefined ? 0 : underneathMs(stacks.change)}ms`,
    );

    const labels: Record<NativeTabId, string> = $derived({
        chats: $_("native.tabs.chats"),
        communities: $_("native.tabs.communities"),
        wallet: $_("native.tabs.wallet"),
        activity: $_("native.tabs.activity"),
        you: $_("native.tabs.you"),
    });

    const user = $derived($allUsersStore.get($currentUserIdStore));
    const chatsUnread = $derived.by(() => {
        void $messagesRead;
        return unrestrictedChatsUnread(
            $unreadDirectCountsStore,
            $unreadGroupCountsStore,
            $serverGroupChatsStore,
            (chats) => messagesRead.combinedUnreadCountForChats(chats),
        );
    });
    const tabs = $derived(
        tabBarTabs({
            labels,
            chatsUnread,
            communitiesUnread: unrestrictedCommunitiesUnread(
                $sortedCommunitiesStore,
                $unreadCommunityChannelCountsStore,
            ),
            activityUnread: $messageActivitySummaryStore.unreadCount > 0,
            photoUrl: ownUserAvatarUrl(user),
            wallet: !disableWalletFeature,
        }),
    );
    const tabIds = $derived(tabs.map((t) => t.id));
    const tabIndex = $derived(Math.max(0, tabIds.indexOf(stacks.tab)));

    // ---- Switching tabs: only the old screen and the new one move (tabSlide), whichever tabs lie
    // between them in the bar. The design says nothing about it (its prototype slides the whole row
    // of tabs past), so this is ours. After a swipe, the screens carry on from where the drag left
    // them (`handoff`).

    const SLIDE_MS = 320;
    const panes: Partial<Record<NativeTabId, HTMLElement>> = $state({});
    let handoff: { from: NativeTabId; to: NativeTabId; fromX: number; toX: number } | undefined;
    let shownTab: NativeTabId = untrack(() => stacks.tab);

    $effect(() => {
        const tab = stacks.tab;
        untrack(() => {
            if (tab !== shownTab) slideTabs(shownTab, tab);
            shownTab = tab;
            handoff = undefined;
        });
    });

    function reducedMotion(): boolean {
        return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    }

    function rtl(): boolean {
        return document.documentElement.dir === "rtl";
    }

    function ease(): string {
        return (
            getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() ||
            "ease-out"
        );
    }

    function slideTabs(from: NativeTabId, to: NativeTabId) {
        const outgoing = panes[from];
        const incoming = panes[to];
        if (outgoing === undefined || incoming === undefined || reducedMotion()) return;
        const width = incoming.clientWidth;
        let start: { outgoing: [string, string]; incoming: string; duration: number };
        if (handoff?.from === from && handoff.to === to && width > 0) {
            // carry on from the drag: both move the rest of the way together
            start = {
                outgoing: [`${handoff.fromX}px`, `${handoff.fromX - handoff.toX}px`],
                incoming: `${handoff.toX}px`,
                duration: Math.max(120, SLIDE_MS * (Math.abs(handoff.toX) / width)),
            };
        } else {
            const slide = tabSlide(tabIds.indexOf(from), tabIds.indexOf(to), rtl());
            start = {
                outgoing: ["0%", `${slide.outgoingTo * 100}%`],
                incoming: `${slide.incomingFrom * 100}%`,
                duration: SLIDE_MS,
            };
        }
        const options = { duration: start.duration, easing: ease() };
        incoming.animate(
            [{ transform: `translateX(${start.incoming})` }, { transform: "translateX(0)" }],
            options,
        );
        // the old screen is hidden once the new one shows: it stays visible while it goes
        outgoing.animate(
            [
                { transform: `translateX(${start.outgoing[0]})`, visibility: "visible" },
                { transform: `translateX(${start.outgoing[1]})`, visibility: "visible" },
            ],
            options,
        );
    }

    // ---- Swiping between tabs on a tab's root (tabSwipe.ts). Touch and pen only: a mouse drag
    // selects text. A drag that starts mostly vertical is the content's scroll, and one starting in
    // something that scrolls sideways itself, an input or [data-tab-swipe="off"] is left to it.

    type Gesture = {
        pointerId: number;
        x0: number;
        y0: number;
        width: number;
        axis: SwipeAxis;
        samples: DragSample[];
    };
    let gesture: Gesture | undefined;
    // the drag showing: the root's screen `offset` px across, and the neighbouring tab's beside it
    let drag = $state<{ offset: number; neighbour: NativeTabId | undefined } | undefined>();
    // a sideways drag ends on a click, which isn't one
    let swallowClick = false;

    function leftToContent(target: EventTarget | null, root: HTMLElement): boolean {
        for (
            let el = target instanceof Element ? target : null;
            el && el !== root;
            el = el.parentElement
        ) {
            if (el instanceof HTMLElement) {
                if (el.dataset.tabSwipe === "off" || el.isContentEditable) return true;
                if (el.matches("input, textarea, select")) return true;
                const overflow = getComputedStyle(el).overflowX;
                if (
                    (overflow === "auto" || overflow === "scroll") &&
                    el.scrollWidth > el.clientWidth
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    function onPointerDown(e: PointerEvent & { currentTarget: HTMLElement }) {
        if (e.pointerType === "mouse" || !e.isPrimary || pushed.length > 0) return;
        const root = e.currentTarget.getBoundingClientRect();
        if (!startsSwipe(e.clientX - root.left, root.width)) return;
        if (leftToContent(e.target, e.currentTarget)) return;
        gesture = {
            pointerId: e.pointerId,
            x0: e.clientX,
            y0: e.clientY,
            width: root.width,
            axis: "undecided",
            samples: [{ t: e.timeStamp, y: e.clientX }],
        };
    }

    function onPointerMove(e: PointerEvent & { currentTarget: HTMLElement }) {
        if (gesture === undefined || e.pointerId !== gesture.pointerId) return;
        const dx = e.clientX - gesture.x0;
        if (gesture.axis === "undecided") {
            gesture.axis = swipeAxis(dx, e.clientY - gesture.y0);
            if (gesture.axis === "vertical") {
                gesture = undefined;
                return;
            }
            if (gesture.axis === "sideways") {
                e.currentTarget.setPointerCapture(e.pointerId);
                primeNeighbours();
            }
        }
        if (gesture.axis !== "sideways") return;
        // the samples' y is the pointer's x: releaseVelocity reads one axis
        gesture.samples.push({ t: e.timeStamp, y: e.clientX });
        const neighbour = tabIds[tabIndex + swipeStep(dx, rtl())];
        drag = {
            offset: reducedMotion() ? 0 : swipeOffset(dx, tabIndex, tabIds.length, rtl()),
            neighbour: neighbour !== stacks.tab ? neighbour : undefined,
        };
    }

    function onPointerUp(e: PointerEvent) {
        const ended = gesture;
        if (ended === undefined || e.pointerId !== ended.pointerId) return;
        gesture = undefined;
        if (ended.axis !== "sideways") return;
        swallowClick = true;
        setTimeout(() => (swallowClick = false));
        const dx = e.clientX - ended.x0;
        const velocity = releaseVelocity(ended.samples, e.timeStamp);
        const target =
            e.type === "pointerup"
                ? swipeRelease(dx, ended.width, velocity, tabIndex, tabIds.length, rtl())
                : undefined;
        const shown = drag;
        drag = undefined;
        const to = target !== undefined ? tabIds[target] : undefined;
        if (to !== undefined) {
            const offset = shown?.offset ?? 0;
            handoff = {
                from: stacks.tab,
                to,
                fromX: offset,
                toX: offset - Math.sign(dx) * ended.width,
            };
            selectTab(to);
        } else if (shown !== undefined) {
            springBack(shown.offset, shown.neighbour, ended.width, dx);
        }
    }

    // the tabs either side, drawn while the swipe drags one in, a tab not opened yet included
    function primeNeighbours() {
        const community = communityShown() ?? defaultCommunityId;
        for (const tab of [tabIds[tabIndex - 1], tabIds[tabIndex + 1]]) {
            if (tab !== undefined) stacks.prime(tab, tabRootStep(tab, community));
        }
    }

    function springBack(
        offset: number,
        neighbour: NativeTabId | undefined,
        width: number,
        dx: number,
    ) {
        if (offset === 0) return;
        const options = { duration: 240, easing: ease() };
        panes[stacks.tab]?.animate(
            [{ transform: `translateX(${offset}px)` }, { transform: "translateX(0)" }],
            options,
        );
        if (neighbour !== undefined) {
            const beside = -Math.sign(dx) * width;
            panes[neighbour]?.animate(
                [
                    { transform: `translateX(${offset + beside}px)`, visibility: "visible" },
                    { transform: `translateX(${beside}px)`, visibility: "visible" },
                ],
                options,
            );
        }
    }

    function paneTransform(tab: NativeTabId): string | undefined {
        if (drag === undefined) return undefined;
        if (tab === stacks.tab) return `translateX(${drag.offset}px)`;
        if (tab === drag.neighbour) {
            const dx = drag.offset;
            return `translateX(calc(${dx}px + ${dx < 0 ? 100 : -100}%))`;
        }
        return undefined;
    }

    // Once a drag is sideways, the browser mustn't pan whatever scrolls under it, which would cancel
    // the pointer. Until then only touch-action holds it (.root, and each scroller in a root).
    // A touchmove listener can only stop that when it isn't passive, which Svelte's are.
    let rootEl: HTMLElement | undefined = $state();
    $effect(() => {
        const el = rootEl;
        if (el === undefined) return;
        const holdPan = (e: TouchEvent) => {
            if (gesture?.axis === "sideways" && e.cancelable) e.preventDefault();
        };
        el.addEventListener("touchmove", holdPan, { passive: false });
        return () => el.removeEventListener("touchmove", holdPan);
    });
    // the same for the edge swipe over a pushed screen
    let stageEl: HTMLElement | undefined = $state();
    $effect(() => {
        const el = stageEl;
        if (el === undefined) return;
        const holdPan = (e: TouchEvent) => {
            if (edgeGesture?.axis === "sideways" && e.cancelable) e.preventDefault();
        };
        el.addEventListener("touchmove", holdPan, { passive: false });
        return () => el.removeEventListener("touchmove", holdPan);
    });

    function onClickCapture(e: MouseEvent) {
        if (!swallowClick) return;
        swallowClick = false;
        e.stopPropagation();
        e.preventDefault();
    }

    // Tapping a tab opens it where it was left (its root the first time); tapping the tab showing
    // takes its stack back to the root, and on the root already, scrolls it to the top
    function selectTab(id: string) {
        const tab = NATIVE_TABS.find((t) => t === id);
        if (tab === undefined) return;
        if (tab === stacks.tab && location.area === "tabs") {
            const atRoot = !stacks.popLocals() && stacks.steps.length === 1;
            const root = stacks.root(tab);
            if (root !== undefined && stacks.steps.length > 1) navigate(root.url, "dismiss");
            if (atRoot) paneToTop(panes[tab]);
            return;
        }
        navigate(stacks.topUrl(tab) ?? tabRootUrl(tab, communityShown() ?? defaultCommunityId));
    }

    // each screen has its own scroller, so whichever ones in the pane have moved
    let toTop: (() => void)[] = [];
    function paneToTop(pane: HTMLElement | undefined) {
        stopToTop();
        const reduced = reducedMotion();
        for (const el of pane?.querySelectorAll<HTMLElement>("*") ?? []) {
            if (el.scrollTop > 0) toTop.push(scrollToTop(el, reduced));
        }
    }
    function stopToTop() {
        for (const stop of toTop) stop();
        toTop = [];
    }
    onDestroy(stopToTop);

    // ---- iOS's edge swipe back (native design notes §2; edgeSwipe.ts): a touch drag from the
    // window's inline start edge drags the top pushed screen off over the one under it, the push
    // motion following the finger (edgeBackTransforms), and goes Back if let go far enough or
    // flicked; otherwise it springs back. With something open over that screen (a sheet, a photo
    // full screen) the swipe closes it instead and the screen stays. Only in the iOS app: Android has its system back, and a
    // browser its own edge swipe. With reduced motion nothing moves, and letting go still goes back.

    const EDGE_BACK = tauriApp() === "ios";
    type EdgeGesture = {
        pointerId: number;
        key: string;
        x0: number;
        y0: number;
        width: number;
        axis: SwipeAxis;
        samples: DragSample[];
        // something was open over the screen: the swipe closes that, and the screen doesn't move
        overlayOpen: boolean;
    };
    let edgeGesture: EdgeGesture | undefined;
    // the top screen's (`key`) drag, `progress` of the way back; `settleMs` while it finishes or
    // springs back once let go
    let edgeDrag = $state<{ key: string; progress: number; settleMs: number } | undefined>();
    let edgeTimer: ReturnType<typeof setTimeout> | undefined;
    const edgeMotion = $derived.by(() => {
        if (edgeDrag === undefined || edgeDrag.key !== pushed[pushed.length - 1]?.key) return;
        return {
            ...edgeBackTransforms(edgeDrag.progress, rtl()),
            transition:
                edgeDrag.settleMs > 0 ? `transform ${edgeDrag.settleMs}ms var(--ease-out)` : "none",
        };
    });
    // once the swiped screen has gone, the screen under it is the top, where it already is
    $effect(() => {
        const top = pushed[pushed.length - 1]?.key;
        untrack(() => {
            if (edgeDrag !== undefined && edgeDrag.key !== top) edgeDrag = undefined;
        });
    });
    onDestroy(() => clearTimeout(edgeTimer));

    function onEdgeDown(e: PointerEvent & { currentTarget: HTMLElement }, key: string) {
        if (!EDGE_BACK || e.pointerType === "mouse" || !e.isPrimary || edgeDrag !== undefined) return;
        const stage = e.currentTarget.getBoundingClientRect();
        if (!atStartEdge(e.clientX - stage.left, stage.width, rtl())) return;
        edgeGesture = {
            pointerId: e.pointerId,
            key,
            x0: e.clientX,
            y0: e.clientY,
            width: stage.width,
            axis: "undecided",
            samples: [{ t: e.timeStamp, y: e.clientX }],
            overlayOpen: overlays.any,
        };
    }

    function onEdgeMove(e: PointerEvent & { currentTarget: HTMLElement }) {
        const g = edgeGesture;
        if (g === undefined || e.pointerId !== g.pointerId) return;
        const dx = e.clientX - g.x0;
        if (g.axis === "undecided") {
            g.axis = swipeAxis(dx, e.clientY - g.y0);
            if (g.axis === "vertical") {
                edgeGesture = undefined;
                return;
            }
            if (g.axis === "sideways") e.currentTarget.setPointerCapture(e.pointerId);
        }
        if (g.axis !== "sideways") return;
        // the samples' y is the pointer's x: releaseVelocity reads one axis
        g.samples.push({ t: e.timeStamp, y: e.clientX });
        if (!reducedMotion() && !g.overlayOpen) {
            edgeDrag = { key: g.key, progress: backProgress(dx, g.width, rtl()), settleMs: 0 };
        }
    }

    function onEdgeUp(e: PointerEvent) {
        const g = edgeGesture;
        if (g === undefined || e.pointerId !== g.pointerId) return;
        edgeGesture = undefined;
        if (g.axis !== "sideways") return;
        swallowClick = true;
        setTimeout(() => (swallowClick = false));
        const release = edgeRelease(
            {
                released: e.type === "pointerup",
                dx: e.clientX - g.x0,
                width: g.width,
                velocity: releaseVelocity(g.samples, e.timeStamp),
                rtl: rtl(),
                overlayOpen: g.overlayOpen,
            },
            edgeDrag?.progress,
        );
        clearTimeout(edgeTimer);
        switch (release.kind) {
            case "stay":
                return;
            case "close_overlay":
                overlays.closeTop();
                return;
            case "back_now":
                back();
                return;
            case "settle":
                edgeDrag = { key: g.key, progress: release.back ? 1 : 0, settleMs: release.ms };
                edgeTimer = setTimeout(() => {
                    if (!release.back) {
                        edgeDrag = undefined;
                        return;
                    }
                    swipedBack = g.key;
                    back();
                    // a Back that didn't go (nothing under it) puts the screen back
                    edgeTimer = setTimeout(() => {
                        edgeDrag = undefined;
                        swipedBack = undefined;
                    }, 1000);
                }, release.ms);
        }
    }

    // The header's back: the screen under the top, going back to where it was in the history
    // when it's there (navigation.ts, "dismiss")
    function back() {
        if (stacks.popLocal()) return;
        const url = stacks.backUrl();
        if (url !== undefined) navigate(url, "dismiss");
    }

    function showToast(message: string, undo?: ToastUndo | ToastAction): () => void {
        toastStore.hideToast();
        return toasts.show(message, undo);
    }

    function showPendingToast(message: string): PendingToast {
        toastStore.hideToast();
        return toasts.showPending(message);
    }

    const shared = {
        overlays,
        push,
        toast: showToast,
        pendingToast: showPendingToast,
        removals,
    };
    providePushScreen(shared.push);
    type HostContext = Omit<ScreenContext, "toastFloor" | "onTop" | "hideTabBar" | "finished">;
    const rootContext: HostContext = { back: undefined, ...shared };
    const pushedContext: HostContext = { back, ...shared };
    // the current tab's top screen, which each screen is told whether it is (ScreenContext.onTop)
    const topKey = () => stacks.steps[stacks.steps.length - 1]?.key;
    // where toasts sit over a footer that grows: the top screen's say (ScreenContext.toastFloor)
    const floors = new ToastFloors();
    const toastFloor = $derived(floors.of(stacks.steps[stacks.steps.length - 1]?.key));

    function systemBack() {
        const action = backAction({
            overlayOpen: overlays.any,
            localTop: stacks.localTop,
            location,
            backUrl: stacks.backUrl(),
            chatsUrl: stacks.topUrl("chats") ?? tabRootUrl("chats", undefined),
            startBack: start.canGoBack,
        });
        switch (action.kind) {
            case "close_overlay":
                overlays.closeTop();
                break;
            case "pop_local":
                stacks.popLocal();
                break;
            case "navigate":
                navigate(action.url, "dismiss");
                break;
            case "start_back":
                start.back();
                break;
            case "leave":
                minimizeApp().catch(console.error);
                break;
        }
    }

    // In a browser, what's open with no URL of its own has an entry in the history, for its back to
    // close it as Android's does (backEntries.ts)
    const layersOpen = $derived.by(() => {
        switch (location.area) {
            case "tabs":
                // on its way to the URL's screen: what's open may go with the one before
                return arrived === location ? overlays.count + stacks.localCount : undefined;
            case "signed_out":
                return overlays.count + start.steps.length - 1;
            default:
                return overlays.count;
        }
    });
    const backEntries = useBackEntries();
    onDestroy(backEntries.follow({ count: () => layersOpen, closeTop: systemBack }));
    $effect(() => {
        void location;
        void layersOpen;
        backEntries.changed();
    });

    onMount(() => {
        // Android's system back reaches the app as a plugin event (systemBack.ts); iOS has none. A
        // browser's back is its history, which the stacks and backEntries follow.
        let stop: (() => void) | undefined;
        let mounted = true;
        void listen();
        return () => {
            mounted = false;
            stop?.();
        };

        async function listen() {
            const unlisten = await listenForSystemBack(tauriApp(), systemBack);
            if (mounted) stop = unlisten;
            else unlisten();
        }
    });
</script>

<!-- a chunk that didn't load (a flaky network, or a deploy since the page loaded) stays failed for
     the page's lifetime, so the retry reloads, as ScreenHost's -->
{#snippet chunkFailed()}
    <EmptyState
        preset="error"
        title={$_("unexpectedError")}
        body={$_("regionLoadFailed")}
        actionLabel="ui.common.retry"
        actionHandler={() => window.location.reload()}
    />
{/snippet}

{#if location.area === "tabs"}
    <div
        class="shell"
        data-fills-window
        style:--underneath-ms={underneath}
        style:--tab-bar-hide-ms="{TAB_BAR_HIDE_MS}ms"
    >
        <div class="stage" bind:this={stageEl}>
            <!-- the swipe is a touch shortcut for the tab bar, which keyboards and screen readers use -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
                class="root"
                class:covered
                class:full={rootIsFull}
                style:transform={pushed.length === 1 ? edgeMotion?.under : undefined}
                style:transition={pushed.length === 1 ? edgeMotion?.transition : undefined}
                inert={pushed.length > 0}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={onPointerUp}
                onpointercancel={onPointerUp}
                onclickcapture={onClickCapture}
                bind:this={rootEl}
            >
                {#each tabIds as tab (tab)}
                    {@const root = stacks.root(tab)}
                    <section
                        class="pane"
                        class:current={tab === stacks.tab}
                        class:neighbour={tab === drag?.neighbour}
                        inert={tab !== stacks.tab}
                        style:transform={paneTransform(tab)}
                        bind:this={panes[tab]}
                    >
                        <!-- a tab's root is mounted the first time it shows, then kept -->
                        {#if root !== undefined}
                            <ScreenHost
                                step={root}
                                root={{ title: labels[tab] }}
                                context={rootContext}
                                {topKey}
                                {floors}
                                {hides}
                                finish={(key) => stacks.finish(key)}
                            />
                        {/if}
                    </section>
                {/each}
            </div>

            <!-- another tab's stack shows as it was, without the push motion -->
            {#key stacks.tab}
                {#each pushed as step, i (step.key)}
                    {@const top = i === pushed.length - 1}
                    <!-- the edge swipe is a touch shortcut for the header's Back -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <section
                        class="pushed"
                        class:below={!top}
                        inert={!top}
                        style:transform={top
                            ? edgeMotion?.top
                            : i === pushed.length - 2
                              ? edgeMotion?.under
                              : undefined}
                        style:transition={top || i === pushed.length - 2
                            ? edgeMotion?.transition
                            : undefined}
                        onpointerdown={(e) => top && onEdgeDown(e, step.key)}
                        onpointermove={onEdgeMove}
                        onpointerup={onEdgeUp}
                        onpointercancel={onEdgeUp}
                        onclickcapture={onClickCapture}
                        in:pushIn={{
                            play: () => stacks.change !== "pop" && stacks.change !== "same",
                        }}
                        out:popOut={{
                            play: () => stacks.change === "pop" && swipedBack !== step.key,
                        }}
                    >
                        <ScreenHost
                            {step}
                            root={undefined}
                            context={pushedContext}
                            {floors}
                            {hides}
                            {topKey}
                            finish={(key) => stacks.finish(key)}
                        />
                    </section>
                {/each}
            {/key}
        </div>

        <div
            class="bar"
            class:covered
            class:hidden={barHidden}
            inert={!barShown}
            style:transform={pushed.length === 1 ? edgeMotion?.under : undefined}
            style:transition={pushed.length === 1 ? edgeMotion?.transition : undefined}
        >
            <UpdateRow update={updateRow} onReload={() => bundleUpdate.reload()} />
            <TabBar {tabs} selected={stacks.tab} onSelect={selectTab} />
        </div>

        <!-- TODO(design): the native plan has no offline indicator (#10564, #11006) -->
        <div class="offline-strip">
            <OfflineStrip
                shown={offline.shown}
                text={$_("offlineBanner")}
                bind:height={offlineStripHeight}
            />
        </div>

        <AchievementToastHost
            above={toastsAbove(stacks.steps, barHidden)}
            floor={toastFloor}
            onOpen={() => void push({ kind: "achievements" })} />
        <Toasts above={toastsAbove(stacks.steps, barHidden)} floor={toastFloor} queue={toasts} />

        <!-- a share from another app, for the chat the user picks -->
        <AppShareSheet {overlays} />
        <!-- a cashtag tapped on any screen -->
        <TokenPriceSheet {overlays} />
        <FullScreenRingAlert {overlays} />
        <!-- the client's PIN prompt, over whatever asked for it (N10b) -->
        <PinSheet {overlays} />
        <!-- the recovery email a sign-up typed, to confirm -->
        <RecoveryEmailPrompt {overlays} />
        <!-- a browser that hasn't been asked is offered notifications, once -->
        <NotificationsPrompt {overlays} />
        <!-- the terms to accept again once they've changed (#11196): over every tab and sheet, and
             not dismissible -->
        <TermsSheet {overlays} />
    </div>
{:else if location.area === "signed_out"}
    <div class="outside" data-fills-window>
        {#if entry === "loading"}
            <!-- a normal start is over within a second: until then only the background shows -->
            <Spinner delay={1000} />
        {:else if entry === "failed"}
            <!-- the session from before couldn't be loaded; still signed in, so Retry loads it again,
                 and Sign out is the way out if it never loads (#10562) -->
            <div class="load-failed">
                <EmptyState
                    preset="error"
                    title={$_("identityLoadFailed.title")}
                    body={$_("identityLoadFailed.body")}
                    actionLabel="ui.common.retry"
                    actionHandler={() => client.retryIdentityLoad()}
                />
                <Button label={$_("logout")} variant="ghost" onClick={() => client.logout()} />
            </div>
        {:else if entry === "unsupported"}
            <!-- no IndexedDB, so no sign-in can be kept: nothing to retry (#11148) -->
            <EmptyState
                preset="error"
                title={$_("storageUnavailable.title")}
                body={$_("storageUnavailable.body")}
                actionLabel="" />
        {:else}
            {#await import("../features/start/SignedOutStart.svelte") then { default: SignedOutStart }}
                <SignedOutStart {start} {overlays} />
            {:catch}
                {@render chunkFailed()}
            {/await}
        {/if}
        <Toasts above="none" queue={toasts} />
    </div>
{:else if location.area === "marketing"}
    <!-- a marketing page, which has opened in the browser: nothing while the app steps back -->
{:else}
    <!-- not found -->
    <div class="outside" data-fills-window>
        <EmptyState
            preset="no-results"
            title={$_("pageNotFound")}
            body=" "
            actionLabel={$_("native.tabs.chats")}
            actionHandler={() => navigate("/chats")}
        />
    </div>
{/if}

<!-- the call, over every tab and screen, for the shell's lifetime: a route that leaves the tabs
     (a marketing page opening in the browser) mustn't end it (N14) -->
<CallHost
    {overlays}
    barShown={location.area === "tabs" && barShown}
    {offlineStrip}
    {updateRowHeight}
/>

<!-- the apps' updates that need the user (an update required, a newer build), signed in or out (#11198) -->
<AppUpdateSheet {overlays} versionState={bundleUpdate.noticeState} />

<NativeAlert
    open={restricted}
    title={$_("appStore.notAvailableTitle")}
    message={$_("appStore.notAvailableOnWeb")}
    cancelLabel={$_("close")}
    onClose={closeRestricted} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .shell,
    .outside {
        position: fixed;
        inset: 0;
        overflow: hidden;
        background: var(--surface-0);
        color: var(--ink);
        font-family: var(--font-sans);
    }

    .outside {
        display: grid;
        place-items: center;
    }

    .load-failed {
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    // the whole window: the tabs' roots over the tab bar, the pushed screens over everything
    .stage {
        position: absolute;
        inset: 0;
        overflow: hidden;
    }

    // Offline, the strip (the library's OfflineStrip) takes the top of the window, under the status
    // bar, and the screens keep clear of it as they do of the status bar: everything in the stage
    // that minds --safe-top (the headers) moves down by the strip's height, the root's
    // --offline-strip (0 while online; the strip makes it a length, which moves). The shell's own
    // --safe-top is read into --status-bar-top first, as a property can't refer to itself. What's
    // outside the stage and minds the top adds --offline-strip itself (the call's pill and ring,
    // CallHost)
    .shell {
        --status-bar-top: var(--safe-top);
    }

    .stage {
        --safe-top: calc(var(--status-bar-top) + var(--offline-strip, 0px));
    }

    .offline-strip {
        position: absolute;
        inset: var(--safe-top) 0 auto;
        // over every screen, pushed ones too
        z-index: 3;
    }

    // The screen under the top one moves 28% of the way out to the start side as a screen is
    // pushed over it, and back as that one goes, with it (motion.ts: --underneath-ms, on
    // --ease-out as the top one's); a tab's root and its bar as one. Not at all with reduced motion
    .root,
    .bar,
    .pushed {
        transition: transform var(--underneath-ms) var(--ease-out);

        @include reduced-motion {
            transition: none;
        }
    }

    // a sheet left open on a tab's root stays under what's pushed over it, with reduced motion too
    .root.covered {
        isolation: isolate;
    }

    .root.covered,
    .bar.covered,
    .pushed.below {
        transform: translateX(-28%);

        :global([dir="rtl"]) & {
            transform: translateX(28%);
        }

        @include reduced-motion {
            transform: none;
        }
    }

    // under a pushed screen, which covers it (and is inert meanwhile)
    .bar {
        position: absolute;
        inset: auto 0 0;
        z-index: 1;
        // Hidden by a tab's root (the Chats tab's search: user's request, 2026-11-20), it slides
        // down off the window's bottom and back, with the search's field lifting and settling
        // (motion.ts: TAB_BAR_HIDE_MS on --ease-out). `translate`, so it doesn't share
        // `transform`'s timing (the push's). TODO(design): the plan (native 01, 03) doesn't
        // say the bar goes in search, nor how
        transition:
            transform var(--underneath-ms) var(--ease-out),
            translate var(--tab-bar-hide-ms) var(--ease-out);

        &.hidden {
            translate: 0 100%;
        }

        @include reduced-motion {
            transition: none;
        }
    }

    // a tab's root, over the tab bar. Sideways drags are ours (the swipe between tabs), up-and-down
    // ones the content's scroll. A scroller starts again from its own touch-action, so each one up
    // and down in a tab's root sets pan-y too. Without it the browser takes a sideways drag there
    // at its touch slop (8px in Android's Chrome), before AXIS_LOCK has told which way it goes, and
    // cancels the pointer. They add pinch-zoom, so that pan-y takes no zoom from a browser that had
    // it there: Chrome didn't, as this pan-y already rules it out; Safari probably does
    .root {
        position: absolute;
        inset: 0 0 var(--tab-bar-h);
        overflow: hidden;
        touch-action: pan-y;

        // the tab bar hidden, or on its way back up over it: the whole window. What keeps its
        // place over the bar meanwhile (the Chats FAB) adds --tab-bar-room, so it moves only
        // when the root does
        &.full {
            bottom: 0;
            --tab-bar-room: var(--tab-bar-h);
        }
    }

    // the tabs' roots, one over the other: the one showing, and while a swipe drags, its neighbour
    .pane {
        position: absolute;
        inset: 0;
        overflow: hidden;
        visibility: hidden;
        background: var(--surface-0);

        &.current,
        &.neighbour {
            visibility: visible;
        }
    }

    .pushed {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: flex;
        flex-direction: column;
        background: var(--surface-0);
        box-shadow: var(--shadow-push);

        // one pushed over it, moved out under it
        &.below {
            box-shadow: none;
        }
    }
</style>
