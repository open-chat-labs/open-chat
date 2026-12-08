import { describe, expect, it } from "vitest";
import { dialogFrame, PRELOADED_DIALOGS } from "./dialogFrame";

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

    it("loads ahead the framed dialogs whose frame is only a shell", () => {
        expect(PRELOADED_DIALOGS).toEqual(["chit", "claim_history"]);
        for (const kind of PRELOADED_DIALOGS) expect(dialogFrame(kind)).toBe(kind);
    });
});
