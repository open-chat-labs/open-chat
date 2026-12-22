// The width a scroller's scrollbar takes, as `--scrollbar-gutter` on the scroller (a length), so its CSS can put the
// bar in the space beside the content rather than in the content's width: 0 with overlay scrollbars (macOS's "when
// scrolling", phones), the bar's width with classic ones (11px for Chrome's thin bar, 8px for Safari's). CSS alone
// can't tell the two apart, and the width differs by browser. With `scrollbar-gutter: stable` the space is there
// whether or not the content overflows; Safari keeps none for a styled bar until the content overflows, so the width
// is measured again then.
//
// A ResizeObserver on the scroller does the measuring: its content box narrows as a bar appears (Safari's, or a
// mouse plugged in switching overlay bars to classic) and on a resize, and that's all. It reads the layout the
// observer has just worked out, and writes the property only when the width changes, so the padding it drives
// settles at once. For a scroller with no side borders (offsetWidth - clientWidth would count them).

export const SCROLLBAR_GUTTER_VAR = '--scrollbar-gutter';

/** A Svelte attachment: keeps `--scrollbar-gutter` on `el` at its scrollbar's width. */
export function scrollbarGutter(el: HTMLElement): () => void {
  let width = -1;
  const ro = new ResizeObserver(() => {
    const w = el.offsetWidth - el.clientWidth;
    if (w === width) return;
    width = w;
    el.style.setProperty(SCROLLBAR_GUTTER_VAR, `${w}px`);
  });
  ro.observe(el);
  return () => ro.disconnect();
}
