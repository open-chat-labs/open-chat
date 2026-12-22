// The message composer's layout: one row (the + and emoji, the text, mic / Send), or stacked (the text the full width
// on top, a toolbar row under it). 'auto' stacks once the draft needs a second line (it wraps, or has a line break)
// and goes back to one row only once the draft is empty, so editing near the edge never flips it back and forth.

export type ComposerLayout = 'inline' | 'stacked' | 'auto';

/** Whether the composer is stacked, given its layout, whether it's stacked now, the draft, and whether the text box
 *  measures more than one line. */
export function composerStacked(layout: ComposerLayout, stacked: boolean, text: string, multiLine: boolean): boolean {
  if (layout !== 'auto') return layout === 'stacked';
  // sent, cleared or deleted: one row again
  if (text === '') return false;
  // once stacked, it stays (the wider text box fitting the text on one line again doesn't un-stack it)
  return stacked || multiLine || text.includes('\n');
}

/** The text box's one-line height, as far as it's known: the least it has measured while the draft was empty (one
 *  line by definition; a height measured just as the draft emptied, before the box shrank, doesn't stick). */
export function oneLineHeight(known: number | undefined, height: number, empty: boolean): number | undefined {
  if (!empty || height <= 0) return known;
  return known === undefined ? height : Math.min(known, height);
}

/** Whether a text box this tall holds more than one line: 40% or more over one line's height (one line of the 22px
 *  text in its 36px row, two 58px; an emoji image a little taller than the text doesn't count). Without a measured
 *  one-line height, the composer's 36px row. */
export function measuresMultiLine(height: number, oneLine: number | undefined): boolean {
  return height >= (oneLine ?? 36) * 1.4;
}
