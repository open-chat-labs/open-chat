import type { Component } from "svelte";
import { LazyModule } from "../../lazyModule.svelte";
import type { RegionSkeleton } from "./regionSkeleton";

/** What a region skeleton's module draws from (RegionSkeleton passes them all on). */
export type SkeletonProps = {
    skeleton: RegionSkeleton;
    /** A thread's Back / Close and Esc, where the column can close it already (DetailsColumn). */
    onClose?: () => void;
    /** A thread's chat's name, where it's known already. */
    chatName?: string;
};

type SkeletonModule = { default: Component<SkeletonProps> };

// Each kind's skeleton is loaded as its region asks for it, alongside the screen's: they're drawn
// from the screens' library components (ChatListPanel, the conversation's header and composer,
// ThreadPanel, WalletMain …), which would otherwise all go into the eager web chunk (`App`) through
// RegionScreen, for every user at startup (#10705, the review of #10752). The ones a signed-in
// user's first page draws come with its preloads (`STARTS` in rollup.extras.mjs), and the rest are
// chunks of their own. What they share with their screens is downloaded once.
const loads: Record<RegionSkeleton["kind"], () => Promise<SkeletonModule>> = {
    chats: () => import("./skeletons/ChatsSkeleton.svelte"),
    conversation: () => import("./skeletons/ConversationRegionSkeleton.svelte"),
    activity: () => import("./skeletons/ActivitySkeleton.svelte"),
    wallet: () => import("./skeletons/WalletPanelSkeleton.svelte"),
    walletMain: () => import("./skeletons/WalletMainSkeleton.svelte"),
    thread: () => import("./skeletons/ThreadRegionSkeleton.svelte"),
    groupPanel: () => import("./skeletons/GroupPanelSkeleton.svelte"),
    dmPanel: () => import("./skeletons/DmPanelSkeleton.svelte"),
};

const loaders = new Map<RegionSkeleton["kind"], LazyModule<SkeletonModule>>();

/** The loader for a kind's skeleton, kept for the session. */
export function skeletonLoader(kind: RegionSkeleton["kind"]): LazyModule<SkeletonModule> {
    let loader = loaders.get(kind);
    if (loader === undefined) {
        loader = new LazyModule(loads[kind]);
        loaders.set(kind, loader);
    }
    return loader;
}

/** The kinds nearly every start shows: the chat list, a conversation, its thread. */
export const PRELOADED_SKELETONS: RegionSkeleton["kind"][] = ["chats", "conversation", "thread"];

/**
 * Starts loading the common skeletons as the app starts, ahead of any region asking, so they're
 * normally in by the time one is needed. The others (activity, the wallet's, whose page carries
 * the wallet's flows) load as their region asks; RegionFrame's plain shapes cover the wait
 * meanwhile. Preloading those too only competed with the shell's own download on a slow network.
 */
export function preloadSkeletons(): void {
    for (const kind of PRELOADED_SKELETONS) skeletonLoader(kind).prefetch();
}
