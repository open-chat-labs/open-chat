import type { FontScale } from "@client";
import { textScaleOf } from "@src/logic/profile/appearance";

// The web tree's text scale: the font size setting's, a little smaller in a window narrower than
// FULL_SIZE_FROM. The design was drawn on a 3440px-wide screen; on a laptop at its normal scaling
// (1440–1512px) it read a size too large, so there the text is 5% smaller (the user, 2026-12-15).
// It's the platform's part of textScaleOf, which keeps the result in its range, so the smallest
// setting stays as small as it was. Widths and spacing stay as they are: only the --text-*
// sizes (and text-size()) follow it, and the tooltip, which reads the same --text-scale.

/** The window's width (CSS px, a media query's) from which text is its full size. */
export const FULL_SIZE_FROM = 1680;

/** The text's factor in a window narrower than FULL_SIZE_FROM. */
export const NARROW_TEXT_FACTOR = 0.95;

/** The media query that matches a window wide enough for text at its full size. */
export const FULL_SIZE_QUERY = `(min-width: ${FULL_SIZE_FROM}px)`;

/** The --text-scale for the font size setting, in a window that's `fullSize` or narrower. */
export function webTextScale(stored: FontScale, fullSize: boolean): number {
    return textScaleOf(stored, fullSize ? 1 : NARROW_TEXT_FACTOR);
}
