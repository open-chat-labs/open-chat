import { describe, expect, test } from "vitest";
import { channelNameProblems, channelNamesValid, channelsToCreate } from "./channelNames";

describe("Create community's channels", () => {
    // #10375 invariant 11, and v3 desktop's dialog's check (#11235): the backend's default_channels_valid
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
