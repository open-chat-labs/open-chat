import {
    deserializeFromMsgPack,
    getCachedTokenDecimals,
    Notification as TNotification,
    notification as toNotification,
    typeboxValidate,
} from "@agent/notifications";
import type {
    AddedToChannelNotification,
    ChannelIdentifier,
    ChannelMessageTipped,
    ChannelNotification,
    ChannelReaction,
    DirectMessageTipped,
    DirectNotification,
    DirectReaction,
    GroupMessageTipped,
    GroupNotification,
    GroupReaction,
    Notification,
} from "@shared";
// Runtime imports come from the specific modules rather than the @shared barrel so
// the service worker does not bundle the whole shared package (rollbar, idb, ...).
import { UnsupportedValueError } from "@shared/domain/error";
import { isMessageNotification } from "@shared/utils/notifications";
import {
    routeForChatIdentifier,
    routeForMessage,
    routeForMessageContext,
} from "@shared/utils/routes";
import { isStandalonePagePath } from "@shared/utils/standalonePages";
import { buildBlobUrl } from "@shared/utils/blobs";
import { ExpirationPlugin } from "workbox-expiration";
import { staticResourceCache } from "workbox-recipes";
import { registerRoute } from "workbox-routing";
import { CustomCachePlugin } from "./cache_plugin";
import { DOCUMENT_CACHE_NAME, handleNavigation } from "./document_navigation";
import { messageText } from "./message_text";

declare const self: ServiceWorkerGlobalScope & { __WB_DISABLE_DEV_LOGS: boolean };

self.__WB_DISABLE_DEV_LOGS = true;

const TOKEN_DECIMALS_TIMEOUT_MS = 1000;

const pendingNotificationClicks = new Map<string, string[]>();

// The dev server builds this worker with NODE_ENV set to "development". There, Workbox caching
// only gets in the way: every Vite module goes through the static resource cache, and its
// expiration bookkeeping (an IndexedDB index walked on every cached response) bloats until each
// walk takes seconds. Chrome serialises IndexedDB per origin, so the app's own cache reads queue
// behind it and opening a chat stalls. So in dev the service worker only handles notifications.
const isDevServer = process.env.NODE_ENV === "development";
const STATIC_CACHE_NAME = "openchat_stale_while_revalidate";

function registerStaticResourceCache() {
    staticResourceCache({
        matchCallback: ({ request }) => {
            // Video is deliberately excluded: media elements fetch it via sequential range requests
            // (206) which are never cached here anyway, so routing them through the service worker
            // adds a hop and a body clone per chunk for no benefit.
            return [
                "style",
                "script",
                "worker",
                "audio",
                "font",
                "frame",
                "image",
                "manifest",
            ].includes(request.destination);
        },
        cacheName: STATIC_CACHE_NAME,
        plugins: [
            new CustomCachePlugin(),
            new ExpirationPlugin({
                maxAgeSeconds: 30 * 24 * 60 * 60,
                // This cache also holds user-uploaded chat media, so cap the number of
                // entries (the app's own hashed js/css take ~125 of these) and let the
                // cache be purged rather than failing silently when the origin hits quota.
                maxEntries: 500,
                purgeOnQuotaError: true,
            }),
        ],
    });
}

// Every navigation but the standalone pages the website canister serves beside the app (the
// canister map at /canisters), which must not replace the cached app document below
const matchCallback = ({ url, request }: { url: URL; request: Request }) =>
    request.mode === "navigate" && !isStandalonePagePath(url.pathname);

if (!isDevServer) {
    registerStaticResourceCache();
    registerRoute(matchCallback, handleNavigation);
}

// Drop what earlier dev builds cached, along with Workbox's expiration bookkeeping for it
async function clearWorkboxCaches(): Promise<void> {
    await Promise.all([caches.delete(STATIC_CACHE_NAME), caches.delete(DOCUMENT_CACHE_NAME)]);
    await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase("workbox-expiration");
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
}

