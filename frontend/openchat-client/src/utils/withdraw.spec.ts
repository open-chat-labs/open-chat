import { ErrorCode } from "@shared";
import { withdrawFailed, withdrawResult } from "./withdraw";

// #11422 invariant 1
describe("a withdrawal's refusal", () => {
    test.each([ErrorCode.PinRequired, ErrorCode.PinIncorrect, ErrorCode.TooManyFailedPinAttempts])(
        "for its PIN says so (code %s)",
        (code) => {
            expect(withdrawResult({ kind: "error", code, message: "0" }, "ICP")).toEqual({
                kind: "pin_failed",
            });
        },
    );

    test("for anything else never blames the PIN", () => {
        const failed = withdrawFailed("ICP");
        const code = ErrorCode.InsufficientFunds;
        expect(withdrawResult({ kind: "error", code, message: undefined }, "ICP")).toEqual(failed);
        expect(withdrawResult({ kind: "offline" }, "ICP")).toEqual(failed);
    });
});
