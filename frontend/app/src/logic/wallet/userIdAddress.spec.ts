import { describe, expect, test } from "vitest";
import { userIdAddressRefusal } from "./userIdAddress";

const isUserId = (a: string) => a === "user-id";

describe("#11216 invariant 7: sending to an OpenChat user id says why it's refused", () => {
    test("a user id is refused with the reason, however it was pasted", () => {
        expect(userIdAddressRefusal("user-id", isUserId)?.key).toBe("cryptoAccount.sendToUserId");
        expect(userIdAddressRefusal(" user-id\n", isUserId)?.key).toBe(
            "cryptoAccount.sendToUserId",
        );
    });

    test("any other address isn't", () => {
        expect(userIdAddressRefusal("a-wallet", isUserId)).toBeUndefined();
        expect(userIdAddressRefusal("", isUserId)).toBeUndefined();
    });
});
