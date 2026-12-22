// A prize's claim restrictions that take a value, and the values a prize builder offers for them, so
// the web's PrizeBuilderDialog and the app's native Prize screen offer the same. CHIT's are the
// app's bands (10k to 1m); a streak and an account age are in days.
export type PrizeGatePick = 'chit' | 'streak' | 'age';

export const PRIZE_GATE_OPTIONS: Record<PrizeGatePick, readonly number[]> = {
  streak: [3, 7, 14, 30, 100, 365],
  chit: [10000, 25000, 50000, 100000, 250000, 500000, 1000000],
  age: [7, 30, 90, 180, 365],
};
