import { i18nKey, type PinNumberFailures } from "@client";
import { expect, test } from "vitest";
import { swapPinMessage } from "./swapPin";

const message = i18nKey("tokenSwap.progress.unknown");
const wrong: PinNumberFailures = { kind: "pin_incorrect", nextRetryAt: 0n };

// #11237 invariant 1
test("a swap refused for a wrong PIN says the PIN was wrong", () => {
    expect(swapPinMessage({ kind: "pin_failed", message }, wrong)?.key).toBe(
        "pinNumber.pinIncorrect",
    );
});

// #11237 invariant 2: the PIN failure may be left over from an earlier send
test("a swap that failed for another reason never blames the PIN", () => {
    expect(swapPinMessage({ kind: "failed", message }, wrong)).toBeUndefined();
    expect(swapPinMessage({ kind: "rate_changed", message }, wrong)).toBeUndefined();
});
