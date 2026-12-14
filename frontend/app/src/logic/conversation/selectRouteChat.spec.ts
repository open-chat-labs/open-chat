import { localUpdates, routeStore, type MultiUserChat } from "@client";
import { afterEach, describe, expect, test } from "vitest";
import { selectRouteChat, type ChatRoute } from "./selectRouteChat";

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

// selects the route's chat, with a client whose lookup does `lookup`
function select(to: ChatRoute, lookup: () => void = () => {}) {
    routeStore.set(to);
    return selectRouteChat({ setSelectedChat: async () => lookup() }, to);
}

describe("selectRouteChat", () => {
    afterEach(() => routeStore.set({ kind: "home_route", scope: { kind: "none" } }));

    test("Invariant 1 (#11059): a chat that doesn't exist, or the viewer can't see, is said to be so", async () => {
        expect(await select(route("hidden"))).toBe("not_found");
    });

    test("one the lookup brings in (a preview) is selected", async () => {
        const preview = { kind: "group_chat", id: group("open") } as MultiUserChat;
        const found = await select(route("open"), () => localUpdates.addGroupPreview(preview));
        localUpdates.removeGroupPreview(group("open"));
        expect(found).toBe("selected");
    });

    test("one the client goes on from isn't said to be missing", async () => {
        expect(await select(route("moved"), () => routeStore.set(route("other")))).toBe("moved_on");
        expect(await select(route("liked", "favourite"))).toBe("moved_on");
    });
});