// Always install updated SW immediately
self.addEventListener("install", (ev) => {
    ev.waitUntil(self.skipWaiting().then(() => console.debug("SW: skipWaiting promise resolved")));
});

self.addEventListener("activate", (ev) => {
    // upon activation take control of all clients (tabs & windows)
    ev.waitUntil(
        Promise.all([self.clients.claim(), isDevServer ? clearWorkboxCaches() : undefined]),
    );
    console.debug("SW: activated");
});

self.addEventListener("push", (ev: PushEvent) => {
    ev.waitUntil(handlePushNotification(ev));
});

self.addEventListener("notificationclick", (ev: NotificationEvent) => {
    ev.waitUntil(handleNotificationClick(ev));
});

self.addEventListener("message", (ev: ExtendableMessageEvent) => {
    ev.waitUntil(handleClientMessage(ev));
});

async function handlePushNotification(event: PushEvent): Promise<void> {
    const id = Date.now().toString();
    console.debug("SW: push notification received", id);
    if (!event.data) {
        console.error("SW: notification data is empty", id);
        return;
    }

    const { t, v }: TimestampedNotification = JSON.parse(event.data.text());

    const webPushNotification = decodeWebPushNotification(toUint8Array(v), BigInt(t));
    if (webPushNotification === undefined) {
        return;
    }

    const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
    });

    windowClients.forEach((window) => {
        window.postMessage({
            type: "NOTIFICATION_RECEIVED",
            data: webPushNotification,
        });
    });

    // If notifications are disabled or an OC browser window already has the focus then don't show a notification
    const isClientFocused = windowClients.some(
        (wc) => wc.focused && wc.visibilityState === "visible",
    );
    if (isClientFocused) {
        console.debug("SW: suppressing notification because client focused", id);
        return;
    }

    const [title, notification] = buildNotification(
        webPushNotification,
        await tokenDecimals(webPushNotification),
    );

    console.debug("SW: about to show notification: ", notification, id);
    await self.registration.showNotification(title, notification);

    // Hack to make sure the notification is always displayed before this function returns in order to avoid
    // the generic "This site was updated in the background" notification from appearing
    await delay(100);
}

async function handleNotificationClick(event: NotificationEvent): Promise<void> {
    event.notification.close();

    const path = event.notification.data.path as string;

    const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
    });

    if (windowClients.length > 0) {
        const window = windowClients[0];
        queueNotificationClick(window.id, path);
        window.postMessage({
            type: "NOTIFICATION_CLICKED",
            path,
        });
        await window.focus();
    } else {
        const urlToOpen = new URL(path, self.location.origin);
        console.debug("SW: notification clicked no open clients. Opening: ", urlToOpen);
        const window = await self.clients.openWindow(urlToOpen);
        if (window) {
            queueNotificationClick(window.id, path);
            window.postMessage({
                type: "NOTIFICATION_CLICKED",
                path,
            });
        }
    }
}

async function handleClientMessage(event: ExtendableMessageEvent): Promise<void> {
    if (!(event.source instanceof Client) || !event.data || typeof event.data.type !== "string") {
        return;
    }

    switch (event.data.type) {
        case "NOTIFICATION_CLIENT_READY": {
            const source = event.source;
            const pending = pendingNotificationClicks.get(source.id);
            if (pending === undefined || pending.length === 0) {
                return;
            }

            pending.forEach((path) => {
                source.postMessage({
                    type: "NOTIFICATION_CLICKED",
                    path,
                });
            });
            return;
        }

        case "NOTIFICATION_CLICKED_ACK": {
            const path = typeof event.data.path === "string" ? event.data.path : undefined;
            dequeueNotificationClick(event.source.id, path);
            return;
        }
    }
}

function queueNotificationClick(clientId: string, path: string): void {
    const pending = pendingNotificationClicks.get(clientId) ?? [];
    pending.push(path);
    pendingNotificationClicks.set(clientId, pending);
}

