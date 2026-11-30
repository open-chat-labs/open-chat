// The left column's width (#10668): the user drags its edge (or moves it from the keyboard) between
// a minimum and a maximum, and the width is kept in this browser. Until they do, it's the shell's
// own default (Shell's CSS: 350px, and from a 1200px shell 30% of its width, up to 550px).
// The middle column always keeps room for itself: the island's minimum (825px) less the default
// left column's 350px, as the narrowest shell has always had it.

export const LEFT_PANEL = {
    min: 280,
    max: 480,
    // the middle column's least width beside it
    middleMin: 475,
    // one arrow key's move
    step: 16,
} as const;

export type LeftPanelLimits = { min: number; max: number };

/** The default width for a shell this wide (content box), as Shell's CSS draws it. */
export function defaultLeftWidth(shellWidth: number): number {
    if (shellWidth < 1200) return 350;
    return Math.min(550, Math.max(350, shellWidth * 0.3));
}

/**
 * How narrow and how wide the column may be in an island (left and middle columns) this wide. The
 * maximum stretches to the default where that's wider (a wide shell's default is up to 550px), so
 * the default is always a width the user could have dragged to; and it's never so wide the middle
 * gets less than its minimum, nor below the minimum width.
 */
export function leftPanelLimits(islandWidth: number, defaultWidth: number): LeftPanelLimits {
    const max = Math.max(LEFT_PANEL.max, defaultWidth);
    const room = islandWidth - LEFT_PANEL.middleMin;
    return { min: LEFT_PANEL.min, max: Math.max(LEFT_PANEL.min, Math.min(max, room)) };
}

export function clampLeftWidth(width: number, limits: LeftPanelLimits): number {
    return Math.round(Math.min(limits.max, Math.max(limits.min, width)));
}

/**
 * The width a key on the handle moves the column to, or undefined for a key that doesn't move it.
 * ← → move the edge by a step that way (the column's on the right in a right-to-left page, so its
 * edge moving left makes it wider there); Home and End go to the minimum and the maximum.
 */
export function keyedLeftWidth(
    key: string,
    width: number,
    limits: LeftPanelLimits,
    rtl: boolean,
): number | undefined {
    const wider = rtl ? "ArrowLeft" : "ArrowRight";
    const narrower = rtl ? "ArrowRight" : "ArrowLeft";
    switch (key) {
        case wider:
            return clampLeftWidth(width + LEFT_PANEL.step, limits);
        case narrower:
            return clampLeftWidth(width - LEFT_PANEL.step, limits);
        case "Home":
            return limits.min;
        case "End":
            return limits.max;
        default:
            return undefined;
    }
}

/** The width a drag that started at `startWidth`, pointer at `startX`, has reached at `x`. */
export function draggedLeftWidth(
    startWidth: number,
    startX: number,
    x: number,
    limits: LeftPanelLimits,
    rtl: boolean,
): number {
    const moved = rtl ? startX - x : x - startX;
    return clampLeftWidth(startWidth + moved, limits);
}

// What's kept: the width the user set, in px. Anything else (nothing kept, a value from elsewhere)
// is no width: the default.
export function parseLeftWidth(stored: string | null | undefined): number | undefined {
    if (stored == null || !/^\d{2,4}$/.test(stored)) return undefined;
    return Number(stored);
}

type WidthStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The kept width, if any. Storage that can't be read (blocked, a private window) keeps none. */
export function readLeftWidth(storage: () => WidthStorage, key: string): number | undefined {
    try {
        return parseLeftWidth(storage().getItem(key));
    } catch {
        return undefined;
    }
}

/** Keeps a width, or forgets it (back to the default). Storage that can't be written keeps none. */
export function writeLeftWidth(
    storage: () => WidthStorage,
    key: string,
    width: number | undefined,
): void {
    try {
        if (width === undefined) storage().removeItem(key);
        else storage().setItem(key, String(Math.round(width)));
    } catch {
        // not kept: it lasts as long as the page
    }
}
