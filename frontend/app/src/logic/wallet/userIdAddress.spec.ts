import { expect, test } from "vitest";
import { userIdAddressRefusal } from "./userIdAddress";

// #11237 invariant 6
test("a user's id is refused as a send address with what to do instead, other addresses aren't", () => {
    const isUserId = (address: string) => address === "user-id";
    expect(userIdAddressRefusal("user-id", isUserId)?.key).toBe("cryptoAccount.sendToUserId");
    expect(userIdAddressRefusal("their-wallet", isUserId)).toBeUndefined();
});
