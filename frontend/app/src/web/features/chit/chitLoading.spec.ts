import { describe, expect, it } from "vitest";
import { chitView } from "./chitLoading";

describe("chitView", () => {
    it("shows the CHIT once the first sync has it, online or not", () => {
        expect(chitView(true, false)).toBe("ready");
        expect(chitView(true, true)).toBe("ready");
    });

    it("loads till then", () => {
        expect(chitView(false, false)).toBe("loading");
    });

    it("says it's offline, rather than loading for ever, while offline before the first sync", () => {
        expect(chitView(false, true)).toBe("offline");
    });
});
