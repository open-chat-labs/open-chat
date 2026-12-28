// The capability ledger check (PRD #10550 invariant 2). Each file in ./ledger lists, for one area of
// the app, what the old UI can do there and, for each new tree, either the test that shows the tree
// does it too or why it doesn't:
//
//   { id, capability, legacy: ["file:line", …], desktop: <entry>, mobile: <entry> }
//
// where an entry is
//   - a test's title: the test must run on that tree's project (playwright test --list)
//   - { covered: "<path from frontend/>.spec.ts" }: a unit test pins it, and only wiring is left. A
//     Playwright spec (e2e/specs) isn't one: name its test instead
//   - { byHand: "<why>" }: it can't run in a browser against a local replica (live calls, the native
//     shell), so a person checks it. Listed, but not a problem
//   - { difference, decided }: the tree deliberately doesn't do it, and who decided
//   - { missing: "#N" }: the tree doesn't do it yet. A gap, which is what the ledger is for. It names
//     the open issue that tracks it (to build it, design it or decide it) and says nothing else, so
//     the issue is the one place that describes it
//   - { untested }: the tree does it, but no test shows it yet
// and names only one of these.
//
// It's the switchover gate, so it exits non-zero while any row is missing, untested, or names a
// test that doesn't run on its tree or a unit test file that doesn't exist.
//
//   npm run parity:ledger
//
// A PR that closes an issue moves the rows waiting on it (to a test, untested or a difference). CI
// fails the PR until it does, and fails while a gap names an issue that isn't open (closed by hand,
// or a mistyped number): .github/workflows/parity_ledger.yaml.
//
//   PR_BODY="Closes #123" node e2e/parity/ledger.mjs --closes
//   node e2e/parity/ledger.mjs --open

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const e2e = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frontend = path.resolve(e2e, "..");

/** The Playwright project each new tree's tests run in. */
export const PROJECTS = { desktop: "v3-desktop", mobile: "v3-mobile" };

/**
 * Checks `rows` against `testsByProject` (project → the titles of the tests that run in it), each
 * tree's in its project: PROJECTS, or the ledger file's own `projects` (the store build's rules are
 * tested in v3-store). Returns the rows' problems, each { id, tree, problem }, the acknowledged
 * differences, and the rows a person checks by hand.
 */
export function ledgerReport(rows, testsByProject, projects = PROJECTS) {
    const problems = [];
    const differences = [];
    const byHand = [];
    const seen = new Set();
    for (const row of rows) {
        if (seen.has(row.id)) problems.push({ id: row.id, tree: "-", problem: "duplicate id" });
        seen.add(row.id);
        for (const [tree, project] of Object.entries(projects)) {
            const entry = row[tree];
            if (typeof entry === "string") {
                if (!testsByProject.get(project)?.has(entry)) {
                    problems.push({
                        id: row.id,
                        tree,
                        problem: `no test "${entry}" in ${project}`,
                    });
                }
            } else if (KINDS.filter((kind) => entry?.[kind] !== undefined).length > 1) {
                problems.push({ id: row.id, tree, problem: "more than one kind of entry" });
            } else if (entry?.covered !== undefined) {
                if (path.normalize(entry.covered).startsWith(path.join("e2e", "specs"))) {
                    problems.push({
                        id: row.id,
                        tree,
                        problem: `${entry.covered} is a Playwright spec: name its test instead`,
                    });
                } else if (
                    !entry.covered.endsWith(".spec.ts") ||
                    !existsSync(path.join(frontend, entry.covered))
                ) {
                    problems.push({ id: row.id, tree, problem: `no spec file ${entry.covered}` });
                }
            } else if (entry?.byHand) {
                byHand.push({ id: row.id, tree, ...entry });
            } else if (entry?.difference !== undefined && entry.decided !== undefined) {
                differences.push({ id: row.id, tree, ...entry });
            } else if (entry?.missing !== undefined) {
                problems.push({
                    id: row.id,
                    tree,
                    problem: ISSUE.test(entry.missing)
                        ? `missing: ${entry.missing}`
                        : `missing names no issue (${JSON.stringify(entry.missing)})`,
                });
            } else if (entry?.untested !== undefined) {
                problems.push({ id: row.id, tree, problem: `untested: ${entry.untested}` });
            } else {
                problems.push({ id: row.id, tree, problem: "no test, reason or gap given" });
            }
        }
    }
    return { problems, differences, byHand };
}

const ISSUE = /^#\d+$/;

/** What an entry can be, when it isn't a test's title: exactly one of these. */
const KINDS = ["covered", "byHand", "difference", "missing", "untested"];

/** The issues a PR's body closes, as "#N": GitHub's closing keywords before "#N" or an issue URL. */
export function issuesClosedBy(body) {
    const closing =
        /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:(?:open-chat-labs\/open-chat)?#|https:\/\/github\.com\/open-chat-labs\/open-chat\/issues\/)(\d+)/gi;
    return new Set([...(body ?? "").matchAll(closing)].map((m) => `#${m[1]}`));
}

