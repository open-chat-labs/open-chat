// A reaction chip's popover (ReactionChips): the emoji large, who reacted and what with. It's placed on the page
// (`position: fixed`), above the chip, under it where above would leave the viewport, and always inside the viewport.

/** The popover's gap from its chip. */
export const REACTION_POPOVER_GAP = 8;

/** The least room kept between the popover and the viewport's edges. */
export const REACTION_POPOVER_MARGIN = 8;

type Box = { left: number; right: number; top: number; bottom: number };
type Size = { width: number; height: number };

/**
 * Where the popover goes for a chip at `anchor`: its start edge at the chip's (its end edge, `mirror`ed), above it
 * unless that would leave the viewport, then under it; moved back inside the viewport wherever it would cross an edge.
 */
export function reactionPopoverPlace(anchor: Box, size: Size, viewport: Size, mirror = false): { left: number; top: number } {
  const m = REACTION_POPOVER_MARGIN;
  const left = clamp(mirror ? anchor.right - size.width : anchor.left, m, viewport.width - size.width - m);
  const above = anchor.top - REACTION_POPOVER_GAP - size.height;
  const top = above >= m ? above : clamp(anchor.bottom + REACTION_POPOVER_GAP, m, viewport.height - size.height - m);
  return { left, top };
}

// at least `min`, and at most `max` while that's no less than `min` (a popover wider than the viewport keeps its start)
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
