import type { PinNumberFailures, ResourceKey } from "@shared";
import { i18nKey } from "@src/i18n/i18n";
import { describe, expect, test } from "vitest";
import { swapFailureReason } from "./swapPin";

const swapError: ResourceKey = i18nKey("tokenSwap.progress.error");
const wrongPin = (): PinNumberFailures => ({ kind: "pin_incorrect", nextRetryAt: 0n });

describe("#11216 invariant 2: a wrong PIN on a swap is reported as a wrong PIN", () => {
    test("a PIN refused during the swap is the reason, not the swap's own error", () => {
        expect(swapFailureReason(swapError, undefined, wrongPin())?.key).toBe(
            "pinNumber.pinIncorrect",
        );
        // wrong again: a new failure, though it reads the same as the last
        expect(swapFailureReason(swapError, wrongPin(), wrongPin())?.key).toBe(
            "pinNumber.pinIncorrect",
        );
    });

    test("an earlier transfer's wrong PIN isn't why this swap failed", () => {
        const earlier = wrongPin();
        expect(swapFailureReason(swapError, earlier, earlier)).toBe(swapError);
        expect(swapFailureReason(swapError, undefined, undefined)).toBe(swapError);
    });
});
