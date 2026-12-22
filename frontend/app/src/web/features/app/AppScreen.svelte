<!-- The signed-in (and guest) app: the shell with the regions the route asks for (router/regions.ts),
     each showing its screen (screens.ts), and the rail wired to the routes. -->
<script lang="ts">
    import {
        allChatsStore,
        allUsersStore,
        anonUserStore,
        currentUserChatsLoadedStore,
        chitStateStore,
        currentUserStore,
        dailyPuzzleStore,
        favouritesStore,
        identityStateStore,
        lastRightPanelState,
        latestSuccessfulUpdatesLoop,
        messageActivitySummaryStore,
        platformModeratorStore,
        platformOperatorStore,
        OpenChat,
        ownUserAvatarUrl,
        postLoginCreateCommunity,
        postLoginPath,
        publish,
        routeStore,
        selectedCommunitySummaryStore,
        sortedCommunitiesStore,
        subscribe,
        suspendedUserStore,
        unreadCommunityChannelCountsStore,
        unreadDirectAndGroupCountsStore,
        unreadFavouriteCountsStore,
        withEqCheck,
        type CommunitySummary,
    } from "@client";
    import NavRail from "@openchat/ui/src/features/components/NavRail.svelte";
    import { sameFields } from "@openchat/ui/src/lib/keepSame";
    import { getPendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
    import { i18nKey } from "@i18n/i18n";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { addQueryStringParam, withQueryStringFlag } from "@src/utils/urls";
    import { getContext, tick, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import {
        activityOverPage,
        narrowBack,
        railItems,
        railSelectionFor,
        type RailSelection,
        type Regions,
    } from "../../router/regions";
    import { DialogStack } from "../../shell/dialogStack.svelte";
    import { openCommunityCreation } from "./createCommunity";
    import { RailState } from "../../shell/railState.svelte";
    import { RightColumnState } from "../../shell/rightColumn.svelte";
    import OfflineBanner from "../../shell/OfflineBanner.svelte";
    import Shell from "../../shell/Shell.svelte";
    import { currentShellLayout } from "../../shell/viewport.svelte";
    import DialogHost from "./DialogHost.svelte";
    import TermsDialog from "../terms/TermsDialog.svelte";
    import type { LocalDialog } from "./dialogs";
    import {
        dismissedRoute,
        subscribeAppEvents,
        type AppEventDialog,
    } from "@src/logic/appEvents/appEvents";
    import { postLoginTarget, type JoinTarget } from "@src/logic/join/joinFlow.svelte";
    import { termsToAccept } from "@src/logic/terms/termsPrompt.svelte";
    import { askToSignIn } from "@src/logic/auth/guestPass";
    import { mutesByCommunity, NOT_MUTED, sameMutes } from "@src/logic/communities/muteAll";
    import { join } from "../join/join";
    import {
        communitiesInOrder,
        pinsFor,
        railFootItems,
        railItemUnread,
    } from "../rail/rail.adapter";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import {
        communityMenuItems,
        communityOpened,
        opensOverCommunity,
        pickCommunityMenuItem,
    } from "../chats/communityMenu";
    import { chitRailProps } from "../chit/chit.adapter";
    import AchievementToastHost from "../chit/AchievementToastHost.svelte";
    import YearCelebrationHost from "../chit/YearCelebrationHost.svelte";
    import { provideYearCelebration } from "../chit/yearCelebrationContext";
    import { openLinked } from "./linkedDialogs.svelte";
    import { disableChit, hideChitIcon } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import { playableDailyPuzzleRows } from "@src/core/dailyPuzzle/playable";
    import DetailsColumn from "./DetailsColumn.svelte";
    import RegionScreen from "./RegionScreen.svelte";
    import {
        closeRightColumn,
        closeThread,
        openOnNewPanel,
        rightColumnShown,
    } from "./rightPanel";
    import { MessageJumps } from "./messageJumps.svelte";
    import MiddleToolbar from "./MiddleToolbar.svelte";
    import { leftScreens, middleScreens, type ScreenContext } from "./screens";
    import type { CallSession } from "@src/logic/video/callSession.svelte";

    let { regions }: { regions: Extract<Regions, { area: "app" }> } = $props();

    const client = getContext<OpenChat>("client");
    // a streak year's celebration: asked for by Streak years, played over the app (the host below)
    const celebration = provideYearCelebration();
    const pendingToasts = getPendingToastHost();

    const rightMode = $derived(currentShellLayout().right);
    const narrow = $derived(currentShellLayout().narrow);
    const rightColumn = new RightColumnState(() => rightMode);
    $effect(() => openOnNewPanel(rightColumn));
    // the rail's expanded state, remembered where it pushes the layout
    const railMode = $derived(currentShellLayout().rail);
    const railState = new RailState(() => railMode);
    // the dialogs the app opens itself, shown by DialogHost with the ones the URL opens
    const dialogStack = new DialogStack<LocalDialog>();
    // the app's one call (the web App's), which outlives every screen and route (web 7b)
    const call = getContext<CallSession>("callSession");

    // only Diamond members can create one; a guest is sent to sign in (from the rail or Explore)
    function createCommunity() {
        openCommunityCreation(client, dialogStack);
    }

    // the communities reordered on the rail: the client keeps each one's index (shown at once, through
    // localUpdates, and saved for the user's other devices), as the old left nav's drag and the native
    // switcher do
    function reorderCommunities(ids: string[]) {
        client.updateCommunityIndexes(communitiesInOrder(ids, $sortedCommunitiesStore));
    }

    // a guest who chose to create a community carries on once signed in, wherever they are; the
    // post-login state is cleared first, so it runs once
    $effect(() => {
        if (postLoginCreateCommunity($identityStateStore)) {
            void resumeCreatingCommunity();
        }
    });

    async function resumeCreatingCommunity() {
        client.clearPostLoginState();
        await tick();
        createCommunity();
    }

    // a guest sent to sign in on their way to a page that needs an account (the router's
    // onGuestSignIn, a linked dialog: logic/auth/guestPass) goes on to it once signed in, in Explore's
    // place in history; the post-login state is cleared first, so it's gone to once
    $effect(() => {
        const path = postLoginPath($identityStateStore);
        if (path !== undefined) {
            untrack(() => {
                client.clearPostLoginState();
                navigate(path, "auto");
            });
        }
    });

    // a guest who chose to join a group, channel or community joins it once signed in and their
    // own chats have loaded (not the anonymous session's, after a sign-up); the client hands the
    // join out once (8b)
    $effect(() => {
        void $identityStateStore;
        void $currentUserChatsLoadedStore;
        const postLogin = client.takePostLoginJoin();
        if (postLogin !== undefined) void resumeJoining(postLoginTarget(postLogin));
    });

    async function resumeJoining(target: JoinTarget) {
        await tick();
        await join(client, target, dialogStack);
    }

    // the activity feed opened over a page is Notifications' too
    const selection = $derived<RailSelection>(
        regions.left?.kind === "activity"
            ? { item: "notifications" }
            : railSelectionFor($routeStore),
    );
    // the communities, each with its own picture (the swatch without one), its unread dot and the
    // chat list header's menu (#10801)
    // what's muted in all of each community's channels, kept while it's the same: the chats change
    // with every message
    const mutes = $derived.by(
        withEqCheck(() => mutesByCommunity($allChatsStore.values()), sameMutes),
    );
    const pins = $derived(
        pinsFor($sortedCommunitiesStore, $unreadCommunityChannelCountsStore, (community) =>
            communityMenuItems(
                client,
                community,
                $anonUserStore,
                $platformModeratorStore,
                $unreadCommunityChannelCountsStore.get(community.id),
                mutes.get(community.id.communityId) ?? NOT_MUTED,
                $_,
            ).map((item) => ({ ...item, onSelect: () => pickPinMenu(community, item.id) })),
        ),
    );

    // a pin's menu item: one whose dialog reads the open community opens the community first, then
    // the dialog over it once the community and its channel are open
    async function pickPinMenu(community: CommunitySummary, item: string) {
        let target: CommunitySummary | undefined = community;
        if (
            opensOverCommunity(item) &&
            $selectedCommunitySummaryStore?.id.communityId !== community.id.communityId
        ) {
            navigate(`/community/${community.id.communityId}`);
            target = await communityOpened(community.id);
        }
        if (target !== undefined) {
            pickCommunityMenuItem(client, target, item, dialogStack, pendingToasts, $_);
        }
    }
    const activePin = $derived.by(() => {
        const index = pins.findIndex((p) => p.id === selection.communityId);
        return index < 0 ? null : index;
    });
    const railShown = $derived(railItems($favouritesStore.size > 0, selection));
    // the labels are the app's own strings, translated here (the rail shows other text as it is)
    const railUnread = $derived({
        directAndGroup: $unreadDirectAndGroupCountsStore,
        favourite: $unreadFavouriteCountsStore,
        activity: $messageActivitySummaryStore.unreadCount,
    });
    const items = $derived(
        railShown.map((item) => ({
            icon: item.icon,
            label: $_(item.label),
            ...railItemUnread(item.id, railUnread),
        })),
    );
    // the user's own picture, else their swatch, as everywhere in the new web UI (2026-11-10)
    const me = $derived($currentUserStore.userId);
    const profileAvatarUrl = $derived(ownUserAvatarUrl($allUsersStore.get(me)));
    const activeItem = $derived(railShown.findIndex((item) => item.id === selection.item));
    // the operator console, at the rail's foot for a platform operator (the old main menu's Admin)
    const footItems = $derived(
        railFootItems(
            !$anonUserStore && $platformOperatorStore,
            $routeStore.kind === "admin_route",
            $_("adminConsole"),
        ),
    );
    // the rail's CHIT button, which opens ?chit (8d)
    // it's read on the clock, so it stays the object it was while nothing in it changes
    const chit = $derived.by(
        withEqCheck(
            () =>
                chitRailProps(
                    {
                        chit: $chitStateStore,
                        lastSync: $latestSuccessfulUpdatesLoop,
                        disabled: $disableChit,
                        now: $now500,
                    },
                    $hideChitIcon,
                ),
            sameFields,
        ),
    );

    // a message that couldn't be sent and can't be retried says so (as the old UI's Home); one that
    // can shows as failed, with Retry
    $effect(() =>
        subscribe("sendMessageFailed", (alert) => {
            if (alert) toastStore.showFailureToast(i18nKey("errorSendingMessage"));
        }),
    );

    // the client couldn't bring an archived chat with unread messages out of the archive
    $effect(() =>
        subscribe("unarchiveChatFailed", () =>
            toastStore.showFailureToast(i18nKey("unarchiveChatFailed")),
        ),
    );

    // the client's app-wide events, as every tree handles them (app/src/logic/appEvents). Their
    // dialogs stay up through a navigation (the router's own, as a linked page loads, among
    // them), as the old Home's did, until the user closes one, which leaves the page
    let appDialog = $state<AppEventDialog | undefined>();
    $effect(() =>
        subscribeAppEvents(client, (outcome) => {
            if (outcome.kind === "show") {
                appDialog = outcome.dialog;
            } else if (outcome.kind === "join") {
                // ?autojoin, once the preview has loaded
                void join(client, { kind: "group", chat: outcome.chat }, dialogStack);
            } else {
                if (outcome.closeDialogs) publish("closeModalStack");
                navigate(outcome.path);
            }
        }),
    );

    // while TermsDialog asks the user to accept the changed terms (#11196), DialogHost shows no
    // other dialog, and the right column doesn't open as a modal sheet (rightColumnShown): one
    // that opened after it would take the keyboard from it
    const termsPending = $derived(
        termsToAccept($currentUserStore, $suspendedUserStore) !== undefined,
    );

    function closeAppDialog() {
        const closing = appDialog;
        appDialog = undefined;
        // the others go away from what couldn't be shown; suspending a user stays where it was
        if (closing?.kind !== "suspending") navigate(dismissedRoute(client));
    }

    // Notifications over a chat or a wallet page opens the feed over it (decision 7), with its
    // own history entry; the other destinations are their paths
    function selectRail(i: number) {
        const item = railShown[i];
        if (item.id === "notifications" && activityOverPage(regions)) {
            if (regions.left?.kind !== "activity") {
                navigate(addQueryStringParam("panel", "activity"), "overlay");
            }
        } else {
            navigate(item.path);
        }
    }

    // the list a narrow screen goes back to from the middle
    const back = $derived(narrowBack(regions));

    // the modal right column's backdrop and Esc close it, and the thread it shows with it (4c)
    function closeRight() {
        if ($lastRightPanelState.kind === "message_thread_panel") closeThread();
        closeRightColumn(rightColumn);
    }

    // built once, each field read as it's used: a crossing of the narrow breakpoint doesn't touch a
    // screen that only reads the right column
    const context: ScreenContext = {
        dialogs: dialogStack,
        rightColumn,
        get hasRightColumn() {
            return regions.rightColumn !== false;
        },
        jumps: new MessageJumps(),
        get narrow() {
            return narrow;
        },
        get back() {
            return back;
        },
        call,
    };
</script>

<!-- a route without a left column has none (ROUTES.md, Regions), and a narrow screen shows its middle -->
{#snippet leftColumn()}
    {#if regions.left}
        <RegionScreen region={regions.left} screens={leftScreens} {context} column="left" />
    {/if}
{/snippet}

{#snippet detailsColumn()}
    <DetailsColumn {context} />
{/snippet}

<Shell
    left={regions.left ? leftColumn : undefined}
    right={regions.rightColumn === false ? undefined : detailsColumn}
    narrowView={regions.narrowView}
    rightOpen={rightColumnShown(rightColumn.open, rightMode, termsPending)}
    onCloseRight={closeRight}
    rightLabel="ui.panelCover.info">
    {#snippet rail()}
        <NavRail
            expanded={railState.expanded}
            onExpandedChange={(expanded) => (railState.expanded = expanded)}
            floating={railMode === "float"}
            {items}
            {pins}
            activeIndex={activeItem}
            {activePin}
            exploreActive={$routeStore.kind === "communities_route" ||
                $routeStore.kind === "welcome_route"}
            guest={$anonUserStore}
            homeHref="/"
            profileLabel={$currentUserStore.displayName ?? $currentUserStore.username}
            profileHandle={`@${$currentUserStore.username}`}
            {profileAvatarUrl}
            profileColor={senderColor(me)}
            onSelect={(i) => selectRail(i)}
            onSelectPin={(id) => navigate(`/community/${id}`)}
            onReorderPins={$anonUserStore ? undefined : reorderCommunities}
            {footItems}
            onSelectFoot={(id) => {
                if (id === "admin") navigate("/admin");
            }}
            onExplore={() => navigate("/communities")}
            onProfile={() => navigate(withQueryStringFlag("profile"), "overlay")}
            chitShown={!$anonUserStore && chit.chitShown}
            chitStreak={chit.chitStreak}
            chitClaimable={chit.chitClaimable}
            puzzleDue={!$disableChit &&
                (playableDailyPuzzleRows($dailyPuzzleStore) ?? []).some((r) => r.status === "play")}
            onChit={() => openLinked({ kind: "chit" })}
            onCreateCommunity={createCommunity}
            onSignIn={() => askToSignIn(client)} />
    {/snippet}
    {#snippet middle()}
        <RegionScreen
            region={regions.middle}
            screens={middleScreens}
            {context}
            column="middle"
            toolbar={middleToolbar} />
    {/snippet}
</Shell>

<!-- above the whole app, which moves down under it, while the app is offline (#10564) -->
<OfflineBanner />

<!-- over a middle placeholder, or a screen still loading or that failed to: the back and panel
     buttons its screen will have (ConversationHeader's) -->
{#snippet middleToolbar()}
    <MiddleToolbar {context} />
{/snippet}

<!-- the dialogs: those the URL opens (?profile …), those the app opened itself, and the rules -->
<DialogHost stack={dialogStack} {appDialog} onCloseAppDialog={closeAppDialog} {termsPending} />
<!-- the terms to accept again once they've changed (#11196): over the app, and not dismissible.
     DialogHost holds its dialogs back until they're accepted (termsPending) -->
<TermsDialog />
<AchievementToastHost />
<!-- a streak year's celebration, replayed from Streak years, over everything -->
<YearCelebrationHost {celebration} />
