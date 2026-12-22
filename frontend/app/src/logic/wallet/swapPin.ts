import type { PinNumberFailures, ResourceKey, SwapOutcome } from "@client";
import { pinNumberErrorMessage } from "@src/stores/pinNumber";

/**
 * What to say of a swap refused for its PIN: that it was wrong, or that the attempts have run out
 * and for how long. Undefined for a swap that went any other way, whatever PIN failure is left over
 * from something else (`failure` is `pinNumberFailureStore`'s).
 */
export function swapPinMessage(
    outcome: SwapOutcome | undefined,
    failure: PinNumberFailures | undefined,
): ResourceKey | undefined {
    return outcome?.kind === "pin_failed" ? pinNumberErrorMessage(failure) : undefined;
}
