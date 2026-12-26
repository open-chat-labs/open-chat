// Achievements just earned (the client's chitEarned), as the old UI's earned popup shows them, for
// the web's and the native tree's toast hosts: only with the popup on (chitPopup) and CHIT on,
// marked seen as they come so they aren't announced again. One toast for each, in turn, with the
// CHIT it paid (the longest streak with the flame). None shows while a dialog is open, as it would
// cover the dialog's buttons and take their clicks (#11393): they wait, and play once it's closed.

import { chitEarnedSummary, subscribe, type ChitEvent, type OpenChat } from "@client";
import { watchDialogs } from "@src/logic/layout/dialogWatch";
import { chitPopup, disableChit } from "@src/stores/settings";

export type AchievementToastItem = {
    /** A new one for each toast, to remount the library's AchievementToast with. */
    key: number;
    /** Text, not the app's key: the toast translates only its own. */
    title: string;
    reward: number;
    icon: "flame" | "trophy";
    /** What the ways to earn pick out for it. */
    highlight: string;
};

export class AchievementToasts {
    #client: Pick<OpenChat, "markAchievementsSeen">;
    #translate: (key: string) => string;
    #made = 0;
    // the ones still to show, the first showing unless they're held back
    #queue = $state<AchievementToastItem[]>([]);
    #waiting = $derived(this.#queue.length > 0);
    // till playBetweenDialogs says no dialog is open
    #held = $state(true);

    constructor(
        client: Pick<OpenChat, "markAchievementsSeen">,
        translate: (key: string) => string,
    ) {
        this.#client = client;
        this.#translate = translate;
    }

    /** The one showing. */
    get current(): AchievementToastItem | undefined {
        return this.#held ? undefined : this.#queue[0];
    }

    /**
     * Holds the toasts back while a dialog is open. One that was playing as it opened goes, and
     * plays again from its start once the dialog has closed. Call it in an effect of its own: it
     * watches the page only while there's a toast to show. `ignore`: watchDialogs'.
     */
    playBetweenDialogs(ignore?: (dialog: Element) => boolean): (() => void) | undefined {
        if (!this.#waiting) return undefined;
        const stop = watchDialogs((open) => (this.#held = open), ignore);
        return () => {
            stop();
            this.#held = true;
        };
    }

    /** Hears what's earned until the returned function is called. */
    listen(): () => void {
        return subscribe("chitEarned", (events) => this.earned(events));
    }

    earned(events: ChitEvent[]): void {
        if (!chitPopup.value || disableChit.value) return;
        // so they aren't announced again, achievements or not
        this.#client.markAchievementsSeen();
        const toasts = chitEarnedSummary(events).achievements.map(
            (a): AchievementToastItem => ({
                key: ++this.#made,
                title: a.kind === "internal" ? this.#translate(`learnToEarn.${a.id}`) : a.name,
                reward: a.amount,
                icon: a.kind === "internal" && a.id === "streak_365" ? "flame" : "trophy",
                highlight: a.kind === "internal" ? a.id : a.name,
            }),
        );
        this.#queue = [...this.#queue, ...toasts];
    }

    /** The one showing is done: the next plays. */
    next(): void {
        this.#queue = this.#queue.slice(1);
    }

    /** None left to show (the ways to earn, opened from one, show them all). */
    clear(): void {
        this.#queue = [];
    }
}
