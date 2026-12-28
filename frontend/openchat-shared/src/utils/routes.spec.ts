import type { Notification } from "../domain";
import { routeForNotification } from "./routes";

// Only the fields the route is made from
const route = (n: object) => routeForNotification(n as Notification);

describe("where a browser push goes when it's clicked (#11352)", () => {
    const group = {
        kind: "group_notification",
        chatId: { kind: "group_chat", groupId: "g1" },
    };
    const channel = {
        kind: "channel_notification",
        chatId: { kind: "channel", communityId: "c1", channelId: 9 },
    };

    test("invariant 1: a thread's message opens its thread, the first message's too", () => {
        expect(route({ ...group, threadRootMessageIndex: 57 })).toBe(
            "/chats/group/g1/57?open=true",
        );
        expect(route({ ...channel, threadRootMessageIndex: 0 })).toBe(
            "/community/c1/channel/9/0?open=true",
        );
    });

    test("invariant 2: a message in no thread opens its chat", () => {
        expect(route(group)).toBe("/chats/group/g1");
        expect(route(channel)).toBe("/community/c1/channel/9");
    });
});
