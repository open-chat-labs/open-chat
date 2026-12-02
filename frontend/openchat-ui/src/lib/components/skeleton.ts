/**
 * How long a list's loading skeleton stays invisible before it fades in (Skeleton's `delay`), so a load that finishes
 * sooner (from the cache, or a quick reply) never shows it.
 */
export const SKELETON_DELAY_MS = 300;

/** The custom properties a host sets to carry on a wait already under way (Skeleton, ThreadPanel). */
const WAIT_PROPERTIES = ['--skeleton-delay-from', '--skeleton-fade'];

/**
 * An attachment for a skeleton's root: it keeps the wait it was mounted with, so a host that
 * clears or changes `--skeleton-delay-from` / `--skeleton-fade` later (its carry over) changes
 * them only for skeletons mounted after, rather than restarting one already fading in (it went
 * back to invisible). None set: it keeps that (`initial`, the property's absence), too.
 */
export function pinSkeletonWait(el: HTMLElement): void {
  const style = getComputedStyle(el);
  for (const property of WAIT_PROPERTIES) {
    const value = style.getPropertyValue(property).trim();
    el.style.setProperty(property, value === '' ? 'initial' : value);
  }
}
