import { describe, expect, it } from "vitest";
import { skeletonBlockSize } from "./skeletonBlock";

describe("skeletonBlockSize", () => {
    it("draws a line as a text line's bar across the width", () => {
        expect(skeletonBlockSize("line", undefined, undefined)).toEqual({
            width: "100%",
            height: "11px",
        });
        expect(skeletonBlockSize("line", "140px", "9px")).toEqual({
            width: "140px",
            height: "9px",
        });
    });

    it("keeps a circle round from whichever side is given", () => {
        expect(skeletonBlockSize("circle", "132px", undefined)).toEqual({
            width: "132px",
            height: "132px",
        });
        expect(skeletonBlockSize("circle", undefined, "24px")).toEqual({
            width: "24px",
            height: "24px",
        });
        expect(skeletonBlockSize("circle", undefined, undefined)).toEqual({
            width: "40px",
            height: "40px",
        });
    });

    it("draws a block as a card across the width", () => {
        expect(skeletonBlockSize("block", undefined, undefined)).toEqual({
            width: "100%",
            height: "64px",
        });
        expect(skeletonBlockSize("block", "40px", "24px")).toEqual({
            width: "40px",
            height: "24px",
        });
    });
});
