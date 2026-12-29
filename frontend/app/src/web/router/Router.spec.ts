import {
    anonymousUser,
    chatsInitialisedStore,
    chatsLoadedForUserStore,
    currentUserStore,
    notFoundStore,
    pathContextStore,
    rightPanelHistory,
    routeStore,
    routerNavigationStore,
    type OpenChat,
    type RouteParams,
} from "@client";
import { createRawSnippet, flushSync, mount, tick, unmount } from "svelte";
import Router from "./Router.svelte";

// The client calls the router's effects make, recorded. setRouteParams does what the real one does.
function fakeClient() {
    return {
        setRouteParams: (ctx: PageJS.Context, route: RouteParams) => {
            routeStore.set(route);
            pathContextStore.set(ctx);
            routerNavigationStore.update((n) => n + 1);
            notFoundStore.set(false);
        },
        captureReferralCode: vi.fn((code?: string) => code !== undefined),
        setSelectedCommunity: vi.fn(async () => false),
        removeCommunityIfPreviewing: vi.fn(),
        openThreadFromMessageIndex: vi.fn(),
        filterRightPanelHistory: vi.fn(),
        setSelectedChat: vi.fn(),
        updateIdentityState: vi.fn(),
        isChatListRoute: (r: RouteParams) => r.kind === "chat_list_route",
        isHomeRoute: (r: RouteParams) => r.kind === "home_route",
        isShareRoute: (r: RouteParams) => r.kind === "share_route",
        setChatListScopeAndRedirect: () => false,
        getDefaultScope: () => ({ kind: "chats" }),
        isNativeApp: () => false,
        initialiseNotifications: vi.fn(async () => true),
    };
}

