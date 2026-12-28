/**
 * The gates the user says they meet (`confirmed`, by key), after pressing one: each is its own, so
 * confirming one says nothing of another. An "any" gate takes one way in, so there the one pressed
 * replaces any other.
 */
export function toggleConfirmed<T>(confirmed: readonly T[], key: T, any: boolean): T[] {
  if (confirmed.includes(key)) return confirmed.filter((k) => k !== key);
  return any ? [key] : [...confirmed, key];
}
