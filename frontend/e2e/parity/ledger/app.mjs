// The app itself (gap triage of 2026-12-21): what the old trees do that belongs to no one screen.
// The checks as the app starts (changed terms, a new version, a suspension), the client's app
// events, updates over the air in the apps, browser push and the service worker, the browser tab,
// the crash screen and failure toasts, what's shared into the installed web app, partner embeds,
// the website's own pages, and the seasonal and developer extras. A phone's browser gets the
// website's pages from the desktop tree (utils/layout.ts selectLayout), so a gap on one of them
// is the same gap on a phone. Legacy refs are under frontend/app/src.

// the apps always mount src/native (utils/layout.ts selectLayout: the desktop tree needs
// !nativeApp), so what only the apps do never reaches src/web
const APPS = {
    difference: "the apps never mount the desktop tree (utils/layout.ts selectLayout)",
    decided: "#10366 (N3): the Tauri apps always get the native tree",
};

export const rows = [
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.

    // ── as the app starts ──
    {
        id: "app-terms-changed",
        capability:
            "A signed-in user on older terms must accept the new ones to go on, with the terms and the privacy policy a click away",
        legacy: [
            "components/home/Home.svelte:914",
            "components/TermsUpdatedModal.svelte:48",
            "components_mobile/home/Home.svelte:528",
            "components_mobile/TermsUpdatedModal.svelte:47",
        ],
        desktop: "someone on older terms accepts the new ones to go on, and is asked once",
        mobile: "someone on older terms accepts the new ones to go on, and is asked once",
    },
    {
        id: "app-new-version",
        capability:
            "A browser tab left open across a website release is told, counts down and reloads, with Update now; never during a call",
        legacy: [
            "logic/version/newVersionNotice.svelte.ts:111",
            "components/UpgradeBanner.svelte:7",
            "components/App.svelte:323",
            "components_mobile/App.svelte:246",
        ],
        desktop: { covered: "app/src/logic/version/newVersionNotice.svelte.spec.ts" },
        mobile: { covered: "app/src/logic/version/newVersionNotice.svelte.spec.ts" },
    },
    {
        id: "app-suspended-at-start",
        capability: "A suspended user is shown the suspension notice as the app opens",
        legacy: ["components/home/Home.svelte:282", "components_mobile/home/Home.svelte:181"],
        desktop: {
            difference: "the notice opens from the disabled message box",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the notice opens from the message box, not as the app starts",
            decided: "Julian 2026-12-22",
        },
    },

    // ── the client's app events ──
    {
        id: "app-suspension-changed",
        capability:
            "When your own suspension changes the app starts again, so everything loads under the new state",
        legacy: [
            "logic/appEvents/appEvents.ts:78",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop:
            "someone a moderator suspends can't send, is told why, and can ask for a human review",
        mobile: "the app starts again when its user is suspended while it's open",
    },
    {
        id: "app-removed-from-chat",
        capability: "Removed from the chat you have open, you're taken out of it",
        legacy: [
            "logic/appEvents/appEvents.ts:67",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop: "someone removed from the group they have open is taken out of it",
        mobile: "someone removed from the group they have open is taken out of it",
    },
    {
        id: "app-autojoin",
        capability: "A link with ?autojoin starts the join once the chat's preview has loaded",
        legacy: [
            "logic/appEvents/appEvents.ts:85",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop: "a link with ?autojoin joins the group it opens",
        mobile: {
            difference: "the link opens the chat, and the user presses Join",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-send-failed",
        capability: "A poll that fails to send says so, rather than vanishing",
        legacy: [
            "logic/appEvents/appEvents.ts:88",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop: "a poll that can't be sent says so",
        mobile: "a poll that can't be sent says so",
    },
    {
        id: "app-swap-offer-failed",
        capability: "A swap offer that fails to send says so, rather than vanishing",
        legacy: [
            "logic/appEvents/appEvents.ts:88",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop: { untested: "built: the builder says why, logic/builders/swap.ts" },
        mobile: { untested: "built: the builder says why, logic/builders/swap.ts" },
    },
    {
        id: "app-swap-offer-failed",
        capability: "A swap offer that fails to send says so, rather than vanishing",
        legacy: [
            "logic/appEvents/appEvents.ts:88",
            "components/home/Home.svelte:221",
            "components_mobile/home/Home.svelte:151",
        ],
        desktop: "a swap offer that fails to send says so, and sending again doesn't pay twice",
        mobile: "a swap offer that fails to send says so, and sending again doesn't pay twice",
    },
    {
        id: "app-unarchive-failed",
        capability: "Told when an archived chat you write in fails to come out of the archive",
        legacy: [
            "components/home/Home.svelte:256",
            "components_mobile/home/Home.svelte:171",
            "components_mobile/home/Home.svelte:246",
        ],
        desktop: "an archived chat opened to write in that won't come out of the archive says so",
        mobile: {
            difference:
                "a chat that fails to come out of the archive as you write in it says nothing",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-mention-profile",
        capability:
            "An @mention opens that person's profile, in a message and in a group's description",
        legacy: [
            "components/home/Home.svelte:279",
            "components_mobile/home/Home.svelte:178",
            "components_mobile/home/Home.svelte:348",
        ],
        desktop: "a mention in a message or a group's description opens that person's profile",
        mobile: {
            difference: "an @mention opens a profile in a conversation only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-mention-profile-pinned",
        capability: "An @mention opens that person's profile in a pinned message's text",
        legacy: [
            "components/home/Home.svelte:279",
            "components_mobile/home/Home.svelte:178",
            "components_mobile/home/Home.svelte:348",
        ],
        desktop: {
            difference:
                "links in the pinned list are off, as they were in the old list: Go to message takes you to the message, where they work",
            decided: "Julian 2026-12-18 (#11187)",
        },
        mobile: {
            difference: "an @mention opens a profile in a conversation only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-mention-profile-rules",
        capability: "An @mention written into a group's rules opens that person's profile",
        legacy: [
            "components/home/Home.svelte:279",
            "components_mobile/home/Home.svelte:178",
            "components_mobile/home/Home.svelte:348",
        ],
        desktop: { untested: "built: web/features/group/ManageSettings.svelte (formatted)" },
        mobile: {
            difference: "an @mention opens a profile in a conversation only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        // the old modal stack is in the browser's history, so back always acts on what shows
        id: "app-outside-navigation-sheet",
        capability:
            "Arriving from outside (a notification tap, a deep link, an answered ring) leaves no sheet behind to take Android's next back",
        legacy: ["components_mobile/home/SlidingModals.svelte:232"],
        desktop: APPS,
        mobile: { covered: "app/src/native/shell/overlays.svelte.spec.ts" },
    },

    // ── updates in the apps ── (a store build's own notice is store-update, store.mjs)
    {
        id: "app-ota-download",
        capability:
            "In the apps a new website release downloads with its progress shown, then offers Reload",
        legacy: [
            "components_mobile/NativeUpgradeBanner.svelte:79",
            "components_mobile/onboard/OnboardModal.svelte:107",
            "utils/version.svelte.ts:65",
        ],
        desktop: APPS,
        mobile: { covered: "app/src/logic/appUpdate/bundleUpdate.svelte.spec.ts" },
    },
    {
        id: "app-ota-incompatible",
        capability:
            "An app that can't run the new release (a major bump) is stopped by an update required sheet that leads to the store",
        legacy: ["components_mobile/NativeUpgradeBanner.svelte:32", "utils/version.svelte.ts:30"],
        desktop: APPS,
        mobile: { covered: "app/src/native/shell/appUpdate.adapter.spec.ts" },
    },
    {
        id: "app-ota-failed",
        capability:
            "A download that fails is tried again, the app carrying on with the bundle it has",
        legacy: ["utils/version.svelte.ts:85"],
        desktop: APPS,
        mobile: { covered: "app/src/utils/version.svelte.spec.ts" },
    },
    {
        id: "app-shell-update",
        capability: "The app says when a newer app is published, only when its native side changed",
        legacy: [
            "components_mobile/NativeUpgradeBanner.svelte:58",
            "logic/appUpdate/updateNotices.svelte.ts:72",
            "utils/shellUpdate.ts:1",
        ],
        desktop: APPS,
        mobile: { covered: "app/src/utils/shellUpdate.spec.ts" },
    },
    {
        id: "app-shell-update-dismissed",
        capability: "The notice of a newer app can be dismissed, and stays away until the next one",
        legacy: [
            "components_mobile/NativeUpgradeBanner.svelte:58",
            "logic/appUpdate/updateNotices.svelte.ts:72",
            "utils/shellUpdate.ts:1",
        ],
        desktop: APPS,
        mobile: { covered: "app/src/logic/appUpdate/updateNotices.svelte.spec.ts" },
    },
    {
        id: "app-legacy-install",
        capability:
            "An Android install from before the package rename is told to reinstall from the new package",
        legacy: [
            "components_mobile/LegacyInstallBanner.svelte:17",
            "logic/appUpdate/updateNotices.svelte.ts:146",
            "components_mobile/home/Home.svelte:471",
        ],
        desktop: APPS,
        mobile: { covered: "app/src/logic/appUpdate/updateNotices.svelte.spec.ts" },
    },
    {
        // the old tree's back is the browser's history; it asks the shell for no listener
        id: "app-ios-back-listener",
        capability:
            "The iOS app starts without asking the shell for Android's system back, and without the error that brings",
        legacy: ["components_mobile/home/SlidingModals.svelte:232"],
        desktop: APPS,
        mobile: { covered: "app/src/native/shell/systemBack.spec.ts" },
    },

    // ── browser push and the service worker ── (the profile's switch is profile-notifications)
    {
        id: "app-push-subscribe",
        capability:
            "A signed-in browser that allows notifications is subscribed to push once the chats are in",
        legacy: ["components/home/Home.svelte:278", "components_mobile/home/Home.svelte:177"],
        desktop:
            "a browser that allows notifications is subscribed to push, and a notification clicked opens its chat",
        mobile: "a browser that allows notifications is subscribed to push, and a notification clicked opens its chat",
    },
    {
        id: "app-push-prompt",
        capability:
            "A browser that hasn't been asked is offered notifications by a bar across the top",
        legacy: [
            "components/App.svelte:306",
            "components/home/NotificationsBar.svelte:29",
            "components_mobile/App.svelte:231",
            "components_mobile/home/NotificationsBar.svelte:16",
        ],
        desktop:
            "a browser that hasn't been asked is offered notifications, and a no is remembered",
        mobile: "a browser that hasn't been asked is offered notifications, and a no is remembered",
    },
    {
        id: "app-push-click",
        capability: "Clicking a notification while a tab is open takes that tab to the chat",
        legacy: ["components/home/Home.svelte:278", "components_mobile/home/Home.svelte:177"],
        desktop:
            "a browser that allows notifications is subscribed to push, and a notification clicked opens its chat",
        mobile: "a browser that allows notifications is subscribed to push, and a notification clicked opens its chat",
    },
    {
        id: "app-push-refresh",
        capability: "A push that arrives brings the chats up to date at once",
        legacy: [
            "logic/appEvents/appEvents.ts:91",
            "components/home/Home.svelte:278",
            "components_mobile/home/Home.svelte:177",
        ],
        desktop: { untested: "built: OpenChat.notificationReceived refreshes the chat" },
        mobile: { untested: "built: OpenChat.notificationReceived refreshes the chat" },
    },
    {
        id: "app-service-worker-cache",
        capability:
            "A browser new to OpenChat gets the service worker, which caches the app's assets and its page",
        legacy: ["components/home/Home.svelte:278", "components_mobile/home/Home.svelte:177"],
        desktop: "a signed-in browser registers the service worker",
        mobile: "a signed-in browser registers the service worker",
    },
    {
        id: "app-push-clear-on-focus",
        capability: "Coming back to the window clears the open chat's notifications",
        legacy: [
            "components/home/CurrentChat.svelte:181",
            "components_mobile/home/CurrentChat.svelte:113",
        ],
        desktop: { covered: "app/src/logic/notifications/webPush.spec.ts" },
        mobile: { covered: "app/src/logic/notifications/webPush.spec.ts" },
    },

    // ── the browser tab ──
    {
        id: "app-tab-title",
        capability:
            "The browser tab names the open chat or community, with the unmuted unread count in front and an unread icon",
        legacy: ["components/Head.svelte:29", "components_mobile/Head.svelte:34"],
        desktop:
            "the browser tab counts an unread message with the unread icon, and names the chat once it is read",
        mobile: {
            difference: "the tab always reads OpenChat, with the plain icon",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-page-meta",
        capability:
            "A public chat or community's page has its own canonical link, description and share-preview tags",
        legacy: [
            "components/Head.svelte:37",
            "components/Head.svelte:84",
            "components_mobile/Head.svelte:83",
        ],
        desktop: { difference: "every page has the site's own tags", decided: "Julian 2026-12-22" },
        mobile: { difference: "every page has the site's own tags", decided: "Julian 2026-12-22" },
    },
    {
        id: "app-input-zoom",
        capability: "On iOS, giving a field the focus doesn't zoom the page",
        legacy: ["components/Head.svelte:62", "components_mobile/Head.svelte:63"],
        desktop: {
            difference: "v3 desktop sets nothing against the zoom",
            decided: "Julian 2026-12-22",
        },
        mobile: { covered: "app/src/native/viewport.spec.ts" },
    },
    {
        id: "app-install-prompt",
        capability: "A browser is offered Add to home screen, on by default on iOS",
        legacy: ["components/home/InstallPrompt.svelte:11", "components/App.svelte:302"],
        desktop: { difference: "the site makes no offer", decided: "Julian 2026-12-22" },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "app-right-panel-resize",
        capability:
            "Drag the right panel between 400 and 900px wide, the width kept and reset by a double click",
        legacy: ["components/Resizable.svelte:39", "components/home/RightPanel.svelte:324"],
        desktop: {
            difference: "the right panel's width depends on the window",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },

    // ── when something goes wrong ──
    {
        id: "app-crash-screen",
        capability: "After a crash the screen shows the error's text and a Reload",
        legacy: ["components/App.svelte:335", "components_mobile/App.svelte:259"],
        desktop: {
            difference: "the crash screen has Try again only",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the crash screen shows a fixed message, not the error's text",
            decided: "Julian 2026-12-28",
        },
    },
    {
        id: "app-toast-bug-button",
        capability:
            "A failed action's toast has a bug button, which opens the bug report channel with the message and error in the draft",
        legacy: ["components/Toast.svelte:21", "components_mobile/Toast.svelte:21"],
        desktop: {
            difference: "a failure toast has no button, and Report issue is in the profile",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a failure toast has no button, and Report an issue is in Account settings",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-not-found",
        capability: "An unknown URL says Page not found, with a way back to the chats",
        legacy: ["components_mobile/Router.svelte:232", "components_mobile/NotFound.svelte:15"],
        desktop: "an unknown URL says Page not found, with a way back to the chats",
        mobile: "an unknown URL says Page not found, with a way back to the chats",
    },

    // ── shared into the installed web app ──
    {
        id: "app-share-target",
        capability:
            "Text or a link shared to the installed web app opens a chat picker, and lands in the chosen chat's draft",
        legacy: [
            "components/home/Home.svelte:366",
            "components_mobile/Router.svelte:207",
            "components_mobile/home/Home.svelte:224",
            "components_mobile/ShareMessageModal.svelte:28",
        ],
        desktop: "text shared to the installed web app goes to the chat picked",
        mobile: "text shared to the installed web app goes to the chat picked",
    },

    // ── embedded in a partner's site ──
    {
        id: "app-embed-overrides",
        capability:
            "A site that embeds OpenChat can ask for one chat with no navigation, and give its own theme",
        legacy: [
            "stores/xframe.ts:138",
            "components/home/nav/LeftNav.svelte:138",
            "components/home/LeftPanel.svelte:10",
            "components/home/MiddlePanel.svelte:108",
            "components/home/CurrentChatHeader.svelte:156",
            "components_mobile/home/CurrentChatHeader.svelte:163",
        ],
        desktop: { missing: "#11241" },
        mobile: {
            difference: "v3 mobile ignores a host site's layout and theme requests",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-embed-landing",
        capability:
            "Embedded in another site, a landing route shows a small powered by OpenChat page whose Launch chat starts the sign-in",
        legacy: [
            "components/landingpages/LandingPage.svelte:34",
            "components/landingpages/HostedLandingPage.svelte:7",
            "components/landingpages/Launch.svelte:25",
        ],
        desktop: {
            difference: "a landing route shows the full marketing page",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },

    // ── the website's own pages ──
    {
        id: "app-landing-signed-out-phone",
        capability:
            "A signed-out phone's browser at / gets the home page, with the app download links and the way to the other pages",
        legacy: [
            "components/App.svelte:81",
            "components/landingpages/HomePage.svelte:22",
            "components/landingpages/Intro.svelte:9",
        ],
        desktop: {
            difference: "a phone never gets the desktop tree at / (utils/layout.ts selectLayout)",
            decided: "#10366 (N3): phones get the native tree",
        },
        mobile: { missing: "#11247" },
    },
    {
        id: "app-landing-section-links",
        capability: "An old landing link with a #section opens at that section",
        legacy: ["components/App.svelte:125", "utils/urls.ts:124"],
        desktop: "an old whitepaper link with a #section opens at that section",
        mobile: "an old whitepaper link with a #section opens at that section",
    },
    {
        id: "app-landing-faq-link",
        capability: "Copy a link to one question of the FAQ",
        legacy: ["components/landingpages/FAQPage.svelte:29"],
        desktop: {
            difference: "the FAQ has no copy button, and a link to a question still opens it",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the FAQ has no copy button, and a link to a question still opens it",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-landing-blog-link",
        capability: "Copy a link to a blog post from the list of posts",
        legacy: ["components/landingpages/blog/BlogSummary.svelte:18"],
        desktop: {
            difference: "the list has no copy button, and the open post's address can be copied",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the list has no copy button, and the open post's address can be copied",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-landing-roadmap-future",
        capability: "Read what each of the roadmap's Future items is, not only its title",
        legacy: ["components/landingpages/RoadmapPage.svelte:693"],
        desktop: {
            difference: "the Future items are titles only",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference: "the Future items are titles only",
            decided: "Julian 2026-12-23",
        },
    },
    {
        id: "app-landing-logout",
        capability: "Log out from the website's pages when signed in",
        legacy: [
            "components/landingpages/MenuItems.svelte:58",
            "components/landingpages/MobileMenuItems.svelte:118",
        ],
        desktop: {
            difference: "the website's pages show Open app, and the app has Log out",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the website's pages show Open app, and the app has Log out",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-landing-android-builds",
        capability:
            "The Android download section says how to move between the Play build and the APK build",
        legacy: ["components/landingpages/MobileBeta.svelte:53"],
        desktop: {
            difference: "the section says to pick one build, with no advice on switching",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the section says to pick one build, with no advice on switching",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-landing-blog-screenshots",
        capability: "A blog post's screenshots switch between desktop and mobile",
        legacy: ["components/landingpages/blog/BlogScreenshot.svelte:14"],
        desktop: {
            difference: "the blog shows desktop screenshots only",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the blog shows desktop screenshots only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "app-landing-old-copy",
        capability:
            "The home and features pages' own copy: the feature tour, the selling points, users' testimonials, the roadmap summary",
        legacy: [
            "components/landingpages/FeaturesPage.svelte:86",
            "components/landingpages/SellingPoints.svelte:11",
            "components/landingpages/BragBox.svelte:13",
            "components/landingpages/RoadmapOverview.svelte:8",
        ],
        desktop: {
            difference: "one new home page with its own copy replaces both",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "one new home page with its own copy replaces both",
            decided: "Julian 2026-12-22",
        },
    },

    // ── extras ──
    {
        id: "app-achievement-popup",
        capability:
            "Achievements just earned show as one popup with the CHIT total and confetti, the screen shaking for a 365 day streak",
        legacy: [
            "components/home/ChitEarned.svelte:42",
            "components_mobile/home/ChitEarned.svelte:42",
        ],
        desktop: {
            difference: "each achievement has its own toast, with its CHIT and confetti",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "each achievement has its own toast, with its CHIT and confetti",
            decided: "Julian 2026-12-22",
        },
    },
    {
        // the snow of the same checklist line is msg-snow (messaging.mjs)
        id: "app-halloween",
        capability: "The /witch command summons a witch, and Halloween hangs a cobweb",
        legacy: [
            "components/App.svelte:300",
            "components/home/Home.svelte:325",
            "components/home/LeftPanel.svelte:62",
            "components_mobile/home/CurrentChatMessages.svelte:289",
            "components_mobile/home/MiddlePanel.svelte:109",
        ],
        desktop: { difference: "v3 has neither", decided: "Julian 2026-12-22" },
        mobile: { difference: "v3 has neither", decided: "Julian 2026-12-22" },
    },
    {
        id: "app-developer-tools",
        capability:
            "Developers' tools: /test-msg fills a chat with test messages, and the profiler overlay",
        legacy: [
            "components/home/CurrentChat.svelte:243",
            "components/Profiler.svelte:55",
            "components/App.svelte:317",
        ],
        desktop: { difference: "v3 has neither", decided: "Julian 2026-12-22" },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
];
