// This browser's web push, started for the new trees (#11203). The client's initialiseNotifications
// registers the service worker (which also caches the app's assets and page), subscribes to push
// while the browser allows notifications and unsubscribes when the profile's switch turns them off,
// takes a clicked notification's tab to its chat, and says when a push arrives. The old trees start
// it from Home.svelte.
//
// Only for someone signed in, once their chats are in. A guest gets none of it.
//
// Never in the apps: their notifications are the phone's own (FCM and APNs, through
// setupNativeApp), and they must not register the web service worker.

import type { ChatIdentifier, OpenChat } from "@client";

type PushClient = Pick<
    OpenChat,
    "isNativeApp" | "initialiseNotifications" | "closeNotificationsForChat"
>;

// initialiseNotifications adds listeners it never takes away, so each client is started once
const started = new WeakSet<PushClient>();

/** Where the session has got to: whether the chats are in, and whether it's a guest's. */
export type PushSession = { chatsIn: boolean; guest: boolean };

/**
 * Starts web push for a browser whose user is signed in and has their chats, once per client, and
 * from then on clears the open chat's notifications when the window gets the focus back (the old
 * trees' CurrentChat does that). Call it again whenever `session` changes: it does nothing until
 * the session is ready. `openChat` is the chat that's open now, if any.
 */
export function startWebPush(
    client: PushClient,
    { chatsIn, guest }: PushSession,
    openChat: () => ChatIdentifier | undefined,
): void {
    if (!chatsIn || guest || client.isNativeApp() || started.has(client)) return;
    started.add(client);
    quietly(client.initialiseNotifications());
    window.addEventListener("focus", () => {
        const chatId = openChat();
        if (chatId !== undefined) quietly(client.closeNotificationsForChat(chatId));
    });
}

// a browser that refuses the service worker (private windows do) is no error of the app's
function quietly(task: Promise<unknown>): void {
    task.catch((err) => console.debug("PUSH: unable to reach the service worker", err));
}
