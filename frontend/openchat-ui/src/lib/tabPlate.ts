// Where SegmentedTabs' sliding plate sits: the picked tab's box, measured from the bar's inline start (its left edge
// left to right, its right edge right to left). Kept logical, so the plate stays under the same tab when the page's
// direction flips after it was measured (the app sets `dir` from the locale, after the bar may have mounted).

/** The picked tab's box as the browser gives it: `offsetLeft` (physical, from the bar's padding edge) and `offsetWidth`. */
export type TabBox = { offsetLeft: number; offsetWidth: number };

/** The plate's place: its offset from the bar's inline-start padding edge, and its width. */
export type PlatePlace = { start: number; width: number };

/**
 * The plate's place under a tab. `barWidth` is the bar's padding box width (`clientWidth`); `rtl` whether the bar
 * runs right to left. Null for a tab with no width (a hidden bar), which is measured again when it shows.
 */
export function platePlace(tab: TabBox, barWidth: number, rtl: boolean): PlatePlace | null {
  if (!tab.offsetWidth) return null;
  const start = rtl ? barWidth - tab.offsetLeft - tab.offsetWidth : tab.offsetLeft;
  return { start, width: tab.offsetWidth };
}
