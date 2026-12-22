import { describe, expect, test } from "vitest";
import { newCommunityOffer, offersFirstCommunity } from "./newCommunity.adapter";

describe("Create community", () => {
    // #10375 invariant 6
    test("invariant 6: only a Diamond member gets the steps; anyone else gets the upsell", () => {
        expect(newCommunityOffer(true, false)).toBe("create");
        expect(newCommunityOffer(false, false)).toBe("upsell");
    });

    // epic #10363 invariant 6, with the store flag on
    test("a store build's upsell never offers a Diamond purchase", () => {
        expect(newCommunityOffer(false, true)).toBe("upsell_without_purchase");
        expect(newCommunityOffer(true, true)).toBe("create");
    });
});

describe("Create community from Explore", () => {
    // #11215
    test("invariant: someone signed in who is in no community is offered it, and nobody else", () => {
        const inNone = { signedIn: true, loaded: true, communities: 0 };
        expect(offersFirstCommunity(inNone)).toBe(true);
        expect(offersFirstCommunity({ ...inNone, communities: 1 })).toBe(false);
        expect(offersFirstCommunity({ ...inNone, signedIn: false })).toBe(false);
        expect(offersFirstCommunity({ ...inNone, loaded: false })).toBe(false);
    });
});
