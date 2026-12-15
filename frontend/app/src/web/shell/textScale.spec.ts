import { FULL_SIZE_QUERY, webTextScale } from "./textScale";

describe("the web tree's text scale", () => {
    test("is the font size setting's from 1680px", () => {
        expect(FULL_SIZE_QUERY).toBe("(min-width: 1680px)");
        expect(webTextScale(2, true)).toBe(1);
        expect(webTextScale(1, true)).toBe(0.875);
        expect(webTextScale(4, true)).toBe(1.25);
    });

    test("is 5% smaller below 1680px", () => {
        expect(webTextScale(2, false)).toBe(0.95);
        expect(webTextScale(3, false)).toBe(1.069);
        expect(webTextScale(4, false)).toBe(1.188);
    });

    test("never goes below the smallest setting's scale", () => {
        expect(webTextScale(0, true)).toBe(0.75);
        expect(webTextScale(0, false)).toBe(0.75);
        expect(webTextScale(1, false)).toBe(0.831);
    });
});
