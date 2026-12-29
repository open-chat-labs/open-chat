import {
    chatIdentifiersEqual,
    routeForMessageContext,
    type ChatIdentifier,
    type ChatListScope,
} from "@client";

// The URLs of an open thread (ROUTES.md, "Threads"): `/…/:rootIndex?open=true`, or
// `/…/:rootIndex/:threadIndex` for a reply in it.

/**
 * Where closing the open thread goes: the same page without the thread's reply index
 * (`/:threadIndex`, when the route has one) and without `?open`, keeping the rest of the query
 * (the list of threads' `?threads` among it).
 */
export function threadClosedPath(
    pathname: string,
    search: string,
    threadMessageIndex: number | undefined,
): string {
    const suffix = `/${threadMessageIndex}`;
    const path =
        threadMessageIndex !== undefined && pathname.endsWith(suffix)
            ? pathname.slice(0, -suffix.length)
            : pathname;
    // the other params as they were written (a flag such as ?threads keeps no "=")
    const rest = search
        .replace(/^\?/, "")
        .split("&")
        .filter((param) => param !== "" && param.split("=")[0] !== "open")
        .join("&");
    return rest === "" ? path : `${path}?${rest}`;
}

/**
 * Where opening a thread goes: its root's own path with `?open=true`, keeping the list of
 * threads open (`?threads`) when it's showing.
 */
export function threadOpenPath(
    scope: ChatListScope["kind"],
    chatId: ChatIdentifier,
    threadRootMessageIndex: number,
    search: string,
): string {
    const path = routeForMessageContext(scope, { chatId, threadRootMessageIndex }, true);
    return new URLSearchParams(search).has("threads") ? `${path}&threads` : path;
}

/** The thread the route has open: the selected chat, and its root's index while `?open`. */
export type RouteThread = {
    open: boolean;
    chatId: ChatIdentifier | undefined;
    messageIndex: number | undefined;
};

/** Whether the route has this thread open (its chat selected, at its root, `?open`). */
export function isRouteThread(
    route: RouteThread,
    chatId: ChatIdentifier,
    threadRootMessageIndex: number,
): boolean {
    return (
        route.open &&
        chatIdentifiersEqual(route.chatId, chatId) &&
        route.messageIndex === threadRootMessageIndex
    );
}

/**
 * Tells a thread that's being closed from one a link opens. Closing drops the thread's panel at
 * once, but the URL only loses `?open` when the browser's step back arrives, so until then the URL
 * has a thread open with no panel, as a link's does before its thread is opened. A thread whose
 * panel has been shown since the URL opened it is being closed. Opened again there, one on a
 * disappearing message whose time is up closes itself, and so on without end (#11516).
 */
export class ClosingThread {
    #shown: { chatId: ChatIdentifier; rootIndex: number } | undefined;

    /** `panelRoot`: the root of the thread whose panel is shown, if one is. */
    is(route: RouteThread, panelRoot: number | undefined): boolean {
        if (!route.open || route.chatId === undefined || route.messageIndex === undefined) {
            this.#shown = undefined;
        } else if (panelRoot === route.messageIndex) {
            this.#shown = { chatId: route.chatId, rootIndex: panelRoot };
        } else if (panelRoot === undefined && this.#shown !== undefined) {
            return isRouteThread(route, this.#shown.chatId, this.#shown.rootIndex);
        }
        return false;
    }
}