function dequeueNotificationClick(clientId: string, path: string | undefined): void {
    if (path === undefined) {
        pendingNotificationClicks.delete(clientId);
        return;
    }

    const pending = pendingNotificationClicks.get(clientId);
    if (pending === undefined) {
        return;
    }

    const remaining = pending.filter((pendingPath) => pendingPath !== path);
    if (remaining.length === 0) {
        pendingNotificationClicks.delete(clientId);
    } else {
        pendingNotificationClicks.set(clientId, remaining);
    }
}

// The decimals of the token a notification says was sent, if the app has cached them. The payload has
// the amount in the ledger's units but not its decimals. The notification must be shown whatever
// happens here, so neither a failure nor a stuck database may hold it up.
async function tokenDecimals(n: Notification): Promise<number | undefined> {
    if (!isMessageNotification(n) || n.cryptoTransfer === undefined) return undefined;
    // a message's own text is shown instead of the amount
    if (n.messageText !== undefined && n.messageText.length > 0) return undefined;
    try {
        return await Promise.race([
            getCachedTokenDecimals(n.cryptoTransfer.ledger),
            delay(TOKEN_DECIMALS_TIMEOUT_MS).then(() => undefined),
        ]);
    } catch (err) {
        console.debug("SW: unable to read the token's decimals", err);
        return undefined;
    }
}

function decodeWebPushNotification(bytes: Uint8Array, timestamp: bigint): Notification | undefined {
    try {
        const deserialized = deserializeFromMsgPack(bytes);
        const validated = typeboxValidate(deserialized, TNotification);
        return toNotification(validated, timestamp);
    } catch (e) {
        // Failed to decode using MsgPack
        console.error("SW: unable to decode notification", e);
    }
}

function toUint8Array(base64String: string): Uint8Array {
    try {
        return Uint8Array.from(atob(base64String), (c) => c.charCodeAt(0));
    } catch (e) {
        console.error("SW: unable to decode base64 string", base64String, e);
        throw e;
    }
}

function buildNotification(
    n: Notification,
    tokenDecimals: number | undefined,
): [string, NotificationOptions] {
    let icon = "/_/raw/icon.png";
    let image = undefined;
    let title: string;
    let body: string;

    if (isDirectNotification(n)) {
        title = n.displayName ?? n.username;
        if (n.userAvatarId !== undefined) {
            icon = avatarUrl(n.chatId.userId, n.userAvatarId);
        }

        if (n.kind === "direct_notification") {
            body = messageText(n.messageText, n.messageType, n.cryptoTransfer, tokenDecimals);
            image = n.imageUrl;
        } else if (n.kind === "direct_reaction") {
            body = `${n.displayName ?? n.username} reacted '${n.reaction}' to your message`;
        } else {
            body = `${n.displayName ?? n.username} tipped your message ${n.tip}`;
        }
    } else if (isGroupNotification(n)) {
        title = n.groupName;
        if (n.groupAvatarId !== undefined) {
            icon = avatarUrl(n.chatId.groupId, n.groupAvatarId);
        }

        if (n.kind === "group_notification") {
            body = `${n.senderDisplayName ?? n.senderName}: ${messageText(
                n.messageText,
                n.messageType,
                n.cryptoTransfer,
                tokenDecimals,
            )}`;
            image = n.imageUrl;
        } else if (n.kind === "group_reaction") {
            body = `${n.addedByDisplayName ?? n.addedByName} reacted '${
                n.reaction
            }' to your message`;
        } else {
            body = `${n.tippedByDisplayName ?? n.tippedByName} tipped your message ${n.tip}`;
        }
    } else if (isChannelNotification(n)) {
        title = `${n.communityName} / ${n.channelName}`;
        if (n.channelAvatarId !== undefined) {
            icon = channelAvatarUrl(n.chatId, n.channelAvatarId);
        } else if (n.communityAvatarId !== undefined) {
            icon = avatarUrl(n.chatId.communityId, n.communityAvatarId);
        }

        if (n.kind === "channel_notification") {
            body = `${n.senderDisplayName ?? n.senderName}: ${messageText(
                n.messageText,
                n.messageType,
                n.cryptoTransfer,
                tokenDecimals,
            )}`;
            image = n.imageUrl;
        } else if (n.kind === "channel_reaction") {
            body = `${n.addedByDisplayName ?? n.addedByName} reacted '${
                n.reaction
            }' to your message`;
        } else if (n.kind === "channel_message_tipped") {
            body = `${n.tippedByDisplayName ?? n.tippedByName} tipped your message ${n.tip}`;
        } else {
            body = `${n.addedByDisplayName ?? n.addedByUsername} added you to the channel "${
                n.channelName
            }" in the community "${n.communityName}"`;
        }
    } else {
        throw new UnsupportedValueError("Unexpected notification type received", n);
    }

    const path = notificationPath(n);

    const tag = isMessageNotification(n) ? undefined : path;

    const notificationBody = {
        body,
        icon,
        image,
        renotify: tag !== undefined,
        tag,
        timestamp: Number(n.timestamp),
        data: {
            path,
            notification: n,
        },
    };

    return [title, notificationBody];
}

