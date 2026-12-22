import { afterEach, describe, expect, test, vi } from "vitest";
import { ruleSentences } from "./ruleSentences";

const RULES = "Draw one closed loop. A number says how many sides it uses; others are free.";

describe("ruleSentences", () => {
    afterEach(() => vi.unstubAllGlobals());

    test("splits a paragraph into its sentences, trimmed", () => {
        expect(ruleSentences(RULES, "en")).toEqual([
            "Draw one closed loop.",
            "A number says how many sides it uses; others are free.",
        ]);
    });

    test("splits sentences with no spaces between them", () => {
        expect(ruleSentences("用桥连接岛屿。桥不能交叉。", "zh")).toEqual([
            "用桥连接岛屿。",
            "桥不能交叉。",
        ]);
    });

    test("keeps the paragraph whole where it can't be split", () => {
        vi.stubGlobal("Intl", {});
        expect(ruleSentences(RULES, "en")).toEqual([RULES]);
    });

    test("no rules, no sentences", () => {
        expect(ruleSentences(" ", "en")).toEqual([]);
    });
});
