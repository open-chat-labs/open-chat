import { describe, expect, test } from 'vitest';
import { swapAsk } from './swapOffer';

// N9 invariant 2 (#10376): a price chip never fills in more decimals than the token asked for has,
// so what's asked is what's shown (the web's dialog and the native screen)
describe("a swap offer's ask from the market", () => {
  test('has no more decimals than the token asked for', () => {
    // 1 of a $3 token for a $7 one at market is 0.428571…
    expect(swapAsk(1, { give: 3, get: 7 }, 0, 2)).toBe('0.43');
    expect(swapAsk(1, { give: 3, get: 7 }, 0.1, 0)).toBe('0');
    expect(swapAsk(1, { give: 3, get: 7 }, 0, 6)?.split('.')[1]?.length ?? 0).toBeLessThanOrEqual(6);
  });

  test('is left alone without both prices', () => {
    expect(swapAsk(1, { give: 0, get: 7 }, 0, 2)).toBeUndefined();
  });
});
