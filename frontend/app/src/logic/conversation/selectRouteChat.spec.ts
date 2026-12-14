import {
    ANON_USER_ID,
    anonymousUser,
    currentUserStore,
    localUpdates,
    routeStore,
    type MultiUserChat,
} from "@client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { RouteChatSelection, type ChatRoute } from "./selectRouteChat";

const group = (groupId: string) => ({ kind: "group_chat", groupId }) as const;

function route(groupId: string, scope: "chats" | "favourite" = "chats"): ChatRoute {
    return {
        kind: "global_chat_selected_route",
        scope: { kind: scope },
        chatId: group(groupId),
        chatType: "group_chat",
        open: false,
    };
}

const signIn = (userId: string) => currentUserStore.set({ ...anonymousUser(), userId });
const preview = (groupId: string) =>
    localUpdates.addGroupPreview({ kind: "group_chat", id: group(groupId) } as MultiUserChat);

describe("RouteChatSelection", () => {
    let selection: RouteChatSelection;
    let lookups: number;

    beforeEach(() => {
        selection = new RouteChatSelection();
        lookups = 0;
        signIn("me");
    });

    afterEach(() => {
        routeStore.set({ kind: "home_route", scope: { kind: "none" } });
        localUpdates.removeGroupPreview(group("open"));
        currentUserStore.set(anonymousUser());
    });

    // selects the route's chat, with a client whose lookup does `lookup`
    function select(to: ChatRoute, lookup: () => void = () => {}) {
        routeStore.set(to);
        const setSelectedChat = async () => {
            lookups++;
            lookup();
        };
        return selection.select({ setSelectedChat }, to);
    }

    test("Invariant 1 (#11059): a chat that doesn't exist, or the viewer can't see, is said to be so", async () => {
        expect(await select(route("hidden"))).toBe("not_found");
    });

    test("Invariant 2 (#11059): no access for a guest, or for someone else, isn't said to who signs in", async () => {
        signIn(ANON_USER_ID);
        expect(await select(route("mine"))).toBe("undecided");
        expect(await select(route("mine"), () => signIn("me"))).toBe("undecided");
        expect(await select(route("mine"), () => signIn("someone else"))).toBe("undecided");
        // and it's looked up again as them
        expect(await select(route("mine"))).toBe("not_found");
        expect(lookups).toBe(4);
    });

    test("one the client goes on from isn't said to be missing", async () => {
        expect(await select(route("moved"), () => routeStore.set(route("other")))).toBe(
            "undecided",
        );
        expect(await select(route("liked", "favourite"))).toBe("undecided");
    });

    test("a chat that's loaded isn't loaded again when its route leaves the favourites", async () => {
        expect(await select(route("open"), () => preview("open"))).toBe("selected");
        expect(await select(route("open"))).toBe("selected");
        expect(lookups).toBe(1);
    });

    test("a link the client takes out of the favourites is selected where it goes", async () => {
        preview("open");
        const redirect = () => routeStore.set(route("open"));
        expect(await select(route("open", "favourite"), redirect)).toBe("undecided");
        expect(await select(route("open"))).toBe("selected");
        expect(lookups).toBe(2);
    });
});
