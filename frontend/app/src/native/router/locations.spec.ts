import type { CommunityIdentifier } from "@client";
import { resolve } from "@src/utils/routeTable.testing";
import { backAction } from "../shell/back";
import {
    afterChatRemoved,
    showsTabBar,
    toastsAbove,
    localKey,
    locationFor,
    NATIVE_TABS,
    openChat,
    tabRootStep,
    tabRootUrl,
    type LocationContext,
    type NativeLocation,
} from "./locations";

const community = (communityId: string): CommunityIdentifier => ({
    kind: "community",
    communityId,
});

const signedIn: LocationContext = { signedOut: false, community: community("c1"), wallet: true };

// Where a URL is, resolved by the route table as the router does
function at(url: string, context: LocationContext = signedIn): NativeLocation {
    return locationFor(resolve(url), url, context);
}

// A URL's tab and its stack's screens, as "kind@url", root first
function stack(url: string, context: LocationContext = signedIn): string {
    const location = at(url, context);
    if (location.area !== "tabs") return location.area;
    return `${location.tab}: ${location.steps.map((s) => `${s.screen.kind}@${s.url}`).join(" > ")}`;
}

describe("where a URL is in the native tree", () => {
    test("a chat is the Chats tab with the list, then the conversation", () => {
        expect(stack("/chats/user/u1")).toBe("chats: chats@/chats > conversation@/chats/user/u1");
        expect(stack("/chats/group/g1")).toBe("chats: chats@/chats > conversation@/chats/group/g1");
        // the short and legacy paths too
        expect(stack("/user/u1")).toBe("chats: chats@/chats > conversation@/user/u1");
        expect(stack("/group/g1")).toBe("chats: chats@/chats > conversation@/group/g1");
        expect(stack("/ryjl3-tyaaa-aaaaa-aaaba-cai")).toBe(
            "chats: chats@/chats > conversation@/ryjl3-tyaaa-aaaaa-aaaba-cai",
        );
        // a short path that is no group id is not found
        expect(stack("/g1")).toBe("not_found");
    });

    test("the URL itself is the top's, message index and query kept", () => {
        expect(stack("/chats/group/g1/57")).toBe(
            "chats: chats@/chats > conversation@/chats/group/g1/57",
        );
    });

    test("a thread is pushed over its conversation", () => {
        expect(stack("/chats/group/g1/57?open=true")).toBe(
            "chats: chats@/chats > conversation@/chats/group/g1 > thread@/chats/group/g1/57?open=true",
        );
        expect(stack("/chats/group/g1/57/3")).toBe(
            "chats: chats@/chats > conversation@/chats/group/g1 > thread@/chats/group/g1/57/3",
        );
        expect(stack("/community/c2/channel/9/12?open=true")).toBe(
            "communities: communities@/community/c2 > conversation@/community/c2/channel/9 > thread@/community/c2/channel/9/12?open=true",
        );
    });

    // N8a, from testing: Explore → a community's preview → a channel; Back, Back went to Chats
    test("a community being previewed is pushed over Explore, and Back goes back through them", () => {
        const previewing: LocationContext = {
            ...signedIn,
            previewing: (id) => id.communityId === "c9",
        };
        expect(stack("/communities", previewing)).toBe(
            "communities: communities@/community/c1 > explore@/communities",
        );
        expect(stack("/community/c9", previewing)).toBe(
            "communities: communities@/community/c1 > explore@/communities > communities@/community/c9",
        );
        expect(stack("/community/c9/channel/4", previewing)).toBe(
            "communities: communities@/community/c1 > explore@/communities > communities@/community/c9 > conversation@/community/c9/channel/4",
        );
        // Android's back: each goes to the screen under it, never to the Chats tab
        const back = (url: string) => {
            const location = at(url, previewing);
            if (location.area !== "tabs") throw new Error(`${url} is ${location.area}`);
            return backAction({
                overlayOpen: false,
                localTop: false,
                location,
                backUrl: location.steps.at(-2)?.url,
                chatsUrl: "/chats",
                startBack: false,
            });
        };
        expect(back("/community/c9/channel/4")).toEqual({ kind: "navigate", url: "/community/c9" });
        expect(back("/community/c9")).toEqual({ kind: "navigate", url: "/communities" });
        expect(back("/communities")).toEqual({ kind: "navigate", url: "/community/c1" });
    });

    test("Explore under a preview shows the search it was left on, so Back keeps it", () => {
        const searched: LocationContext = {
            ...signedIn,
            previewing: (id) => id.communityId === "c9",
            exploreText: "dao x",
        };
        expect(stack("/community/c9", searched)).toBe(
            "communities: communities@/community/c1 > explore@/communities?q=dao+x > communities@/community/c9",
        );
        // the URL's own text on Explore itself
        const top = at("/communities?q=dao", searched);
        expect(top.area === "tabs" && top.steps.at(-1)?.screen).toEqual({
            kind: "explore",
            text: "dao",
        });
    });

    test("with no community of the user's, a preview is pushed over Explore at the root", () => {
        const none: LocationContext = {
            ...signedIn,
            community: community("c9"),
            previewing: (id) => id.communityId === "c9",
        };
        expect(stack("/community/c9", none)).toBe(
            "communities: explore@/communities > communities@/community/c9",
        );
    });

    test("a community the user is in is the tab's root", () => {
        const previewing: LocationContext = { ...signedIn, previewing: () => false };
        expect(stack("/community/c2", previewing)).toBe("communities: communities@/community/c2");
    });

    test("favourites are the Chats tab, a favourite channel included", () => {
        expect(stack("/favourite")).toBe("chats: chats@/favourite");
        expect(stack("/favourite/user/u1")).toBe(
            "chats: chats@/favourite > conversation@/favourite/user/u1",
        );
        expect(stack("/favourite/community/c2/channel/9")).toBe(
            "chats: chats@/favourite > conversation@/favourite/community/c2/channel/9",
        );
    });

    test("a community is the Communities tab's root, and its channels are pushed over it", () => {
        expect(stack("/community/c2")).toBe("communities: communities@/community/c2");
        expect(stack("/community/c2/channel/9")).toBe(
            "communities: communities@/community/c2 > conversation@/community/c2/channel/9",
        );
    });

    test("the followed threads (?threads) are pushed over their list", () => {
        expect(stack("/chats?threads")).toBe("chats: chats@/chats > threads@/chats?threads");
        expect(stack("/community/c2?threads")).toBe(
            "communities: communities@/community/c2 > threads@/community/c2?threads",
        );
        // a thread opened from the list is pushed straight over it: its channel wasn't opened
        expect(stack("/community/c2/channel/9/12?open=true&threads")).toBe(
            "communities: communities@/community/c2 > threads@/community/c2?threads > thread@/community/c2/channel/9/12?open=true&threads",
        );
    });

    // N8a, from testing: community → Threads → a thread; Back went to the channel first
    test("Back from a thread goes to where it was opened from: the threads list, or its channel", () => {
        const back = (url: string) => {
            const location = at(url);
            if (location.area !== "tabs") throw new Error(`${url} is ${location.area}`);
            return backAction({
                overlayOpen: false,
                localTop: false,
                location,
                backUrl: location.steps.at(-2)?.url,
                chatsUrl: "/chats",
                startBack: false,
            });
        };
        // from the list: the thread, then the list, then the community
        expect(back("/community/c2/channel/9/12?open=true&threads")).toEqual({
            kind: "navigate",
            url: "/community/c2?threads",
        });
        expect(back("/community/c2?threads")).toEqual({ kind: "navigate", url: "/community/c2" });
        // from the channel (its replies link, or Reply in thread): the thread, then the channel
        expect(stack("/community/c2/channel/9/12?open=true")).toBe(
            "communities: communities@/community/c2 > conversation@/community/c2/channel/9 > thread@/community/c2/channel/9/12?open=true",
        );
        expect(back("/community/c2/channel/9/12?open=true")).toEqual({
            kind: "navigate",
            url: "/community/c2/channel/9",
        });
        expect(back("/community/c2/channel/9")).toEqual({ kind: "navigate", url: "/community/c2" });
    });

    test("Explore is pushed over the Communities tab's community, or is its root without one", () => {
        expect(stack("/communities")).toBe(
            "communities: communities@/community/c1 > explore@/communities",
        );
        expect(stack("/communities?q=dao")).toBe(
            "communities: communities@/community/c1 > explore@/communities?q=dao",
        );
        expect(stack("/welcome", { signedOut: false, community: undefined, wallet: true })).toBe(
            "communities: explore@/welcome",
        );
    });

    test("the wallet's pages are the Wallet tab's stack", () => {
        expect(stack("/wallet")).toBe("wallet: wallet@/wallet");
        expect(stack("/wallet/ryjl3-tyaaa-aaaaa-aaaba-cai")).toBe(
            "wallet: wallet@/wallet > token@/wallet/ryjl3-tyaaa-aaaaa-aaaba-cai",
        );
        expect(stack("/wallet/recipients")).toBe(
            "wallet: wallet@/wallet > recipients@/wallet/recipients",
        );
        expect(stack("/wallet/send")).toBe("wallet: wallet@/wallet > wallet_flow@/wallet/send");
    });

    test("Send / Receive / Swap from a token's page are pushed over it", () => {
        expect(stack("/wallet/swap?token=ledger1")).toBe(
            "wallet: wallet@/wallet > token@/wallet/ledger1 > wallet_flow@/wallet/swap?token=ledger1",
        );
    });

    test("an app store build has no wallet: its URLs open the Chats tab, as an unknown page does", () => {
        const store: LocationContext = { ...signedIn, wallet: false };
        for (const url of [
            "/wallet",
            "/wallet/ledger1",
            "/wallet/send?token=ledger1",
            "/wallet/send",
            "/wallet/receive?token=ledger1",
            "/wallet/swap",
            "/wallet/recipients",
        ]) {
            expect(stack(url, store)).toBe(`chats: chats@${url}`);
        }
    });

    test("activity is the Activity tab, the profile the You tab", () => {
        expect(stack("/notifications")).toBe("activity: activity@/notifications");
        expect(stack("/profile_summary")).toBe("you: you@/profile_summary");
        // the web's profile dialog, over whatever page
        expect(stack("/chats/user/u1?profile")).toBe("you: you@/chats/user/u1?profile");
        expect(stack("/admin")).toBe("you: you@/profile_summary > admin@/admin");
    });

    test("a message opened from the activity feed is pushed over the Activity tab", () => {
        expect(stack("/chats/group/g1/3?panel=activity")).toBe(
            "activity: activity@/notifications > conversation@/chats/group/g1/3?panel=activity",
        );
        expect(stack("/community/c2/channel/9/4?panel=activity")).toBe(
            "activity: activity@/notifications > conversation@/community/c2/channel/9/4?panel=activity",
        );
        // Invariant: every screen under one opened from the feed is on the Activity tab too, so
        // Back from a thread, or the tab opened again, never lands on the chat's own tab
        const thread = at("/chats/group/g1/3?open=true&panel=activity");
        if (thread.area !== "tabs") throw new Error(`the thread is ${thread.area}`);
        expect(thread.steps.map((s) => s.screen.kind)).toEqual([
            "activity",
            "conversation",
            "thread",
        ]);
        for (const s of thread.steps) expect(stack(s.url).split(":")[0]).toBe("activity");
        // the same message without it is in its own tab
        expect(stack("/chats/group/g1/3")).toBe(
            "chats: chats@/chats > conversation@/chats/group/g1/3",
        );
    });

    test("the web's Diamond dialog and CHIT's settings are pushed over the You tab", () => {
        expect(stack("/profile_summary?diamond")).toBe(
            "you: you@/profile_summary > diamond@/profile_summary?diamond",
        );
        // over whatever page, as on the web
        expect(stack("/chats/user/u1?diamond")).toBe(
            "you: you@/profile_summary > diamond@/chats/user/u1?diamond",
        );
        expect(stack("/profile_summary?profile=chit")).toBe(
            "you: you@/profile_summary > settings@/profile_summary?profile=chit",
        );
        // another section isn't a page here: the You tab
        expect(stack("/profile_summary?profile=stats")).toBe(
            "you: you@/profile_summary?profile=stats",
        );
    });

    test("a local screen is one in its stack by its kind, a settings page by its page", () => {
        expect(localKey({ kind: "edit_profile" })).toBe("edit_profile");
        expect(localKey({ kind: "settings", page: "appearance" })).toBe("settings:appearance");
        expect(localKey({ kind: "settings", page: "storage" })).toBe("settings:storage");
        const chatId = { kind: "group_chat", groupId: "g1" } as const;
        expect(localKey({ kind: "chat_members", chatId })).toBe("chat_members");
        expect(localKey({ kind: "group_settings", chatId, page: "rules" })).toBe(
            "group_settings:rules",
        );
    });

    test("a share, and / signed in, are the Chats tab", () => {
        expect(stack("/share?title=a&text=b&url=c")).toBe(
            "chats: chats@/share?title=a&text=b&url=c",
        );
        expect(stack("/")).toBe("chats: chats@/");
    });

    test("the marketing pages are outside the tabs, signed in or out", () => {
        const signedOut = { signedOut: true, community: undefined, wallet: true };
        expect(stack("/home")).toBe("marketing");
        expect(stack("/blog/some-post")).toBe("marketing");
        expect(stack("/home", signedOut)).toBe("marketing");
        expect(stack("/faq", signedOut)).toBe("marketing");
    });

    test("signed out, anything else is the signed-out start: no guest mode", () => {
        const signedOut = { signedOut: true, community: undefined, wallet: true };
        expect(stack("/", signedOut)).toBe("signed_out");
        expect(stack("/chats", signedOut)).toBe("signed_out");
        expect(stack("/group/g1", signedOut)).toBe("signed_out");
        expect(stack("/communities", signedOut)).toBe("signed_out");
        expect(stack("/a/b/c/d/e", signedOut)).toBe("signed_out");
    });

    // the shell says so when "/" isn't its own to show (layout.ts's loadsAnotherTree)
    test("#11247 invariant 6: signed out on the website's home page, '/' is the website's", () => {
        const home = { signedOut: true, homePage: true, community: undefined, wallet: true };
        expect(stack("/", home)).toBe("marketing");
        expect(stack("/chats", home)).toBe("signed_out");
    });

    test("a path the table doesn't know is not found", () => {
        expect(stack("/a/b/c/d/e")).toBe("not_found");
    });

    test("a screen's key stays the same whatever its URL's details", () => {
        const keys = (url: string) => {
            const location = at(url);
            return location.area === "tabs" ? location.steps.map((s) => s.key) : [];
        };
        expect(keys("/chats/group/g1/57")).toEqual(keys("/chats/group/g1"));
        expect(keys("/group/g1")).toEqual(keys("/chats/group/g1"));
        expect(keys("/chats/user/u1")).not.toEqual(keys("/chats/user/u2"));
    });

    test("another root is another screen: a community or another, Explore, Favourites", () => {
        const root = (url: string, context: LocationContext = signedIn) => {
            const location = at(url, context);
            return location.area === "tabs" ? location.steps[0].key : undefined;
        };
        expect(root("/community/c2")).not.toEqual(root("/community/c3"));
        expect(root("/community/c2/channel/9")).toEqual(root("/community/c2"));
        expect(
            root("/communities", { signedOut: false, community: undefined, wallet: true }),
        ).not.toEqual(root("/community/c2"));
        expect(root("/favourite")).not.toEqual(root("/chats"));
        expect(root("/chats/group/g1")).toEqual(root("/chats"));
    });
});

