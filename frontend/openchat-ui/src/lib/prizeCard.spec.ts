import { expect, test } from 'vitest';
import { prizeOver } from './prizeCard';

// #11517 invariant 2
test("a winner's card says the prize has ended once it's over", () => {
  expect(prizeOver('claimed', '4m')).toBe(false);
  expect(prizeOver('claimed', '')).toBe(true);
});
