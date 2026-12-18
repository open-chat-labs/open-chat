import { streakYears } from "@openchat/ui/src/lib/userBadges";
import type { CelebrationTier } from "@openchat/ui/src/lib/yearCelebration";

// A streak year's celebration over the app, replayed from Streak years: the dialog asks for it and
// closes, and the app's celebration host plays it, so one instance is shared by both for the app
// shell's life (the web's AppScreen makes it and hands it down). It plays only when asked for, as
// the design prototype has it: nothing plays on its own when a year is reached.

/** A year's celebration: which year, and the streak (in days) as it was when it was asked for. */
export type Celebration = { tier: CelebrationTier; streak: number };

/**
 * What asking for a year's celebration came to: it's playing, or it wasn't played because the
 * streak isn't known yet (before the first sync) or hasn't reached that year.
 */
export type ReplayOutcome =
    | { kind: "playing"; celebration: Celebration }
    | { kind: "streak_unknown" }
    | { kind: "not_reached" };

export class YearCelebration {
    #playing = $state<Celebration | undefined>();

    /** The celebration playing, if one is. */
    get playing(): Celebration | undefined {
        return this.#playing;
    }

    /**
     * Plays an earned year's celebration (one at a time: another replaces it). The streak is fixed
     * as it's asked for: the celebration starts again whenever its streak changes.
     */
    replay(tier: CelebrationTier, streak: number | undefined): ReplayOutcome {
        if (streak === undefined) return { kind: "streak_unknown" };
        if (streakYears(streak) < tier) return { kind: "not_reached" };
        const celebration: Celebration = { tier, streak };
        this.#playing = celebration;
        return { kind: "playing", celebration };
    }

    /** The celebration has closed and its last particle has gone. */
    close(): void {
        this.#playing = undefined;
    }
}
