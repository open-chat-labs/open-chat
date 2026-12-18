import { YearCelebration } from "@src/logic/chit/yearCelebration.svelte";
import { getContext, setContext } from "svelte";

// The app's one YearCelebration (logic/chit), made by AppScreen for the shell's life and handed to
// what's under it: Streak years asks for a year's celebration, and YearCelebrationHost plays it.

const KEY = Symbol("yearCelebration");

/** Makes the app's YearCelebration and hands it to the components under the caller. */
export function provideYearCelebration(): YearCelebration {
    return setContext(KEY, new YearCelebration());
}

/** The app's YearCelebration (AppScreen's). */
export function yearCelebration(): YearCelebration {
    const celebration = getContext<YearCelebration | undefined>(KEY);
    if (celebration === undefined) throw new Error("no YearCelebration: AppScreen provides it");
    return celebration;
}