describe("the tab bar", () => {
    const shown = (url: string) => {
        const location = at(url);
        return location.area === "tabs" && showsTabBar(location.steps);
    };

    test("shows on the tabs' roots", () => {
        for (const url of [
            "/chats",
            "/favourite",
            "/wallet",
            "/notifications",
            "/profile_summary",
        ]) {
            expect(shown(url), url).toBe(true);
        }
    });

    test("hides on every pushed screen, not only a conversation", () => {
        for (const url of [
            "/chats/user/u1",
            "/community/c2/channel/9",
            "/chats/group/g1/57?open=true",
            "/chats?threads",
            "/wallet/ledger1",
        ]) {
            expect(shown(url), url).toBe(false);
        }
    });

    // the Chats tab's search, until Cancel or back
    test("hides on a tab's root that hides it", () => {
        const location = at("/chats");
        if (location.area !== "tabs") throw new Error(`/chats is ${location.area}`);
        expect(showsTabBar(location.steps, false)).toBe(true);
        expect(showsTabBar(location.steps, true)).toBe(false);
    });
});

describe("where a tab opens without a stack", () => {
    test("is its root's URL", () => {
        expect(NATIVE_TABS.map((tab) => tabRootUrl(tab, community("c1")))).toEqual([
            "/chats",
            "/community/c1",
            "/wallet",
            "/notifications",
            "/profile_summary",
        ]);
    });

    test("is Explore for Communities without a community", () => {
        expect(tabRootUrl("communities", undefined)).toBe("/welcome");
    });

    test("is where that URL puts the tab", () => {
        for (const tab of NATIVE_TABS) {
            const location = at(tabRootUrl(tab, community("c1")));
            expect(location.area === "tabs" && location.tab, tab).toBe(tab);
            expect(location.area === "tabs" && location.steps.length, tab).toBe(1);
        }
    });
});

