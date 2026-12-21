import {
    emptyCombinedUnreadCounts,
    type ChatSummary,
    type CombinedUnreadCounts,
    type CommunitySummary,
    type UserLookup,
    type UserSummary,
} from "@client";
import { describe, expect, test } from "vitest";
import { browserTab } from "./browserTab";

const noUsers: UserLookup = new Map<string, UserSummary>();

function unread(counts: {
    chats?: { muted?: number; unmuted?: number };
    threads?: { muted?: number; unmuted?: number };
}): CombinedUnreadCounts {
    const empty = emptyCombinedUnreadCounts();
    return {
        chats: { ...empty.chats, ...counts.chats },
        threads: { ...empty.threads, ...counts.threads },
    };
}

const group = { kind: "group_chat", name: "Book club" } as unknown as ChatSummary;
const community = { name: "Readers" } as unknown as CommunitySummary;
const dm = { kind: "direct_chat", them: { userId: "bob" } } as unknown as ChatSummary;

describe("the browser tab's unread count and icon", () => {
    test("#11220 invariant 1: N unmuted unread messages put (N) in front of the title, and none leaves no count", () => {
        // a chat's messages and a thread's both count
        const counts = unread({ chats: { unmuted: 2 }, threads: { unmuted: 1 } });
        expect(browserTab(noUsers, counts, group, undefined).title).toBe(
            "(3) OpenChat - Book club",
        );
        expect(browserTab(noUsers, unread({}), group, undefined).title).toBe(
            "OpenChat - Book club",
        );
    });

    test("#11220 invariant 2: unread messages in a muted chat change neither the title nor the icon", () => {
        const muted = unread({ chats: { muted: 4 }, threads: { muted: 2 } });
        expect(browserTab(noUsers, muted, undefined, undefined)).toEqual(
            browserTab(noUsers, unread({}), undefined, undefined),
        );
        // nor do they add to the unmuted count
        const both = unread({ chats: { muted: 4, unmuted: 1 } });
        expect(browserTab(noUsers, both, undefined, undefined).title).toBe("(1) OpenChat");
    });

    test("#11220 invariant 3: the unread icon shows exactly while the unmuted unread count is above zero", () => {
        const icon = (counts: CombinedUnreadCounts) =>
            browserTab(noUsers, counts, undefined, undefined).icon;
        expect(icon(unread({ chats: { unmuted: 1 } }))).toBe("/icon-unread.png");
        expect(icon(unread({ threads: { unmuted: 1 } }))).toBe("/icon-unread.png");
        expect(icon(unread({}))).toBe("/icon.png");
    });
});

describe("the browser tab's title", () => {
    test("is the app's name with nothing open", () => {
        expect(browserTab(noUsers, unread({}), undefined, undefined).title).toBe("OpenChat");
    });

    test("names the open community, then its open channel", () => {
        expect(browserTab(noUsers, unread({}), undefined, community).title).toBe(
            "OpenChat - Readers",
        );
        expect(browserTab(noUsers, unread({}), group, community).title).toBe(
            "OpenChat - Readers - Book club",
        );
    });

    test("names a direct chat by the other person: display name, else username, else a stand-in", () => {
        const user = (displayName: string | undefined): UserLookup =>
            new Map([["bob", { username: "bob99", displayName } as UserSummary]]);
        const title = (users: UserLookup) => browserTab(users, unread({}), dm, undefined).title;
        expect(title(user("Bob"))).toBe("OpenChat - Bob");
        expect(title(user(undefined))).toBe("OpenChat - bob99");
        expect(title(noUsers)).toBe("OpenChat - Direct chat");
    });
});
