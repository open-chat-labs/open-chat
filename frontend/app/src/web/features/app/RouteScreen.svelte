<!-- What the current route renders (router/regions.ts): a marketing page, not found, or the app,
     which waits for the user's chats as the existing trees do. -->
<script lang="ts">
    import {
        anonUserStore,
        chatsInitialisedStore,
        identityStateStore,
        querystringStore,
        routeStore,
        signedInHere,
        identityLoadFailedStore,
        storageUnavailableStore,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { navigate } from "@src/utils/navigation";
    import {
        loadsAnotherTree,
        STARTUP_LAYOUT_CONTEXT,
        type StartupLayout,
    } from "@src/utils/layout";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { LazyModule } from "../../lazyModule.svelte";
    import { regionsFor } from "../../router/regions";
    import { showsSignedOut } from "@src/logic/auth/authFlow";
    import AuthScreen from "../auth/AuthScreen.svelte";
    import { pageSignIns } from "@src/logic/auth/authDialog.svelte";
    import AppScreen from "./AppScreen.svelte";
    import { appGate } from "./appGate";

    const client = getContext<OpenChat>("client");

    const signedOut = $derived(
        showsSignedOut(
            $identityStateStore,
            $anonUserStore,
            pageSignIns.signingIn,
            pageSignIns.signupFailed,
        ),
    );
    // a guest on a page that needs an account sees Explore while they're asked to sign in
    const regions = $derived(
        regionsFor($routeStore, signedOut, $querystringStore, $anonUserStore),
    );

    // Someone who signs in on the home page at "/" in a phone's browser goes on in the native tree,
    // whose "/" it is now (#11247): the page loads again rather than show the app here
    const startup = getContext<StartupLayout | undefined>(STARTUP_LAYOUT_CONTEXT);
    const leaving = $derived.by(() => {
        // the record is made as the identity changes
        void $identityStateStore;
        return (
            regions.area === "app" &&
            $routeStore.kind === "home_route" &&
            startup !== undefined &&
            loadsAnotherTree(startup, window.location.pathname, signedInHere())
        );
    });
    $effect(() => {
        if (leaving) window.location.reload();
    });

    const gate = $derived(
        appGate(
            $identityStateStore,
            $chatsInitialisedStore,
            $identityLoadFailedStore,
            $storageUnavailableStore,
        ),
    );

    // the website's pages, loaded when one first shows: someone signed in rarely sees them. A start
    // that shows one preloads their code (generateStartupScript)
    const marketing = new LazyModule(() => import("../marketing/MarketingScreen.svelte"));
    $effect(() => {
        if (regions.area === "marketing") untrack(() => marketing.want());
    });
</script>

{#if regions.area === "marketing"}
    {#if marketing.module}
        <marketing.module.default route={regions.route} />
    {:else}
        <div class="page">
            {#if marketing.failed}
                <!-- as RegionScreen's: the browser keeps a failed import failed, so reload -->
                <EmptyState
                    preset="error"
                    title={$_("unexpectedError")}
                    body={$_("regionLoadFailed")}
                    actionLabel="ui.common.retry"
                    actionHandler={() => location.reload()} />
            {:else}
                <Spinner delay={1000} />
            {/if}
        </div>
    {/if}
{:else if regions.area === "not_found"}
    <div class="page">
        <!-- TODO(design): no not-found page in the design; this is the existing page's copy -->
        <EmptyState
            preset="no-results"
            title={$_("pageNotFound")}
            body=" "
            actionLabel="ui.navRail.home"
            actionHandler={() => navigate("/")} />
    </div>
{:else if leaving}
    <div class="page"></div>
{:else if gate === "loading"}
    <div class="page">
        <!-- a normal start is over within a second: until then only the background shows -->
        <Spinner delay={1000} />
    </div>
{:else if gate === "unsupported"}
    <!-- no IndexedDB, so no sign-in can be kept: nothing to retry (#11148) -->
    <div class="page">
        <EmptyState
            preset="error"
            title={$_("storageUnavailable.title")}
            body={$_("storageUnavailable.body")}
            actionLabel="" />
    </div>
{:else if gate === "failed"}
    <!-- the identity couldn't be loaded: Retry loads the stored one again, and someone signed in
         can sign out if it never loads (#10562) -->
    <div class="page">
        <div class="load-failed">
            <EmptyState
                preset="error"
                title={$_("identityLoadFailed.title")}
                body={$_("identityLoadFailed.body")}
                actionLabel="ui.common.retry"
                actionHandler={() => client.retryIdentityLoad()} />
            {#if $identityStateStore.kind !== "anon"}
                <Button label={$_("logout")} variant="ghost" onClick={() => client.logout()} />
            {/if}
        </div>
    </div>
{:else}
    <AppScreen {regions} />
{/if}

{#if regions.area !== "marketing"}
    <!-- outside the branches above, so a sign-in survives the spinner while the user loads -->
    <AuthScreen />
{/if}

<style lang="scss">
    .page {
        display: grid;
        place-items: center;
        height: 100vh;
        height: 100dvh;
        background: var(--surface-0);
        color: var(--ink);
    }

    .load-failed {
        display: flex;
        flex-direction: column;
        align-items: center;
    }
</style>
