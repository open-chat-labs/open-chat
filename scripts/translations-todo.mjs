// Lists, per locale, the strings that need translating: keys missing from the locale's file, and
// keys whose English changed since a git ref while the locale's text didn't.
//
//   node scripts/translations-todo.mjs [ref]      (ref defaults to origin/master)
//
// Covers the app's strings (frontend/app/src/i18n) and @openchat/ui's (frontend/openchat-ui/src/lib/i18n).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ref = process.argv[2] ?? "origin/master";
const dirs = ["frontend/app/src/i18n", "frontend/openchat-ui/src/lib/i18n"];

function flatten(tree, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix === "" ? k : `${prefix}.${k}`;
    if (typeof v === "string") out.set(key, v);
    else flatten(v, key, out);
  }
  return out;
}

const current = (file) =>
  flatten(JSON.parse(readFileSync(path.join(root, file), "utf8")));

function atRef(file) {
  try {
    const text = execFileSync("git", ["show", `${ref}:${file}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 1 << 26,
    });
    return flatten(JSON.parse(text));
  } catch {
    return new Map(); // not in ref
  }
}

for (const dir of dirs) {
  const enFile = `${dir}/en.json`;
  const en = current(enFile);
  const enBefore = atRef(enFile);
  const locales = readdirSync(path.join(root, dir)).filter(
    (f) => f.endsWith(".json") && f !== "en.json",
  );
  for (const file of locales) {
    const localeFile = `${dir}/${file}`;
    const local = current(localeFile);
    const localBefore = atRef(localeFile);
    const missing = [...en.keys()].filter((k) => !local.has(k));
    const stale = [...en.keys()].filter(
      (k) =>
        local.has(k) &&
        enBefore.has(k) &&
        enBefore.get(k) !== en.get(k) &&
        localBefore.get(k) === local.get(k),
    );
    if (missing.length === 0 && stale.length === 0) continue;
    console.log(
      `${localeFile}: ${missing.length} missing, ${stale.length} with changed English`,
    );
    for (const k of missing) console.log(`  missing  ${k}`);
    for (const k of stale) console.log(`  changed  ${k}`);
  }
}
