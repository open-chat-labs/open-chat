export {
    deepLinkedThreadRoot,
    rootChat,
    type RootChat,
    type ThreadRoot,
} from "@src/logic/threads/threadRoot";

/**
 * Whether the right column shows the thread's loading state (#10705): the URL has a thread open,
 * but rightPanelView has nothing to show yet. On a deep link or a reload on `/…/:mi/:tmi` the
 * chat, its community and the thread's root event are still loading, and the thread's panel isn't
 * even asked for until ChatEventList finds the root (the panel is `no_panel` meanwhile); or the
 * root has gone from the chat's events while they're loaded again. The column showed nothing at all
 * then. A link to a root with no thread yet, or to no root at all, ends it (`deepLinkedThreadRoot`).
 */
export function threadLoading(
    threadOpen: boolean,
    panel: { kind: string },
    view: { kind: string },
): boolean {
    return (
        threadOpen &&
        view.kind === "none" &&
        (panel.kind === "message_thread_panel" || panel.kind === "no_panel")
    );
}