describe("a tab's root before it's opened", () => {
    // a swipe draws it with this; the tab then opens on the same screen, not a new one
    test.each([
        ["with a community", community("c1")],
        ["without one", undefined],
    ])("is the root the tab opens on (%s)", (_, inCommunity) => {
        const context: LocationContext = { signedOut: false, community: inCommunity, wallet: true };
        for (const tab of NATIVE_TABS) {
            const location = at(tabRootUrl(tab, inCommunity), context);
            if (location.area !== "tabs") throw new Error(`${tab}'s root isn't in the tabs`);
            expect(tabRootStep(tab, inCommunity)).toEqual(location.steps[0]);
        }
    });
});

describe("the chat a stack has open", () => {
    const opened = (url: string) => {
        const location = at(url);
        if (location.area !== "tabs") throw new Error(`${url} isn't in the tabs`);
        return openChat(location);
    };

    test("is its conversation's, a thread in it included", () => {
        expect(opened("/chats/user/u1")).toEqual({ kind: "direct_chat", userId: "u1" });
        expect(opened("/chats/group/g1/3?open=true")).toEqual({
            kind: "group_chat",
            groupId: "g1",
        });
    });

    test("is none on a list", () => {
        expect(opened("/chats")).toBeUndefined();
        expect(opened("/wallet")).toBeUndefined();
    });
});

