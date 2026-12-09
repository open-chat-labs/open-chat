import { describe, expect, test } from "vitest";
import { channelNameProblems, channelNamesValid, newCommunityOffer } from "./newCommunity.adapter";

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

describe("Create community's channels", () => {
    // #10375 invariant 11: the backend's default_channels_valid
    test("invariant 11: names are 3 to 40 characters once trimmed, and no two the same ignoring case", () => {
        expect(
            channelNameProblems(["General", "  ab  ", "x".repeat(41), "general ", "Books"]),
        ).toEqual([undefined, "length", "length", "duplicate", undefined]);
        expect(channelNamesValid([" abc ", "x".repeat(40)])).toBe(true);
    });

    test("invariant 11: a community needs at least one channel", () => {
        expect(channelNamesValid([])).toBe(false);
        expect(channelNamesValid(["General", "general"])).toBe(false);
    });
});
