/** How long a dialog waits, as it comes in, before its first field takes the focus. */
export const OPEN_FOCUS_MS = 60;

/**
 * Focuses a dialog's first field just after it opens, unless one of the dialog's fields already has
 * the focus: what's typed there would land in the first one (#11084). For onMount: returns its cleanup.
 */
export function openFocus(field: () => HTMLElement | null | undefined): () => void {
  const timer = setTimeout(() => {
    const el = field();
    const active = document.activeElement;
    const filling = active?.matches('input, textarea') && el?.closest('[role="dialog"]')?.contains(active);
    if (!filling) el?.focus();
  }, OPEN_FOCUS_MS);
  return () => clearTimeout(timer);
}
