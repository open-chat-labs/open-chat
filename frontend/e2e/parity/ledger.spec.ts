import { describe, expect, test } from "vitest";
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { issuesClosedBy, issuesNotOpen, ledgerReport, rowsWaitingOn } from "./ledger.mjs";

const tests = new Map([
    ["v3-desktop", new Set(["an edit reaches the other member", "a desktop-only test"])],
    ["v3-mobile", new Set(["an edit reaches the other member"])],
]);

describe("the capability ledger (#10550)", () => {
    test("invariant 2 (#10550): a row passes only with a test that runs on each tree, or an acknowledged difference", () => {
        const rows = [
            {
                id: "edit",
                desktop: "an edit reaches the other member",
                mobile: "an edit reaches the other member",
            },
            {
                id: "only-desktop",
                desktop: "a desktop-only test",
                mobile: "a desktop-only test",
            },
            {
                id: "renamed",
                desktop: "an edit reaches the other person",
                mobile: { difference: "phones don't do it", decided: "Julian 2026-11-20" },
            },
            {
                id: "gap",
                desktop: { missing: "not built yet" },
                mobile: { difference: "no reason" },
            },
            {
                id: "later",
                desktop: { untested: "needs a mic" },
                mobile: "an edit reaches the other member",
            },
            {
                id: "edit",
                desktop: "an edit reaches the other member",
                mobile: { missing: "#123" },
            },
        ];
        const { problems, differences } = ledgerReport(rows, tests);
        expect(problems.map((p) => `${p.id} ${p.tree}`)).toEqual([
            "only-desktop mobile",
            "renamed desktop",
            "gap desktop",
            "gap mobile",
            "later desktop",
            "edit -",
            "edit mobile",
        ]);
        expect(differences.map((d) => `${d.id} ${d.tree}`)).toEqual(["renamed mobile"]);
    });

    test("a row passes with a unit test file that exists, or a reason a person checks it by hand", () => {
        const rows = [
            {
                id: "covered",
                desktop: { covered: "e2e/parity/ledger.spec.ts" },
                mobile: { covered: "e2e/parity/moved.spec.ts" },
            },
            { id: "call", desktop: { byHand: "needs a live call" }, mobile: { byHand: "" } },
        ];
        const { problems, byHand } = ledgerReport(rows, tests);
        expect(problems.map((p) => `${p.id} ${p.tree}`)).toEqual(["covered mobile", "call mobile"]);
        expect(byHand.map((h) => `${h.id} ${h.tree}`)).toEqual(["call desktop"]);
    });

    test("a Playwright spec isn't a unit test: its test's title has to be named", () => {
        const playwright = { covered: "e2e/specs/money.spec.ts" };
        const { problems } = ledgerReport(
            [{ id: "pay", desktop: playwright, mobile: playwright }],
            tests,
        );
        expect(problems.map((p) => `${p.id} ${p.tree}`)).toEqual(["pay desktop", "pay mobile"]);
    });

    test("an entry of two kinds is a problem, so a gap can't hide behind the other", () => {
        const rows = [
            {
                id: "call",
                desktop: { byHand: "needs a live call", missing: "#1" },
                mobile: { covered: "e2e/parity/ledger.spec.ts", untested: "not yet" },
            },
        ];
        const { problems, byHand } = ledgerReport(rows, tests);
        expect(problems.map((p) => `${p.id} ${p.tree}`)).toEqual(["call desktop", "call mobile"]);
        expect(byHand).toEqual([]);
    });

    test("a ledger's own projects are where its rows' tests are looked for (the store build's)", () => {
        const rows = [
            { id: "s1", capability: "c", legacy: [], desktop: { missing: "#1" }, mobile: "t" },
        ];
        const tests = new Map([["v3-store", new Set(["t"])]]);
        const store = { desktop: "v3-desktop", mobile: "v3-store" };
        expect(ledgerReport(rows, tests, store).problems.map((p) => p.tree)).toEqual(["desktop"]);
        expect(ledgerReport(rows, tests).problems.map((p) => p.problem)).toContain(
            'no test "t" in v3-mobile',
        );
    });

    // a gap is tracked as an issue, so the ledger can't say something the issue doesn't
    test("a gap names the one issue that tracks it, and only that", () => {
        const rows = [
            { id: "a", desktop: { missing: "#11020" }, mobile: { missing: "not built yet" } },
            { id: "b", desktop: { missing: "#11020 and more" }, mobile: { missing: "11020" } },
        ];
        const { problems } = ledgerReport(rows, tests);
        expect(problems.map((p) => `${p.id} ${p.tree} ${p.problem}`)).toEqual([
            "a desktop missing: #11020",
            'a mobile missing names no issue ("not built yet")',
            'b desktop missing names no issue ("#11020 and more")',
            'b mobile missing names no issue ("11020")',
        ]);
    });

    test("every gap in the ledger names the issue that tracks it", async () => {
        const dir = path.join(__dirname, "ledger");
        const untracked = [];
        for (const file of readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
            const { rows } = await import(pathToFileURL(path.join(dir, file)).href);
            for (const row of rows) {
                for (const tree of ["desktop", "mobile"]) {
                    const missing = row[tree]?.missing;
                    if (missing !== undefined && !/^#\d+$/.test(missing)) {
                        untracked.push(`${file} ${row.id} ${tree}`);
                    }
                }
            }
        }
        expect(untracked).toEqual([]);
    });

    // a PR that closes an issue moves the ledger's rows waiting on it, to a test, untested or a
    // difference
    test("a PR that closes an issue is held up by the rows still waiting on it", () => {
        const body = `Fixes #11020, closes: #11021 and resolves
https://github.com/open-chat-labs/open-chat/issues/11022. Part of #10793; see #11023.
Closes open-chat-labs/open-chat#11024`;
        expect([...issuesClosedBy(body)].sort()).toEqual(["#11020", "#11021", "#11022", "#11024"]);
        const rows = [
            { id: "emoji", desktop: "t", mobile: { missing: "#11020" } },
            { id: "votes", desktop: "t", mobile: { missing: "#11023" } },
            { id: "both", desktop: { missing: "#11022" }, mobile: { missing: "#11022" } },
        ];
        expect(rowsWaitingOn(rows, issuesClosedBy(body))).toEqual([
            { id: "emoji", tree: "mobile", issue: "#11020" },
            { id: "both", tree: "desktop", issue: "#11022" },
            { id: "both", tree: "mobile", issue: "#11022" },
        ]);
        expect(rowsWaitingOn(rows, issuesClosedBy("Part of #11020"))).toEqual([]);
    });

    // an issue closed by hand, or a typo'd number, leaves its rows pointing at nothing
    test("a gap's issue must exist and be open", () => {
        const rows = [
            { id: "a", desktop: { missing: "#1" }, mobile: { missing: "#2" } },
            { id: "b", desktop: { missing: "#3" }, mobile: "t" },
        ];
        const states = new Map([
            ["#1", "OPEN"],
            ["#2", "CLOSED"],
        ]);
        expect(issuesNotOpen(rows, (issue: string) => states.get(issue))).toEqual([
            { id: "a", tree: "mobile", issue: "#2", state: "CLOSED" },
            { id: "b", tree: "desktop", issue: "#3", state: "not found" },
        ]);
    });
});
