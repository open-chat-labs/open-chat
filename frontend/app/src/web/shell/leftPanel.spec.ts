import {
    clampLeftWidth,
    defaultLeftWidth,
    draggedLeftWidth,
    keyedLeftWidth,
    leftPanelLimits,
    parseLeftWidth,
    readLeftWidth,
    writeLeftWidth,
} from "./leftPanel";

describe("the left column's width", () => {
    test("the default is Shell's: 350px, then 30% of the shell from 1200px, up to 550px", () => {
        expect(defaultLeftWidth(895)).toBe(350);
        expect(defaultLeftWidth(1199)).toBe(350);
        expect(defaultLeftWidth(1200)).toBe(360);
        expect(defaultLeftWidth(1500)).toBe(450);
        expect(defaultLeftWidth(2400)).toBe(550);
    });

    test("280 to 480px where the island has room for both", () => {
        expect(leftPanelLimits(1200, 350)).toEqual({ min: 280, max: 480 });
    });

    test("the maximum stretches to a wider default", () => {
        expect(leftPanelLimits(1800, 550)).toEqual({ min: 280, max: 550 });
    });

    test("the middle keeps 475px: a narrow island caps the column", () => {
        // the narrowest shell's island, 825px: the column can only narrow from its 350px
        expect(leftPanelLimits(825, 350)).toEqual({ min: 280, max: 350 });
        // a docked right column taking room from the island
        expect(leftPanelLimits(900, 450)).toEqual({ min: 280, max: 425 });
    });

    test("the maximum never goes below the minimum", () => {
        expect(leftPanelLimits(600, 350)).toEqual({ min: 280, max: 280 });
    });

    test("a width is held to the limits, in whole pixels", () => {
        const limits = { min: 280, max: 480 };
        expect(clampLeftWidth(100, limits)).toBe(280);
        expect(clampLeftWidth(900, limits)).toBe(480);
        expect(clampLeftWidth(333.6, limits)).toBe(334);
    });
});

describe("resizing from the keyboard", () => {
    const limits = { min: 280, max: 480 };

    test("→ widens and ← narrows by 16px", () => {
        expect(keyedLeftWidth("ArrowRight", 350, limits, false)).toBe(366);
        expect(keyedLeftWidth("ArrowLeft", 350, limits, false)).toBe(334);
    });

    test("right to left, the column's on the right: ← widens it", () => {
        expect(keyedLeftWidth("ArrowLeft", 350, limits, true)).toBe(366);
        expect(keyedLeftWidth("ArrowRight", 350, limits, true)).toBe(334);
    });

    test("a step stops at the limits", () => {
        expect(keyedLeftWidth("ArrowRight", 470, limits, false)).toBe(480);
        expect(keyedLeftWidth("ArrowLeft", 285, limits, false)).toBe(280);
    });

    test("Home and End go to the minimum and the maximum", () => {
        expect(keyedLeftWidth("Home", 350, limits, false)).toBe(280);
        expect(keyedLeftWidth("End", 350, limits, false)).toBe(480);
    });

    test("other keys don't resize", () => {
        expect(keyedLeftWidth("ArrowUp", 350, limits, false)).toBeUndefined();
        expect(keyedLeftWidth("Enter", 350, limits, false)).toBeUndefined();
    });
});

describe("dragging the edge", () => {
    const limits = { min: 280, max: 480 };

    test("the column follows the pointer, within the limits", () => {
        expect(draggedLeftWidth(350, 500, 540, limits, false)).toBe(390);
        expect(draggedLeftWidth(350, 500, 400, limits, false)).toBe(280);
        expect(draggedLeftWidth(350, 500, 900, limits, false)).toBe(480);
    });

    test("right to left, moving the pointer left widens it", () => {
        expect(draggedLeftWidth(350, 500, 460, limits, true)).toBe(390);
    });
});

describe("keeping the width", () => {
    test("a kept width is read back; anything else is the default", () => {
        expect(parseLeftWidth("400")).toBe(400);
        expect(parseLeftWidth(null)).toBeUndefined();
        expect(parseLeftWidth("")).toBeUndefined();
        expect(parseLeftWidth("wide")).toBeUndefined();
        expect(parseLeftWidth("-5")).toBeUndefined();
        expect(parseLeftWidth("4e2")).toBeUndefined();
    });

    test("written, read and forgotten", () => {
        const map = new Map<string, string>();
        const storage = () => ({
            getItem: (k: string) => map.get(k) ?? null,
            setItem: (k: string, v: string) => void map.set(k, v),
            removeItem: (k: string) => void map.delete(k),
        });
        writeLeftWidth(storage, "w", 412.4);
        expect(map.get("w")).toBe("412");
        expect(readLeftWidth(storage, "w")).toBe(412);
        writeLeftWidth(storage, "w", undefined);
        expect(readLeftWidth(storage, "w")).toBeUndefined();
    });

    test("storage that throws keeps nothing and doesn't throw", () => {
        const blocked = () => {
            throw new Error("SecurityError");
        };
        expect(readLeftWidth(blocked, "w")).toBeUndefined();
        expect(() => writeLeftWidth(blocked, "w", 400)).not.toThrow();
    });
});
