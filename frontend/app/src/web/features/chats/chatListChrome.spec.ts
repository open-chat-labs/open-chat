import { describe, expect, test } from "vitest";
import { chatListChrome } from "./chatListChrome";

const community = { kind: "community" as const, id: { kind: "community" as const, communityId: "c1" } };

describe("chatListChrome", () => {
    test("the chats: Chats with its menu and the tabs, known before anything loads", () => {
        expect(chatListChrome({ kind: "chats" }, false)).toEqual({
            headerKind: "dms",
            headerLoading: false,
            titleKey: undefined,
            searchPlaceholderKey: undefined,
            showTabs: true,
        });
    });

    test("favourites: titled Favourites, with the tabs", () => {
        expect(chatListChrome({ kind: "favourite" }, false)).toMatchObject({
            headerKind: "dms",
            headerLoading: false,
            titleKey: "communities.favourites",
            showTabs: true,
        });
    });

    test("a community: its header loading until it's in, its channels searched, no tabs", () => {
        expect(chatListChrome(community, false)).toEqual({
            headerKind: "community",
            headerLoading: true,
            titleKey: undefined,
            searchPlaceholderKey: "searchChannelsPlaceholder",
            showTabs: false,
        });
        expect(chatListChrome(community, true).headerLoading).toBe(false);
    });
});