function notificationPath(n: Notification): string {
    switch (n.kind) {
        case "direct_notification":
            return routeForChatIdentifier("chats", n.chatId);

        case "direct_reaction":
        case "direct_message_tipped":
            return routeForMessage("chats", { chatId: n.chatId }, n.messageIndex);

        case "group_notification":
            return routeForMessageContext("chats", {
                chatId: n.chatId,
                threadRootMessageIndex: n.threadRootMessageIndex,
            });

        case "group_reaction":
        case "group_message_tipped":
            return routeForMessage(
                "chats",
                {
                    chatId: n.chatId,
                    threadRootMessageIndex: n.threadRootMessageIndex,
                },
                n.messageIndex,
            );

        case "channel_notification":
            return routeForMessageContext("community", {
                chatId: n.chatId,
                threadRootMessageIndex: n.threadRootMessageIndex,
            });

        case "channel_reaction":
        case "channel_message_tipped":
            return routeForMessage(
                "community",
                {
                    chatId: n.chatId,
                    threadRootMessageIndex: n.threadRootMessageIndex,
                },
                n.messageIndex,
            );

        case "added_to_channel_notification":
            return routeForChatIdentifier("none", n.chatId);
    }
}

function isDirectNotification(
    notification: Notification,
): notification is DirectNotification | DirectReaction | DirectMessageTipped {
    return (
        notification.kind === "direct_notification" ||
        notification.kind === "direct_reaction" ||
        notification.kind === "direct_message_tipped"
    );
}

function isGroupNotification(
    notification: Notification,
): notification is GroupNotification | GroupReaction | GroupMessageTipped {
    return (
        notification.kind === "group_notification" ||
        notification.kind === "group_reaction" ||
        notification.kind === "group_message_tipped"
    );
}

function isChannelNotification(
    notification: Notification,
): notification is
    | ChannelNotification
    | ChannelReaction
    | ChannelMessageTipped
    | AddedToChannelNotification {
    return (
        notification.kind === "channel_notification" ||
        notification.kind === "channel_reaction" ||
        notification.kind === "channel_message_tipped" ||
        notification.kind === "added_to_channel_notification"
    );
}

// The service worker has no config, so it always fetches avatars from the canisters directly
const BLOB_URL_PATTERN = "https://{canisterId}.raw.icp0.io/{blobType}";

function avatarUrl(ownerId: string, avatarId: bigint): string {
    return buildBlobUrl(BLOB_URL_PATTERN, ownerId, avatarId, "avatar");
}

function channelAvatarUrl(channel: ChannelIdentifier, avatarId: bigint): string {
    return buildBlobUrl(BLOB_URL_PATTERN, channel.communityId, avatarId, "avatar", {
        channelId: channel.channelId,
    });
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

type TimestampedNotification = {
    t: number; // timestamp
    v: string; // value
};
