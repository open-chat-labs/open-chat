// A swap offer's ask priced from the market (composer + → Swap): the chips a builder offers to fill in
// what's asked for, and how far an ask is from the market rate, so the web's SwapOfferDialog and the
// app's native Swap offer screen price an offer the same way.
import { askText } from './amount';
import { RUN_LENGTHS, type RunLength } from './durations';

/** How long an offer can stay open: the run lengths up to 90 days, the longest an offer can lock its tokens. */
export const SWAP_LENGTHS: readonly RunLength[] = RUN_LENGTHS.filter((l) => l.ms <= 90 * 864e5);

/** The price chips, as [label resource key or literal text, premium over the market rate]. */
export const SWAP_PRICES: readonly (readonly [string, number])[] = [
  ['ui.swapOfferDialog.market', 0],
  ['+2%', 0.02],
  ['+5%', 0.05],
  ['+10%', 0.1],
];

/**
 * What to ask for `offered` (a whole-token amount) at the market rate plus `premium`, as amount-input
 * text in no more decimals than the token asked for has; none without both USD prices.
 */
export function swapAsk(
  offered: number,
  prices: { give: number; get: number },
  premium: number,
  decimals: number,
): string | undefined {
  if (!(prices.give > 0 && prices.get > 0)) return undefined;
  return offered ? askText(((offered * prices.give) / prices.get) * (1 + premium), decimals) : '';
}

/**
 * How far asking `asked` for `offered` (whole-token amounts) is from the market rate, in whole
 * percent (positive above it); none without both amounts and both USD prices.
 */
export function swapVsMarket(
  offered: number,
  asked: number,
  prices: { give: number; get: number },
): number | undefined {
  if (!offered || !asked || !(prices.give > 0 && prices.get > 0)) return undefined;
  return Math.round((asked / ((offered * prices.give) / prices.get) - 1) * 100);
}