describe("the web UI's router", () => {
    let target: HTMLElement;
    let app: object | undefined;
    let client: ReturnType<typeof fakeClient>;

    beforeEach(() => {
        vi.stubGlobal("gtag", vi.fn());
        window.scrollTo = vi.fn();
        target = document.body.appendChild(document.createElement("div"));
        client = fakeClient();
        chatsInitialisedStore.set(true);
        // signed in: a guest is sent to sign in for some of these pages (logic/auth/guestPass)
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        // and their own chats are in
        chatsLoadedForUserStore.set("me");
    });

    afterEach(() => {
        if (app) unmount(app);
        app = undefined;
        currentUserStore.set(anonymousUser());
        chatsLoadedForUserStore.set(undefined);
        target.remove();
        vi.unstubAllGlobals();
        history.replaceState(null, "", "/");
    });

    // Opens the app on `url`, as page.js reads the location when it starts
    async function open(url: string, beforeMount = () => {}) {
        history.replaceState(null, "", url);
        beforeMount();
        app = mount(Router, {
            target,
            props: { children: createRawSnippet(() => ({ render: () => "<div></div>" })) },
            context: new Map([["client", client as unknown as OpenChat]]),
        });
        flushSync();
        await tick();
        flushSync();
    }

    test("sets the route from the URL", async () => {
        await open("/wallet/swap");
        expect(routeStore.value).toMatchObject({ kind: "wallet_route", view: "swap" });
    });

    test("selects the chat a URL names, with its message", async () => {
        await open("/chats/group/g1/4");
        expect(client.setSelectedChat).toHaveBeenCalledWith(
            { kind: "group_chat", groupId: "g1" },
            4,
            undefined,
        );
    });

    test("leaves a chat list with no chats to go to where it is", async () => {
        // which chat a list goes to is firstChatRoute's (firstChat.spec.ts)
        await open("/chats");
        expect(routeStore.value).toMatchObject({ kind: "chat_list_route" });
        expect(location.pathname).toBe("/chats");
    });

    test("keeps the thread list (?threads) open over the chat list", async () => {
        await open("/chats?threads");
        expect(routeStore.value).toMatchObject({ kind: "chat_list_route" });
        expect(location.pathname + location.search).toBe("/chats?threads");
    });

    test("loads the community whose threads are listed", async () => {
        await open("/community/c1?threads");
        expect(client.setSelectedCommunity).toHaveBeenCalledWith({
            kind: "community",
            communityId: "c1",
        });
    });

    // the wiring of logic/communities/selectRouteCommunity, which every new tree shares
    test("Invariant 2 (#11088): looks up a community that isn't there again for the account a guest makes", async () => {
        currentUserStore.set(anonymousUser());
        await open("/community/c1");
        expect(client.setSelectedCommunity).toHaveBeenCalledTimes(1);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        flushSync();
        expect(client.setSelectedCommunity).toHaveBeenCalledTimes(2);
    });

    // the wiring of logic/notifications/webPush, which every new tree shares
    test("Invariant 1 (#11203): starts web push once a guest signs in, and not before", async () => {
        currentUserStore.set(anonymousUser());
        await open("/chats");
        expect(client.initialiseNotifications).not.toHaveBeenCalled();
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        flushSync();
        expect(client.initialiseNotifications).toHaveBeenCalledTimes(1);
    });

    // the wiring of client.captureReferralCode, which every new tree shares (core/RouteEffects)
    test("Invariant 1 (#11451): keeps the referrer a link names as soon as it's opened, then tidies the URL", async () => {
        currentUserStore.set(anonymousUser());
        await open("/communities?ref=r1&keep=1");
        expect(client.captureReferralCode).toHaveBeenCalledWith("r1");
        await vi.waitFor(() => expect(location.search).toBe("?keep=1"));
    });

    test("sends ?wallet to the wallet's own route", async () => {
        await open("/chats?wallet");
        await vi.waitFor(() => expect(location.pathname).toBe("/wallet"));
        expect(routeStore.value).toMatchObject({ kind: "wallet_route", view: "all" });
    });

    test("opens mobile's profile path as the profile dialog over the default chat list", async () => {
        await open("/profile_summary");
        await vi.waitFor(() => expect(location.pathname + location.search).toBe("/chats?profile"));
        expect(routeStore.value).toMatchObject({
            kind: "chat_list_route",
            scope: { kind: "chats" },
        });
    });

    test("marks a path nothing matches as not found, without a page view", async () => {
        await open("/a/b/c/d");
        expect(notFoundStore.value).toBe(true);
        expect(gtag).not.toHaveBeenCalled();
    });

    test("counts a page view and scrolls to the top for a route", async () => {
        await open("/chats");
        expect(gtag).toHaveBeenCalledWith("event", "page_view", { page_location: "/chats" });
        expect(window.scrollTo).toHaveBeenCalledWith({ behavior: "instant", top: 0 });
    });

    // History writes from mounting on `url` until the query string settles on `settled`
    async function historyWrites(url: string, settled: string) {
        let writes = 0;
        await open(url, () => {
            for (const method of ["pushState", "replaceState"] as const) {
                const original = history[method].bind(history);
                vi.spyOn(history, method).mockImplementation((...args) => {
                    writes++;
                    original(...args);
                });
            }
        });
        await vi.waitFor(() => expect(location.search).toBe(settled));
        await tick();
        return writes;
    }

    test("handles each action param in a URL, then tidies it in one go", async () => {
        const plain = await historyWrites("/chats?keep=1", "?keep=1");
        unmount(app!);
        app = undefined;
        vi.restoreAllMocks();
        const withActions = await historyWrites("/chats?everyone&usergroup=3&keep=1", "?keep=1");
        expect(withActions).toBe(plain + 1);
        expect(rightPanelHistory.value).toEqual([
            { kind: "show_community_members", userGroupId: 3 },
        ]);
    });

    test("passes an FAQ topic on encoded", async () => {
        await open("/chats?faq=a%26b");
        await vi.waitFor(() => expect(location.pathname + location.search).toBe("/faq?q=a%26b"));
    });
});
