// Uploads the built source maps to Rollbar so production stack traces demangle.
//
// Rollbar does not fetch source maps from your site, even when they are public (ours are). It
// only reads maps uploaded to its API, stored per project + version + minified URL. That keying
// is the point: errors are processed asynchronously, and worker.js has a fixed name, so a map
// fetched after a later deploy would demangle old traces against new source and produce line
// numbers that look right and are wrong.
//
// The URLs registered here must match what `normaliseSourceMapUrls` in openchat-shared's
// logging.ts rewrites each stack frame to. Change one and you must change the other.
//
// Usage: node scripts/upload-source-maps.mjs <version> [dir]
// `dir` holds the maps, frontend/app/build by default. The app release workflows pass
// frontend/app/app_source_maps, where each app build leaves its maps in a folder of its own name
// (rollup-plugin-android-bundle.mjs).
// Requires OC_ROLLBAR_SERVER_TOKEN - a post_server_item token from Rollbar's
// Settings -> Project Access Tokens. The client token in OC_ROLLBAR_ACCESS_TOKEN is a
// post_client_item token and the endpoint rejects it. Read from the environment, falling back
// to frontend/.env, which the build loads via dotenv but the deploy shell scripts never export.

import { openAsBlob, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ENDPOINT = "https://api.rollbar.com/api/1/sourcemap";
const DYNAMIC_HOST = "http://dynamichost";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = path.resolve(process.argv[3] ?? path.join(repoRoot, "frontend/app/build"));

// Same as the build's dotenv.config(): fills in what the shell has not set, never overrides.
try {
    process.loadEnvFile(path.join(repoRoot, "frontend/.env"));
} catch {
    // No .env file; the token may still be in the environment.
}

const version = process.argv[2] ?? process.env.OC_WEBSITE_VERSION;
const token = process.env.OC_ROLLBAR_SERVER_TOKEN;

if (!version) {
    console.error("upload-source-maps: no version given (argv[2] or OC_WEBSITE_VERSION)");
    process.exit(1);
}

// The deploy scripts run this between the build and the dfx deploy, and the build is still there
// when it fails, so a rerun needn't build the whole site again
function exitWithRerunHint() {
    if (process.argv[3] === undefined) {
        console.error(
            `  Once fixed, to finish without building again, rerun "node scripts/upload-source-maps.mjs ${version}",\n` +
                "  then the deploy script's dfx deploy command.",
        );
    }
    process.exit(1);
}

// Fatal. This once warned and exited 0, and the warning scrolled past unread on the first real
// deploy, leaving 2.0.2054 minified. The deploy scripts stop on a non-zero exit here.
if (!token) {
    console.error(
        "upload-source-maps: OC_ROLLBAR_SERVER_TOKEN is not set in the environment or in frontend/.env",
    );
    exitWithRerunHint();
}

function findMaps(dir) {
    const found = [];
    for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) {
            found.push(...findMaps(full));
        } else if (entry.endsWith(".js.map")) {
            found.push(full);
        }
    }
    return found;
}

const maps = findMaps(buildDir);
if (maps.length === 0) {
    console.error(`upload-source-maps: no .js.map files under ${buildDir} - did the build run?`);
    process.exit(1);
}

console.log(`upload-source-maps: uploading ${maps.length} maps for ${version}`);

// A lazy chunk per route means well over a hundred uploads, so run a few at a time. The maps add up
// to ~40MB, the largest ~5MB. With 8 at once on a slow uplink (a few hundred KB/s), new
// connections queued behind the uploads already running and timed out after 10s, so every retry
// failed too. With 3, a fast link still uploads the lot in well under a minute.
const CONCURRENCY = 3;

// A bad token fails all of them identically. Stop on the first one rather than printing the same
// 403 a hundred and seventy times.
class FatalUploadError extends Error {}

// Rollbar echoes the rejected token back in its 403 body, which would otherwise put the secret
// into terminal scrollback and CI logs.
function redact(text) {
    return text.split(token).join("<OC_ROLLBAR_SERVER_TOKEN>");
}

