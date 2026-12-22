import type { InterpolationValues, ResourceKey } from "../../utils/i18n";

export type DexId = "icpswap" | "taco";

export type TokenSwapPool = {
    dex: DexId;
    canisterId: string;
    token0: string;
    token1: string;
};

// ICPSwap takes a (swap_canister_id, zero_for_one) pair because each pool is a
// distinct canister with a fixed token0/token1 ordering. TACO routes through a
// single exchange canister that does its own multi-hop / split routing, so it
// needs the exchange canister id plus the separate treasury canister id that
// receives the user's ICRC1 deposit before each swap.
export type ExchangeTokenSwapArgs =
    | { dex: "icpswap"; swapCanisterId: string; zeroForOne: boolean }
    | { dex: "taco"; swapCanisterId: string; treasuryCanisterId: string };

// A swap the user started straight from their own wallet, as their canister recorded it. `completed`
// is whether it was ever marked as completed, which one the user left part way through never is.
// `exchangeArgs` is undefined for a swap made via an exchange no longer supported (Sonic or
// KongSwap), which the user's old canister made itself.
export type RecordedTokenSwap = {
    swapId: bigint;
    started: bigint;
    inputLedger: string;
    outputLedger: string;
    exchangeArgs: ExchangeTokenSwapArgs | undefined;
    completed: boolean;
};

// The outcome of a swap made straight from the user's wallet, where the DEX pulls the input via
// ICRC2 and sends the output back to the wallet. `amountOut` is what the DEX sends to the wallet.
// An error means nothing was swapped, `rateChanged` being whether the DEX refused the swap since
// the rate had moved too far since the quote; each DEX's client says what becomes of the input.
// After an `unconfirmed` error the swap may or may not have gone ahead.
export type DexSwapResult =
    | { kind: "success"; amountOut: bigint }
    | { kind: "error"; error: string; rateChanged: boolean }
    | { kind: "unconfirmed"; error: string };

/**
 * One DEX's answer when asked to quote a swap from the wallet. `amountOut` is what would reach the
 * wallet, after every fee. `unsupported` means the DEX won't make the swap at all, having no pool for
 * the pair or not swapping the input token from the wallet, and `declined` that it won't quote this
 * amount, eg. one too small for its fees or too big for its liquidity.
 */
export type DexQuoteResult =
    | { kind: "quoted"; amountOut: bigint }
    | { kind: "unsupported" }
    | { kind: "declined" };

// A DEX's quote as the user waits for it, `failed` being the DEX not answering
export type DexQuote = { kind: "quoting" } | DexQuoteResult | { kind: "failed" };

/**
 * The best quote for swapping `amountIn` of one token in the user's wallet for another. `amountIn` is
 * what leaves the wallet, fees included, and `amountOut` what reaches it, after every fee.
 * `valueWarning` is set when the quote is worth less than 90% of what goes in, or when either token's
 * dollar price is unknown, and the user has to confirm it before swapping. `values` fill in the
 * messages that describe the quote.
 */
export type SwapQuote = {
    ledgerIn: string;
    ledgerOut: string;
    dex: DexId;
    amountIn: bigint;
    amountOut: bigint;
    valueWarning: "dropped" | "unknown" | undefined;
    values: NonNullable<InterpolationValues>;
};

export type SwapQuoteOutcome =
    | { kind: "quoted"; quote: SwapQuote }
    | { kind: "failed"; message: ResourceKey };

/**
 * How a swap from the wallet went. `cancelled` means the user dismissed the PIN prompt, so nothing was
 * sent. The user can quote again after `rate_changed`, and change the amount after `insufficient_funds`.
 * `pin_failed` means the PIN was refused, so nothing was sent; `pinNumberFailureStore` says how.
 */
export type SwapOutcome =
    | { kind: "swapped"; amountOut: bigint }
    | { kind: "cancelled" }
    | { kind: "rate_changed"; message: ResourceKey }
    | { kind: "insufficient_funds"; message: ResourceKey }
    | { kind: "pin_failed"; message: ResourceKey }
    | { kind: "failed"; message: ResourceKey };
