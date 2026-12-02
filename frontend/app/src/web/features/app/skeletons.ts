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

// Each kind's skeleton is a chunk of its own, loaded as its region asks for it, alongside the
// screen's: they're drawn from the screens' library components (ChatListPanel, the conversation's
// header and composer, ThreadPanel, WalletMain …), which would otherwise all go into the eager web
// chunk (`App`) through RegionScreen, for every user at startup (#10705, the review of #10752). The
// chunks they share with their screens are downloaded once.
const loads: Record<RegionSkeleton["kind"], () => Promise<SkeletonModule>> = {
    chats: () => import("./skeletons/ChatsSkeleton.svelte"),
    conversation: () => import("./skeletons/ConversationRegionSkeleton.svelte"),
    activity: () => import("./skeletons/ActivitySkeleton.svelte"),
    wallet: () => import("./skeletons/WalletPanelSkeleton.svelte"),
    walletMain: () => import("./skeletons/WalletMainSkeleton.svelte"),
    thread: () => import("./skeletons/ThreadRegionSkeleton.svelte"),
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
