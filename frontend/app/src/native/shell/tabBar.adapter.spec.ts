import { emptyUnreadCounts, type UnreadCounts } from "@client";
import { tabBarTabs, type TabBarData } from "./tabBar.adapter";

const data: TabBarData = {
    labels: {
        chats: "Chats",
        communities: "Communities",
        wallet: "Wallet",
        activity: "Activity",
        you: "You",
    },
    chatsUnread: { muted: 4, unmuted: 3, mentions: false },
    communitiesUnread: emptyUnreadCounts(),
    activityUnread: true,
    photoUrl: "https://example.com/me.png",
    wallet: true,
};

describe("the tab bar's tabs", () => {
    test("are the five tabs in order, with their names and icons", () => {
        expect(tabBarTabs(data).map((t) => [t.id, t.label, t.icon])).toEqual([
            ["chats", "Chats", "chat"],
            ["communities", "Communities", "community"],
            ["wallet", "Wallet", "wallet"],
            ["activity", "Activity", "bell"],
            ["you", "You", "user"],
        ]);
    });

    test("carry the unread count on Chats, the dot on Activity and the photo on You", () => {
        const tabs = tabBarTabs(data);
        expect(tabs.find((t) => t.id === "chats")?.count).toBe(3);
        expect(tabs.find((t) => t.id === "activity")?.dot).toBe(true);
        expect(tabs.find((t) => t.id === "you")?.avatarUrl).toBe("https://example.com/me.png");
        expect(tabs.filter((t) => t.count !== undefined).map((t) => t.id)).toEqual(["chats"]);
        expect(tabs.filter((t) => t.dot).map((t) => t.id)).toEqual(["chats", "activity"]);
    });

    // #11215: a mention can't go unnoticed because its chat is muted, as on the web's rail
    test("light Chats for a mention in a muted chat, and not for a muted chat without one", () => {
        const chats = (mentions: boolean) => {
            const chatsUnread = { ...emptyUnreadCounts(), muted: 1, mentions };
            return tabBarTabs({ ...data, chatsUnread }).find((t) => t.id === "chats");
        };
        expect(chats(true)).toMatchObject({ dot: true });
        expect(chats(true)?.count).toBeUndefined();
        expect(chats(false)?.dot).toBe(false);
        expect(chats(false)?.count).toBeUndefined();
    });

    // #11215: an unread channel shows from the other tabs too
    test("light Communities, with no number, for an unread or a mention, and not for a muted channel alone", () => {
        const communities = (unread: Partial<UnreadCounts>) => {
            const communitiesUnread = { ...emptyUnreadCounts(), ...unread };
            return tabBarTabs({ ...data, communitiesUnread }).find((t) => t.id === "communities");
        };
        expect(communities({ unmuted: 2 })?.dot).toBe(true);
        expect(communities({ unmuted: 2 })?.count).toBeUndefined();
        expect(communities({ muted: 1, mentions: true })?.dot).toBe(true);
        expect(communities({ muted: 1 })?.dot).toBe(false);
    });

    test("leave the wallet out of a build without it", () => {
        expect(tabBarTabs({ ...data, wallet: false }).map((t) => t.id)).toEqual([
            "chats",
            "communities",
            "activity",
            "you",
        ]);
    });
});
