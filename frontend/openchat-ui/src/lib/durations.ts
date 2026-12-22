// Duration ids ('12 hours', '1 week' …): the stable English values TimedToggle reports (shown through the i18n's
// durationText), and their lengths. One home for both, so the web's pickers and the app's native screens offer the
// same lengths and read them the same way.

/** The lengths a chat's disappearing messages can be set to: TimedToggle's own list when it's given no `options`. */
export const DISAPPEARING_DURATIONS: readonly string[] = ['5 minutes', '15 minutes', '1 hour', '8 hours', '12 hours', '1 day', '1 week', '30 days'];

/**
 * How many columns a picker lays `count` choices out in: `columns` when the host gives one, else 4 when the count
 * divides by 4 (the 8 lengths above: 4 × 2), else 3 (6 lengths: 3 × 2).
 */
export function durationColumns(count: number, columns?: number): number {
  if (columns !== undefined && Number.isInteger(columns) && columns > 0) return columns;
  return count > 0 && count % 4 === 0 ? 4 : 3;
}

/** The units a poll's, prize's or swap offer's length is picked in, as its picker's first row. */
export const RUN_UNITS = ['minute', 'hour', 'day'] as const;
export type RunUnit = (typeof RUN_UNITS)[number];

/** A length a poll, prize or swap offer can run for. `id` is a duration id (durationText shows it). */
export interface RunLength {
  id: string;
  count: number;
  unit: RunUnit;
  ms: number;
}

const RUN_COUNTS: Record<RunUnit, readonly number[]> = {
  minute: [1, 5, 15, 30, 45],
  hour: [1, 2, 6, 12, 18],
  day: [1, 3, 7, 30, 90, 365],
};

// months count as 30 days, years as 365
const UNIT_MS: Record<string, number> = { minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 };

/** A duration id in milliseconds; 0 for one that isn't a duration ('Always'). */
export function durationMs(id: string): number {
  const m = id.match(/^(\d+) (minute|hour|day|week|month|year)s?$/);
  return m ? Number(m[1]) * UNIT_MS[m[2]] : 0;
}

/** The lengths a poll or a prize can run for, shortest first. The builders hold one as its index here. */
export const RUN_LENGTHS: readonly RunLength[] = RUN_UNITS.flatMap((unit) =>
  RUN_COUNTS[unit].map((count) => {
    const id = `${count} ${unit}${count === 1 ? '' : 's'}`;
    return { id, count, unit, ms: durationMs(id) };
  }),
);

/** The index in `lengths` of the one nearest `ms`. */
export function runLengthIndex(ms: number, lengths: readonly RunLength[] = RUN_LENGTHS): number {
  return lengths.reduce((best, l, i) => (Math.abs(l.ms - ms) < Math.abs(lengths[best].ms - ms) ? i : best), 0);
}

/** The length a new poll, prize or offer starts on (1 day). */
export const RUN_LENGTH_DEFAULT = runLengthIndex(864e5);

/** The index picked when `unit` is: the unit's shortest length, or the one already picked if it's in that unit. */
export function pickRunUnit(picked: number, unit: RunUnit, lengths: readonly RunLength[] = RUN_LENGTHS): number {
  return lengths[picked].unit === unit ? picked : lengths.findIndex((l) => l.unit === unit);
}
