import { describe, expect, test } from "vitest";
import {
    channelNameProblems,
    channelNamesValid,
    channelsToCreate,
    newCommunityOffer,
    offersFirstCommunity,
} from "./newCommunity.adapter";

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

describe("Create community's channels", () => {
    // #10375 invariant 11: the backend's default_channels_valid
    test("invariant 11: names are 3 to 40 characters once trimmed, and no two the same ignoring case", () => {
        expect(
            channelNameProblems(["General", "  ab  ", "x".repeat(41), "general ", "Books"]),
        ).toEqual([undefined, "length", "length", "duplicate", undefined]);
        expect(channelNamesValid([" abc ", "x".repeat(40)])).toBe(true);
    });

    // the backend counts characters (code points), not UTF-16 units: an emoji is one
    test("invariant 11: a name's length is its characters, as the backend counts them", () => {
        expect(channelNameProblems(["🎮🎮", "🎮🎮🎮", "🎮".repeat(41)])).toEqual([
            "length",
            undefined,
            "length",
        ]);
    });

    test("invariant 11: a community needs at least one channel", () => {
        expect(channelNamesValid([])).toBe(false);
        expect(channelNamesValid(["General", "general"])).toBe(false);
    });

    // what Create sends: the names trimmed, as they're checked, or nothing while one is refused
    test("invariant 11: Create sends the names trimmed, and none while one would be refused", () => {
        expect(channelsToCreate([" General ", "Book club "])).toEqual(["General", "Book club"]);
        expect(channelsToCreate([`${"x".repeat(40)} `])).toEqual(["x".repeat(40)]);
        expect(channelsToCreate(["General", "ab"])).toBeUndefined();
        expect(channelsToCreate(["General", "general "])).toBeUndefined();
        expect(channelsToCreate([])).toBeUndefined();
    });
});
