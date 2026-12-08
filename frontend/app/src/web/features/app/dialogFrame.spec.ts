import { describe, expect, it } from "vitest";
import {
    dialogFrame,
    PRELOADED_DIALOGS,
    screenMayLoad,
    shouldPreloadChitDialogs,
} from "./dialogFrame";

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

describe("shouldPreloadChitDialogs", () => {
    const ready = { guest: false, chitOff: false, online: true, firstLoadDone: true };

    it("loads them ahead for a signed-in user with CHIT on, once the first load is done", () => {
        expect(shouldPreloadChitDialogs(ready)).toBe(true);
    });

    it("waits for the first route's screens and data", () => {
        expect(shouldPreloadChitDialogs({ ...ready, firstLoadDone: false })).toBe(false);
    });

    it("skips a guest, CHIT turned off and offline", () => {
        expect(shouldPreloadChitDialogs({ ...ready, guest: true })).toBe(false);
        expect(shouldPreloadChitDialogs({ ...ready, chitOff: true })).toBe(false);
        expect(shouldPreloadChitDialogs({ ...ready, online: false })).toBe(false);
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
