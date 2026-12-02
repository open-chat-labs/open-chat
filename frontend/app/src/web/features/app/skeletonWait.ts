import { SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";

/** The fade the library's skeletons come in with (Skeleton's `skeleton-in`). */
const FADE_MS = 220;

/**
 * The style that carries a region's wait over to what takes its place (#10705): a skeleton
 * waits SKELETON_DELAY_MS from when it mounts, so one that replaces another (the region's first
 * frame, its skeleton module, the screen with its own skeleton) would go blank and wait again.
 * With the time the region has been waiting already, the next one waits only for what's left of
 * the delay, and once it's over shows at once (no fade), as the one before it was showing. Read
 * by the library's Skeleton and ThreadPanel (`--skeleton-delay-from`, `--skeleton-fade`).
 */
/** How long a screen that came after a wait carries it on, for its own first skeleton. */
export const CARRY_MS = 1500;

/** Below this, a screen was there as its region came (loaded before): nothing was waited. */
const WAITED_MIN_MS = 50;

/**
 * What a region's screen carries as it arrives (RegionScreen): the wait's style if its region
 * waited for it, else nothing, which also clears whatever an earlier screen of the column carried
 * (a kind left within its CARRY_MS for one already loaded mustn't keep a zero delay for good).
 */
export function carriedWait(waitedMs: number): string {
    return waitedMs < WAITED_MIN_MS ? "" : skeletonWaitStyle(waitedMs);
}

export function skeletonWaitStyle(waitedMs: number): string {
    const left = Math.max(0, Math.round(SKELETON_DELAY_MS - waitedMs));
    const fade = left === 0 ? 1 : FADE_MS;
    return `--skeleton-delay-from: ${left}ms; --skeleton-fade: ${fade}ms`;
}
