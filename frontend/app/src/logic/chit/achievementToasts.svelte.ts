// Achievements just earned (the client's chitEarned), as the old UI's earned popup shows them, for
// the web's and the native tree's toast hosts: only with the popup on (chitPopup) and CHIT on,
// marked seen as they come so they aren't announced again. One toast for each, in turn, with the
// CHIT it paid (the longest streak with the flame).

import { chitEarnedSummary, subscribe, type ChitEvent, type OpenChat } from "@client";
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
    // the ones still to show, the first showing
    #queue = $state<AchievementToastItem[]>([]);

    constructor(
        client: Pick<OpenChat, "markAchievementsSeen">,
        translate: (key: string) => string,
    ) {
        this.#client = client;
        this.#translate = translate;
    }

    /** The one showing. */
    get current(): AchievementToastItem | undefined {
        return this.#queue[0];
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
