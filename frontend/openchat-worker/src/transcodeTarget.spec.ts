import { describe, expect, test } from "vitest";
import { fitTo } from "./transcodeTarget";

describe("fitTo", () => {
    // Invariant: a transcode target never has an odd side. Chrome's H.264 encoder refuses one, the
    // clip then goes up untranscoded and a big one fails the size cap.
    test("a clip that would scale to an odd width gets an even one", () => {
        // a Mac screen recording: 3558 x 2166 scales to 1182.7 x 720
        expect(fitTo(3558, 2166)).toEqual({ width: 1182, height: 720 });
        // portrait, and a clip under 720p with odd sides of its own
        expect(fitTo(2166, 3558)).toEqual({ width: 720, height: 1182 });
        const small = fitTo(853, 479);
        expect([small.width % 2, small.height % 2]).toEqual([0, 0]);
    });

    // Invariant: a transcode target fits inside 720p, and a clip already inside it is not resized.
    test("a clip is scaled down to 720p, and one already inside it keeps its size", () => {
        expect(fitTo(3840, 2160)).toEqual({ width: 1280, height: 720 });
        expect(fitTo(1080, 1920)).toEqual({ width: 720, height: 1280 });
        expect(fitTo(640, 360)).toEqual({ width: 640, height: 360 });
    });
});
