import { getContext, setContext } from "svelte";
import type { LocalScreen } from "../router/locations";

// Pushing a screen with no URL over the one showing (ScreenContext.push), for a component deep in a
// screen that isn't handed the screen's context: a join's sheet, under the conversation's composer.

type PushScreen = (screen: LocalScreen) => void;

const KEY = "native.pushScreen";

/** The shell's, for everything under it. */
export function providePushScreen(push: PushScreen): void {
    setContext<PushScreen>(KEY, push);
}

export function usePushScreen(): PushScreen {
    return getContext<PushScreen>(KEY);
}
