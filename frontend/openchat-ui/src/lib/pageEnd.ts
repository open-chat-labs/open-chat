// A long list rendered a page at a time: its first rows, and the next page as the end of those comes near. Opening a
// list of a thousand people then costs a page of rows, not a thousand, and so does every change to it after.
import type { Attachment } from 'svelte/attachments';

/** A page of rows: more than a screen of them, so the first page fills the list. */
export const PAGE = 40;

/**
 * For an element after the last row rendered, while there are more: `show` is given the next limit as the element
 * comes within a screen or so of view in `root` (its parent, unless given). It takes the limit `at` so that it's made
 * again with each page: an observer reports an element only once while it stays in view.
 */
export function pageEnd(at: number, show: (limit: number) => void, root?: (el: HTMLElement) => Element | null): Attachment<HTMLElement> {
  return (el) => {
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && show(at + PAGE), {
      root: root?.(el) ?? el.parentElement,
      rootMargin: '600px 0px',
    });
    io.observe(el);
    return () => io.disconnect();
  };
}
