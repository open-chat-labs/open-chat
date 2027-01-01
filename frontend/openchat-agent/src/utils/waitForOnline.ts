import { offline } from "@shared";
import { connectionEvents } from "./connectionHealth";

// The longest a query's retry waits to be back online before giving up
export const OFFLINE_RETRY_WAIT_MS = 60_000;

type OnlineEvents = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/**
 * Resolves once the app is online: at once if it already is, otherwise when the connection becomes
 * usable again, or after `timeoutMs` if that comes first. Resolves to whether it is online.
 *
 * Goes by `ConnectionHealth`, which keeps probing while the connection is unusable, and not by
 * `navigator.onLine`, which can be wrong.
 */
export function waitForOnline(
    timeoutMs: number = OFFLINE_RETRY_WAIT_MS,
    isOnline: () => boolean = () => !offline(),
    events: OnlineEvents = connectionEvents,
): Promise<boolean> {
    if (isOnline()) return Promise.resolve(true);
    return new Promise((resolve) => {
        const finish = () => {
            clearTimeout(timer);
            events.removeEventListener("online", finish);
            resolve(isOnline());
        };
        const timer = setTimeout(finish, timeoutMs);
        events.addEventListener("online", finish);
    });
}