describe("where a chat that's left or deleted goes", () => {
    test("its list, on its list's tab", () => {
        expect(afterChatRemoved({ kind: "chats" }, new URLSearchParams())).toBe("/chats");
        expect(
            afterChatRemoved({ kind: "community", id: community("c2") }, new URLSearchParams()),
        ).toBe("/community/c2");
    });

    test("opened from the activity feed, the feed: its tab's root, not another tab's list", () => {
        const url = afterChatRemoved({ kind: "chats" }, new URLSearchParams("panel=activity"));
        expect(url).toBe("/notifications");
        expect(stack(url)).toBe("activity: activity@/notifications");
    });
});

describe("a toast", () => {
    const above = (url: string, local?: Parameters<typeof localKey>[0]) => {
        const location = at(url);
        if (location.area !== "tabs") return location.area;
        const steps = [...location.steps];
        if (local !== undefined) {
            steps.push({ key: `local:${localKey(local)}`, screen: local, url, local: true });
        }
        return toastsAbove(steps);
    };

    test("sits above the safe area on a tab's root that has hidden the tab bar", () => {
        const location = at("/chats");
        if (location.area !== "tabs") throw new Error(`/chats is ${location.area}`);
        expect(toastsAbove(location.steps, true)).toBe("none");
    });

    test("sits above the tab bar on a tab's root", () => {
        expect(above("/chats")).toBe("tabBar");
        expect(above("/profile_summary")).toBe("tabBar");
    });

    // a mute's or a block's toast, not over the composer
    test("sits above the composer in a conversation, a DM's or a channel's", () => {
        expect(above("/chats/user/u1")).toBe("footer");
        expect(above("/community/c2/channel/9")).toBe("footer");
    });

    // a thread's composer is its footer too (N8a)
    test("sits above the composer in a thread", () => {
        expect(above("/community/c2/channel/9/5?open=true")).toBe("footer");
    });

    test("sits above the safe area on any other pushed screen, a chat's details too", () => {
        expect(above("/wallet/ledger1")).toBe("none");
        expect(
            above("/chats/user/u1", {
                kind: "chat_details",
                chatId: { kind: "direct_chat", userId: "u1" },
            }),
        ).toBe("none");
    });
});
