import { describe, expect, it } from "vitest";
import { dialogFrame, screenMayLoad } from "./dialogFrame";

describe("dialogFrame", () => {
    it("frames the dialogs whose screens have a loading state of their own", () => {
        expect(dialogFrame("chit")).toBe("chit");
        expect(dialogFrame("claim_history")).toBe("claim_history");
        expect(dialogFrame("puzzle")).toBe("puzzle");
        expect(dialogFrame("puzzle_share")).toBe("puzzle_share");
    });

    it("leaves the others to the spinner", () => {
        expect(dialogFrame("profile")).toBeUndefined();
        expect(dialogFrame("leaderboard")).toBeUndefined();
        expect(dialogFrame("user")).toBeUndefined();
    });
});

describe("screenMayLoad", () => {
    it("holds a CHIT dialog's screen back till its frame's library dialog is in", () => {
        expect(screenMayLoad("loading")).toBe(false);
        expect(screenMayLoad("ready")).toBe(true);
    });

    it("loads the other dialogs' screens at once", () => {
        expect(screenMayLoad("none")).toBe(true);
    });
});
