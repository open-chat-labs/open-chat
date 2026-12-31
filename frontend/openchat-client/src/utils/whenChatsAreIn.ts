import { chatsInitialisedStore } from "../state/app/stores";

function whenIdle(fn: () => void): void {
    if (typeof requestIdleCallback === "function") {
        requestIdleCallback(fn, { timeout: 3000 });
    } else {
        // Safari has none: long enough for the chats to have been shown
        setTimeout(fn, 1000);
    }
}

/**
 * Calls `fn` once the chats are in and the browser is idle, for libraries whose loading would
 * otherwise hold up showing the chats.
 */
export function whenChatsAreIn(fn: () => void): void {
    let started = false;
    const unsubscribe = chatsInitialisedStore.subscribe((chatsIn) => {
        if (!chatsIn || started) return;
        started = true;
        whenIdle(fn);
        // subscribe calls back before it returns when they already are
        queueMicrotask(() => unsubscribe());
    });
}
