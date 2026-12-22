import type { PinNumberFailures, ResourceKey } from "@shared";
import { pinNumberErrorMessage } from "@src/stores/pinNumber";

/**
 * Why a swap from the wallet failed (#9128). The client answers a refused PIN like any other failed
 * swap (`swapResult`) and records why in `pinNumberFailureStore`, so a PIN failure recorded since
 * the swap started is the reason; one from an earlier transfer isn't.
 */
export function swapFailureReason(
    message: ResourceKey | undefined,
    pinFailureBefore: PinNumberFailures | undefined,
    pinFailureNow: PinNumberFailures | undefined,
): ResourceKey | undefined {
    if (pinFailureNow === undefined || pinFailureNow === pinFailureBefore) return message;
    return pinNumberErrorMessage(pinFailureNow) ?? message;
}
