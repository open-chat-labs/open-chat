<!-- The native tree's root (src/native): the iOS and Android apps and phones' browsers, mounted by
     main.ts behind OC_NATIVE_LAYOUT=v4. Styles, behaviours, the i18n bridge, the client, the native
     root on <html> (platform, OS, theme, text scale), haptics, and the native apps' setup; then the
     router and, once it has a route, the shell. -->
<script lang="ts">
    import "@openchat/ui/src/lib/styles/tokens.css";
    import "@openchat/ui/src/lib/styles/global.css";
    import "./browserBars.css";

    import "@i18n/i18n";
    import { localeLoadFailed, reviewingTranslations } from "@i18n/i18n";
    import { addUiMessages, uiTranslate } from "@i18n/openchatUi";
    import { installBehaviours } from "@openchat/ui/src/lib/behaviours";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { setI18n } from "@openchat/ui/src/lib/i18n";
    import { setHaptics } from "@openchat/ui/src/native/haptics";
    import { textScaleOf } from "@src/logic/profile/appearance";
    import { accentStore } from "@theme/accent";
    import { currentThemeMode } from "@theme/themes";
    import {
        boundaryErrorHandler,
        followDocumentDirection,
        initialiseAppLogger,
        sayWhenSignUpInterrupted,
        subscribeToSessionEvents,
    } from "@utils/appRoot.svelte";
    import {
        clearChatShortcutsOnLogout,
        setupNativeApp,
        startAgain,
    } from "@utils/native/nativeApp";
    import { createOpenChatClient, NEW_UI_BEHAVIOUR, videoBridgeUrl } from "@utils/openchatClient";
    import { handleUnhandledError } from "@utils/unhandledError";
    import {
        botState,
        fontScaleStore,
        identityStateStore,
        isIosTauriApp,
        OpenChat,
        routerReadyStore,
    } from "@client";
    import { onDestroy, onMount, setContext } from "svelte";
    import { _, isLoading, json, locale } from "svelte-i18n";
    import { handOverInviteReferral } from "@utils/native/inviteReferral";
    import { pushOn } from "@utils/native/push_device";
    import { hostHaptics } from "./haptics";
    import { browserBars, type ScreenBackground } from "./browserBars";
    import { nativeOs } from "./platform";
    import { nativeViewport } from "./viewport";
    import { mobileOperatingSystem } from "@src/utils/devices";
    import { followSystemInsets, tauriApp } from "./systemBars";
    import { followFontScale } from "./fontScale";
    import Router from "./router/Router.svelte";
    import NewVersionBanner from "./shell/NewVersionBanner.svelte";
    import Shell from "./shell/Shell.svelte";
    import { warmRichTextEditor } from "@src/core/richText/richTextEditorLoader";

    addUiMessages();
    installBehaviours();

    const logger = initialiseAppLogger();

    // the chat list's rows follow the user store, so the first list needn't wait for every name
    const client: OpenChat = createOpenChatClient($_, logger, NEW_UI_BEHAVIOUR);
    setContext<OpenChat>("client", client);

    setI18n({
        t: (key, params) => uiTranslate($json, key, params, $locale ?? "en"),
        get locale() {
            return $locale ?? "en";
        },
    });

    // the apps' light tap through the Tauri plugin; none on mobile web
    setHaptics(hostHaptics(client.isNativeApp()));

    const app = tauriApp();
    const os = nativeOs(app, navigator.userAgent);

    // The native root is <html>, so what's portalled to <body> (sheets, menus, the call screen) is
    // inside it too: the platform and OS (touch targets, back arrow, kebab, bar paddings), the
    // theme and accent the web uses, from the same stored settings, and in the Android app the
    // system bars (systemBars.ts). They all go when the tree does.
    const root = document.documentElement;
    root.dataset.platform = "native";
    root.dataset.os = os;
    $effect(() => {
        root.dataset.mode = $currentThemeMode;
        root.dataset.accent = $accentStore;
    });

    // In a browser, its bars take the background of the screen showing, in the theme just set
    // above (browserBars.ts). The apps' own bars are the shell's.
    let background = $state<ScreenBackground>("page");
    const bars = app === undefined ? browserBars(root) : undefined;
    $effect(() => {
        void $currentThemeMode;
        bars?.show(background);
    });
    onDestroy(() => bars?.stop());

    // The --text-* sizes follow --text-scale: the font size setting times the phone's own text size
    // (fontScale.ts; 1 in a browser). Only while the tree is mounted, so no other tree inherits it.
    let platformFontScale = $state(1);
    $effect(() => followFontScale(app !== undefined, (scale) => (platformFontScale = scale)));
    $effect(() => {
        root.style.setProperty(
            "--text-scale",
            String(textScaleOf($fontScaleStore, platformFontScale)),
        );
    });

    $effect(() => {
        botState.messageFormatter = $_;
    });

    followDocumentDirection();

    // A share from another app for no chat in particular waits for the chat picker
    // (pendingShareStore: features/share/AppShareSheet); a Direct Share to a chat goes to its draft
    function setUpNativeApp() {
        setupNativeApp(client, videoBridgeUrl, pushOn);
    }

    // the referrer of an invite link that opened the app, for Pick a username before sign-in
    if (client.isNativeApp()) {
        void handOverInviteReferral(client);
    }

    onMount(() => {
        const unsubscribe = subscribeToSessionEvents(client, {
            onLoggedIn: setUpNativeApp,
            onUserIdChanged: () => startAgain(client),
        });
        clearChatShortcutsOnLogout(client);
        const stopSayingSignUpInterrupted = sayWhenSignUpInterrupted();
        // the apps report the keyboard, and the Android app its system bars, themselves
        const stopFollowingBars = followSystemInsets(root, app);
        // iOS mustn't zoom in on a field taking the focus (viewport.ts)
        const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
        const pageViewport = viewport?.content;
        if (viewport != null && pageViewport !== undefined) {
            viewport.content = nativeViewport(
                pageViewport,
                isIosTauriApp() || mobileOperatingSystem === "iOS",
            );
        }
        window.addEventListener("unhandledrejection", unhandledError);
        return () => {
            window.removeEventListener("unhandledrejection", unhandledError);
            unsubscribe();
            stopSayingSignUpInterrupted();
            stopFollowingBars();
            delete root.dataset.platform;
            delete root.dataset.os;
            delete root.dataset.mode;
            delete root.dataset.accent;
            root.style.removeProperty("--text-scale");
            if (viewport != null && pageViewport !== undefined) viewport.content = pageViewport;
        };
    });

    // Already signed in: the native setup (listeners before svelteReady) starts now, as in
    // components_mobile; a later sign-in starts it from onLoggedIn.
    if ($identityStateStore.kind === "logged_in") {
        setUpNativeApp();
    }

    // the rich-text editor's chunk, loaded at idle once signed in, so a composer has it at once: a
    // phone raises its keyboard only for a focus inside the tap (richTextEditorLoader, #10576)
    $effect(() => {
        if ($identityStateStore.kind === "logged_in") warmRichTextEditor();
    });

    function unhandledError(ev: Event) {
        handleUnhandledError(ev, () => client.logout());
    }

    const boundaryError = boundaryErrorHandler(logger);
</script>

<svelte:window onerror={unhandledError} />

<svelte:boundary onerror={boundaryError}>
    <!-- a failed locale load clears isLoading with no locale set, and translating then throws (#9636) -->
    {#if $localeLoadFailed}
        <!-- no locale, so only literal text or the library's bundled English can be shown -->
        <EmptyState
            preset="error"
            title="Couldn't load OpenChat."
            body="Check your connection and reload the page."
            actionLabel="Reload"
            actionHandler={() => window.location.reload()} />
    {:else if ($locale && !$isLoading) || $reviewingTranslations}
        <Router>
            {#if $routerReadyStore}
                <Shell onBackground={(showing) => (background = showing)} />
            {/if}
        </Router>
        <NewVersionBanner />
    {/if}

    {#snippet failed(_error, reset)}
        <!-- anything in the app can land here, so not the preset's "Couldn't load messages". Reload
             is for a crash that Try again only runs into again (#11218) -->
        <EmptyState
            preset="error"
            title="ui.emptyState.crashTitle"
            body="ui.emptyState.crashBody"
            actionHandler={reset}
            secondaryLabel={$_("layoutSwitch.reload")}
            secondaryHandler={() => startAgain(client)} />
    {/snippet}
</svelte:boundary>