// Rollbar's API now and then times out (a 504 from its nginx) or drops the connection. Uploading
// a map again just replaces it, so those failures are retried after a growing delay rather than
// stopping the deploy, which would mean building the whole site again to rerun it. A connection
// which stalls is given up on by fetch itself after 5 minutes, and retried the same way. The last
// delays give a link slowed by something else, or a struggling Rollbar, a couple of minutes to
// recover.
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

// Returns undefined once the map is uploaded, or else why not and whether that's worth retrying
async function attemptUpload(mapPath, minifiedUrl) {
    const form = new FormData();
    form.append("access_token", token);
    form.append("version", version);
    form.append("minified_url", minifiedUrl);
    // A file-backed Blob is sent in 64KB chunks, each of which resets fetch's 5 minute headers
    // timeout. An in-memory one goes in a single write, so on a slow link a 5MB map that was
    // still moving timed out once it took over 5 minutes to send.
    form.append("source_map", await openAsBlob(mapPath), path.basename(mapPath));

    let response;
    try {
        response = await fetch(ENDPOINT, { method: "POST", body: form });
    } catch (err) {
        // A network failure is just "fetch failed", with what went wrong (eg. ECONNRESET) in its cause
        const cause = err.cause ? ` (${err.cause.code ?? err.cause.message})` : "";
        return { reason: redact(`${err}${cause}`), retryable: true };
    }

    if (response.ok) return undefined;

    // The connection can drop after the headers, while the body is still coming
    const text = await response.text().catch((err) => `(body not received: ${err})`);
    const body = redact(text.replace(/\s+/g, " ").trim());
    if (response.status === 401 || response.status === 403) {
        throw new FatalUploadError(
            `Rollbar rejected the token (${response.status}): ${body}\n` +
                "  OC_ROLLBAR_SERVER_TOKEN must be a post_server_item token from Rollbar's\n" +
                "  Settings -> Project Access Tokens, not the post_client_item one the app uses.",
        );
    }
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    return { reason: `${response.status} ${body}`, retryable };
}

async function upload(mapPath) {
    // "build/main-D_Idsc5v.js.map" -> "http://dynamichost/main-D_Idsc5v.js"
    const relative = path.relative(buildDir, mapPath).split(path.sep).join("/");
    const minifiedUrl = `${DYNAMIC_HOST}/${relative.replace(/\.map$/, "")}`;

    for (let attempt = 0; ; attempt++) {
        const failure = await attemptUpload(mapPath, minifiedUrl);
        if (failure === undefined) return true;

        const delay = failure.retryable ? RETRY_DELAYS_MS[attempt] : undefined;
        if (delay === undefined) {
            console.error(`  FAIL  ${minifiedUrl} - ${failure.reason}`);
            return false;
        }
        // Only the start of the reason, as a gateway error's body is a page of HTML
        console.error(`  RETRY ${minifiedUrl} in ${delay / 1000}s - ${failure.reason.slice(0, 80)}`);
        await new Promise((resolve) => setTimeout(resolve, delay));
    }
}

let failed = 0;
const queue = [...maps];
try {
    await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
            // Once a map has failed even after its retries, the deploy will stop and a rerun
            // uploads every map again, so there's no point waiting for the rest
            while (failed === 0 && queue.length > 0) {
                if (!(await upload(queue.pop()))) failed++;
            }
        }),
    );
} catch (err) {
    if (!(err instanceof FatalUploadError)) throw err;
    console.error(`upload-source-maps: ${err.message}`);
    exitWithRerunHint();
}

if (failed > 0) {
    const skipped = queue.length > 0 ? `, and ${queue.length} were not tried` : "";
    console.error(`upload-source-maps: ${failed} of ${maps.length} uploads failed${skipped}`);
    exitWithRerunHint();
}
console.log(`upload-source-maps: all ${maps.length} maps uploaded for ${version}`);