/** The rows, each { id, tree, issue }, still missing because of one of `issues`. */
export function rowsWaitingOn(rows, issues) {
    return rows.flatMap((row) =>
        ["desktop", "mobile"]
            .filter((tree) => issues.has(row[tree]?.missing))
            .map((tree) => ({ id: row.id, tree, issue: row[tree].missing })),
    );
}

/**
 * The rows, each { id, tree, issue, state }, whose gap names an issue that isn't open: closed by
 * hand, or a number that names no issue. `stateOf` gives an issue's state ("OPEN", "CLOSED"), or
 * undefined when there's no such issue.
 */
export function issuesNotOpen(rows, stateOf) {
    return rows.flatMap((row) =>
        ["desktop", "mobile"]
            .filter((tree) => row[tree]?.missing !== undefined)
            .map((tree) => ({ id: row.id, tree, issue: row[tree].missing }))
            .map((r) => ({ ...r, state: stateOf(r.issue) ?? "not found" }))
            .filter((r) => r.state !== "OPEN"),
    );
}

async function ledgerFiles() {
    const dir = path.join(e2e, "parity/ledger");
    const files = readdirSync(dir).filter((f) => f.endsWith(".mjs"));
    return Promise.all(
        files.map(async (file) => ({
            file,
            ...(await import(pathToFileURL(path.join(dir, file)).href)),
        })),
    );
}

/** Fails while a row still waits on an issue the PR's body (PR_BODY) closes. */
async function checkClosed() {
    const closed = issuesClosedBy(process.env.PR_BODY);
    let waiting = 0;
    for (const { file, rows } of await ledgerFiles()) {
        for (const r of rowsWaitingOn(rows, closed)) {
            console.log(`${file}: ${r.id} (${r.tree}) is missing, waiting on ${r.issue}`);
            waiting++;
        }
    }
    if (waiting > 0) {
        console.log(
            "This PR closes those issues: give each row its test, untested, or a difference.",
        );
    }
    process.exitCode = waiting > 0 ? 1 : 0;
}

/** Fails while a gap names an issue that isn't open (asks GitHub through `gh`). */
async function checkOpen() {
    const states = new Map();
    const stateOf = (issue) => {
        if (!states.has(issue)) {
            try {
                const out = execFileSync(
                    "gh",
                    ["issue", "view", issue.slice(1), "-R", "open-chat-labs/open-chat"].concat([
                        "--json",
                        "state",
                        "-q",
                        ".state",
                    ]),
                    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
                );
                states.set(issue, out.trim());
            } catch {
                states.set(issue, undefined);
            }
        }
        return states.get(issue);
    };
    let bad = 0;
    for (const { file, rows } of await ledgerFiles()) {
        for (const r of issuesNotOpen(rows, stateOf)) {
            console.log(
                `${file}: ${r.id} (${r.tree}) is missing on ${r.issue}, which is ${r.state}`,
            );
            bad++;
        }
    }
    if (bad > 0) {
        console.log(
            "Give each row its test, untested or a difference, or the issue that tracks it.",
        );
    }
    process.exitCode = bad > 0 ? 1 : 0;
}

/** The suite's tests, as project → titles, from `playwright test --list`. */
function listTests() {
    const out = execFileSync("npx", ["playwright", "test", "--list", "--reporter", "json"], {
        cwd: e2e,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    });
    const tests = new Map();
    const walk = (suite) => {
        for (const spec of suite.specs ?? []) {
            for (const t of spec.tests) {
                if (!tests.has(t.projectName)) tests.set(t.projectName, new Set());
                tests.get(t.projectName).add(spec.title);
            }
        }
        for (const child of suite.suites ?? []) walk(child);
    };
    for (const suite of JSON.parse(out).suites) walk(suite);
    return tests;
}

async function main() {
    const tests = listTests();
    let failed = false;
    for (const { file, rows, projects } of await ledgerFiles()) {
        const { problems, differences, byHand } = ledgerReport(rows, tests, projects);
        console.log(`${file}: ${rows.length} capabilities, ${problems.length} problems`);
        for (const p of problems) console.log(`    ${p.id.padEnd(28)} ${p.tree}  ${p.problem}`);
        for (const d of differences) {
            console.log(
                `    ${d.id.padEnd(28)} ${d.tree}  difference: ${d.difference} (${d.decided})`,
            );
        }
        for (const h of byHand) {
            console.log(`    ${h.id.padEnd(28)} ${h.tree}  by hand: ${h.byHand}`);
        }
        failed ||= problems.length > 0;
    }
    process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    if (process.argv.includes("--closes")) await checkClosed();
    else if (process.argv.includes("--open")) await checkOpen();
    else await main();
}
