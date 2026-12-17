import type { CelebrationTier } from "@openchat/ui/src/lib/yearCelebration";

// The streak year being celebrated over the app (YearCelebrationHost), if any: Streak years'
// Replay closes that dialog and plays its year here, so it outlives the dialog that started it.
// Shown only when asked for, as the design prototype does: nothing plays on its own when a year is
// reached.

/** A year's celebration: which year, and the streak (in days) as it was when it was asked for. */
export type Celebration = { tier: CelebrationTier; streak: number };

const state = $state<{ playing: Celebration | undefined }>({ playing: undefined });

/** The celebration playing, if one is. */
export function celebration(): Celebration | undefined {
    return state.playing;
}

/**
 * Plays a year's celebration over the app (one at a time: another replaces it). The streak is
 * fixed as it's asked for: the celebration starts again whenever its streak changes.
 */
export function celebrateYear(tier: CelebrationTier, streak: number): void {
    state.playing = { tier, streak };
}

/** The celebration has closed and its last particle has gone. */
export function celebrationEnded(): void {
    state.playing = undefined;
}
