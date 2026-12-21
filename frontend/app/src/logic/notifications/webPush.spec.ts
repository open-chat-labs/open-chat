import type { ChatIdentifier } from "@client";
import { describe, expect, test, vi } from "vitest";
import { startWebPush } from "./webPush";

const chat: ChatIdentifier = { kind: "group_chat", groupId: "abc" };

function client(native: boolean) {
    return {
        isNativeApp: () => native,
        initialiseNotifications: vi.fn(async () => true),
        closeNotificationsForChat: vi.fn(async () => {}),
    };
}

describe("web push", () => {
    /** #11203 invariant 1: a browser starts the client's web push, which registers the service
     * worker and subscribes while notifications are allowed; and only once, as its listeners stay. */
    test("a browser starts it once", () => {
        const c = client(false);
        startWebPush(c, () => undefined);
        startWebPush(c, () => undefined);
        expect(c.initialiseNotifications).toHaveBeenCalledTimes(1);
    });

    /** #11203 invariant 3: the native apps do not register the web service worker for push. */
    test("the native apps never start it", () => {
        const c = client(true);
        startWebPush(c, () => chat);
        window.dispatchEvent(new Event("focus"));
        expect(c.initialiseNotifications).not.toHaveBeenCalled();
        expect(c.closeNotificationsForChat).not.toHaveBeenCalled();
    });

    /** #11203 invariant 6: coming back to the tab clears the open chat's notifications. */
    test("the window getting the focus back clears the open chat's notifications", () => {
        const c = client(false);
        let open: ChatIdentifier | undefined = undefined;
        startWebPush(c, () => open);
        window.dispatchEvent(new Event("focus"));
        expect(c.closeNotificationsForChat).not.toHaveBeenCalled();
        open = chat;
        window.dispatchEvent(new Event("focus"));
        expect(c.closeNotificationsForChat).toHaveBeenCalledWith(chat);
    });
});
