import { afterEach, describe, expect, test, vi } from "vitest";
import {
    addReasonType,
    addUnhandledReasonType,
    evalRefusedInInjectedCode,
    inititaliseLogger,
    normaliseSourceMapUrls,
    thrownByDocumentScript,
    thrownByUserScript,
    uncaughtReason,
} from "./logging";

// These expectations are the other half of a contract: `scripts/upload-source-maps.mjs` registers
// each map as `http://dynamichost/<path relative to frontend/app/build>`. If a frame's filename
// does not normalise to exactly that, Rollbar finds no map and the trace stays minified with no
// error anywhere.
function frames(...filenames: unknown[]) {
    const payload = { body: { trace: { frames: filenames.map((filename) => ({ filename })) } } };
    normaliseSourceMapUrls(payload);
    return payload.body.trace.frames.map((f) => f.filename);
}

describe("normaliseSourceMapUrls", () => {
    test("collapses every origin the bundle is served from", () => {
        expect(
            frames(
                "https://oc.app/main-D_Idsc5v.js",
                "https://webtest.oc.app/main-D_Idsc5v.js",
                "https://6hsbt-vqaaa-aaaaf-aaafq-cai.icp0.io/main-D_Idsc5v.js",
                "http://tauri.localhost/main-D_Idsc5v.js",
                // iOS: a custom scheme, not http
                "tauri://localhost/main-D_Idsc5v.js",
            ),
        ).toEqual(Array(5).fill("http://dynamichost/main-D_Idsc5v.js"));
    });

    // An app's own code isn't the website's, and worker.js has the same name in both, so the
    // website's map would give line numbers that look right and are wrong
    test("names the app build, matching the folder its maps are uploaded from", () => {
        vi.stubEnv("OC_APP_BUILD", "ios-store");
        expect(frames("tauri://localhost/worker.js?v=2.0.2052")).toEqual([
            "http://dynamichost/ios-store/worker.js",
        ]);
        vi.unstubAllEnvs();
    });

    test("drops the worker's cache-busting query", () => {
        expect(frames("https://oc.app/worker.js?v=2.0.2052")).toEqual([
            "http://dynamichost/worker.js",
        ]);
    });

    test("keeps a nested chunk's directory", () => {
        expect(frames("https://oc.app/assets/lazy-abc123.js")).toEqual([
            "http://dynamichost/assets/lazy-abc123.js",
        ]);
    });

    test("leaves extension frames alone so the extension filter still matches", () => {
        expect(
            frames(
                "chrome-extension://cadiboklkpojfamcoggejbbdjcoiljjk/inpage.js",
                "moz-extension://abc/inject.js",
                "safari-web-extension://abc/inject.js",
            ),
        ).toEqual([
            "chrome-extension://cadiboklkpojfamcoggejbbdjcoiljjk/inpage.js",
            "moz-extension://abc/inject.js",
            "safari-web-extension://abc/inject.js",
        ]);
    });

    test("tolerates frames with no usable filename", () => {
        expect(frames(undefined, "", "<anonymous>", 42)).toEqual([
            undefined,
            "",
            "<anonymous>",
            42,
        ]);
    });

    test("walks every trace in a chain", () => {
        const payload = {
            body: {
                trace_chain: [
                    { frames: [{ filename: "https://oc.app/a.js" }] },
                    { frames: [{ filename: "https://oc.app/b.js?v=1" }] },
                ],
            },
        };
        normaliseSourceMapUrls(payload);
        expect(payload.body.trace_chain.map((t) => t.frames[0].filename)).toEqual([
            "http://dynamichost/a.js",
            "http://dynamichost/b.js",
        ]);
    });

    test("ignores payloads with no trace at all", () => {
        expect(() =>
            normaliseSourceMapUrls({ body: { message: { body: "hello" } } }),
        ).not.toThrow();
        expect(() => normaliseSourceMapUrls({})).not.toThrow();
    });
});

// Rollbar passes `[message, reason, context, promise]` as the args for an unhandled rejection.
// Anything thrown in the worker arrives as a plain object rather than an Error, so Rollbar files
// it with no exception class and the payload alone cannot be filtered on name or code.
describe("uncaughtReason", () => {
    test("finds a worker error that lost its prototype", () => {
        const reason = { name: "SessionExpiryError", message: "HTTP request failed", code: 400 };
        expect(uncaughtReason(["HTTP request failed", reason, undefined, {}])).toBe(reason);
    });

    test("finds a real Error", () => {
        const err = new TypeError("boom");
        expect(uncaughtReason(["boom", err, undefined, {}])).toBe(err);
    });

    test("skips the message string and the promise", () => {
        expect(uncaughtReason(["just a message", undefined, undefined, {}])).toBeUndefined();
    });

    test("tolerates a missing or malformed args list", () => {
        expect(uncaughtReason(undefined)).toBeUndefined();
        expect(uncaughtReason([])).toBeUndefined();
        expect(uncaughtReason("not an array")).toBeUndefined();
    });
});

// Invariant: an error whose throw site is the HTML document itself is not reported. Google
// Search App's in-app browser injects scripts inline and their stack overflows arrived as
// `http://dynamichost/:197:363` (Rollbar #31932, #31933, #31928-31).
describe("thrownByDocumentScript", () => {
    function payload(...filenames: unknown[]) {
        return { body: { trace: { frames: filenames.map((filename) => ({ filename })) } } };
    }

    test("matches a throw site with no script path, before or after normalisation", () => {
        expect(thrownByDocumentScript(payload("https://oc.app/main.js", "https://oc.app/"))).toBe(
            true,
        );
        expect(thrownByDocumentScript(payload("http://dynamichost/", "http://dynamichost/"))).toBe(
            true,
        );
        // a deep link opened in the in-app browser: still the document, not a script
        expect(
            thrownByDocumentScript(payload("https://oc.app/community/abc-cai/channel/123")),
        ).toBe(true);
    });

    test("leaves our script files alone", () => {
        expect(
            thrownByDocumentScript(
                payload("https://oc.app/", "http://dynamichost/main-D_Idsc5v.js"),
            ),
        ).toBe(false);
        expect(thrownByDocumentScript(payload("http://dynamichost/worker.js"))).toBe(false);
    });

    test("ignores non-http and missing filenames", () => {
        expect(thrownByDocumentScript(payload("<anonymous>"))).toBe(false);
        expect(thrownByDocumentScript(payload(undefined))).toBe(false);
        expect(thrownByDocumentScript(payload())).toBe(false);
        expect(thrownByDocumentScript(undefined)).toBe(false);
    });
});

// Invariant: a throw from a Safari user script is not reported; one that passes through our code
// still is (Rollbar #32169).
describe("thrownByUserScript", () => {
    function payload(...filenames: unknown[]) {
        return { body: { trace: { frames: filenames.map((filename) => ({ filename })) } } };
    }

    test("matches a stack of user-script frames with none of ours (#32169)", () => {
        expect(
            thrownByUserScript(
                payload("(unknown)", "user-script:17", "[native code]", "user-script:17"),
            ),
        ).toBe(true);
    });

    test("leaves a stack that runs through our scripts alone", () => {
        expect(
            thrownByUserScript(payload("user-script:17", "http://dynamichost/main-abc.js")),
        ).toBe(false);
        expect(thrownByUserScript(payload("https://oc.app/main-abc.js"))).toBe(false);
        expect(thrownByUserScript(payload("(unknown)"))).toBe(false);
        expect(thrownByUserScript(undefined)).toBe(false);
    });
});

// Invariant: our CSP refusing an eval in injected code with no script URL is not reported; an
// eval refused in a script of ours still is (Rollbar #29957, Safari frames `:234:30`).
describe("evalRefusedInInjectedCode", () => {
    function payload(exceptionClass: string, ...filenames: unknown[]) {
        return {
            body: {
                trace: {
                    exception: {
                        class: exceptionClass,
                        message:
                            "Refused to evaluate a string as JavaScript because 'unsafe-eval' is " +
                            "not an allowed source of script",
                    },
                    frames: filenames.map((filename) => ({ filename })),
                },
            },
        };
    }

    test("matches an EvalError thrown from code with no script URL", () => {
        expect(evalRefusedInInjectedCode(payload("EvalError", ":234", ":234"))).toBe(true);
    });

    test("leaves an eval refused in our own scripts alone", () => {
        expect(evalRefusedInInjectedCode(payload("EvalError", "http://dynamichost/main.js"))).toBe(
            false,
        );
        expect(evalRefusedInInjectedCode(payload("EvalError", "https://oc.app/main.js"))).toBe(
            false,
        );
        expect(evalRefusedInInjectedCode(payload("EvalError", "tauri://localhost/main.js"))).toBe(
            false,
        );
        // Safari keeps the builtin that did the eval as the throw site, below our own frame
        expect(
            evalRefusedInInjectedCode(
                payload("EvalError", "http://dynamichost/main.js", "[native code]"),
            ),
        ).toBe(false);
        expect(
            evalRefusedInInjectedCode(
                payload("EvalError", "http://dynamichost/main.js", "(unknown)"),
            ),
        ).toBe(false);
    });

    test("only applies to EvalError", () => {
        expect(evalRefusedInInjectedCode(payload("TypeError", ":234"))).toBe(false);
        expect(evalRefusedInInjectedCode(payload("EvalError"))).toBe(false);
    });
});

// With no body the app isn't on screen, so there's no user to report it for (#9932)
describe("an error raised once the document has no body", () => {
    const body = document.body;

    afterEach(() => {
        vi.unstubAllGlobals();
        document.documentElement.appendChild(body);
        vi.restoreAllMocks();
    });

    test("is not reported", () => {
        const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
        vi.spyOn(console, "debug").mockImplementation(() => undefined);
        const logger = inititaliseLogger("", "test", "test");

        logger.error("Top level boundary error: ", new TypeError("boom"));
        expect(reported).toHaveBeenCalledOnce();

        body.remove();
        logger.error("Top level boundary error: ", new TypeError("boom"));
        expect(reported).toHaveBeenCalledOnce();
    });

    // A worker has no document at all, and its errors go through the same logger
    test("is still reported from a worker, which has no document", () => {
        vi.stubGlobal("document", undefined);
        const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
        inititaliseLogger("", "test", "test").error("Worker error: ", new TypeError("boom"));
        expect(reported).toHaveBeenCalledOnce();
    });
});

// Invariant: an unhandled rejection whose reason has no message reaches Rollbar with the reason's
// type in its message, never as a bare `{}`.
describe("an unhandled rejection whose reason has no message", () => {
    test("reaches Rollbar with the reason's type in its message", () => {
        const payload = { body: { trace: { exception: { message: "{}" } } } };
        addReasonType(payload, {});
        expect(payload.body.trace.exception.message).toBe("{} [object Object] (Object)");
    });

    // Rollbar runs transform on the raw item before checkIgnore, so the reason comes from the item
    test("is labelled through the transform path, from the raw item's rejection args", () => {
        const item = { _isUncaught: true, _originalArgs: ["{}", {}, undefined, Promise.resolve()] };
        const payload = { body: { message: { body: "{}" } } };
        addUnhandledReasonType(payload, item);
        expect(payload.body.message.body).toBe("{} [object Object] (Object)");
    });

    test("labels a primitive reason with no message", () => {
        const payload = {
            body: { message: { body: "unhandled rejection was null or undefined!" } },
        };
        addUnhandledReasonType(payload, {
            _isUncaught: true,
            _originalArgs: ["m", undefined, undefined, {}],
        });
        expect(payload.body.message.body).toBe(
            "unhandled rejection was null or undefined! [object Undefined]",
        );
    });

    test("is sent in custom when the payload has no string message to append to", () => {
        const payload: { body: object; custom?: object } = { body: { trace: { frames: [] } } };
        addReasonType(payload, {});
        expect(payload.custom).toEqual({ unhandled_reason_type: "[object Object] (Object)" });
    });

    test("leaves a reason that has a message alone", () => {
        const payload = { body: { message: { body: "boom" } } };
        addReasonType(payload, new TypeError("boom"));
        expect(payload.body.message.body).toBe("boom");
    });

    test("leaves a window error alone: its second arg is not a rejection reason", () => {
        const payload = { body: { message: { body: "Script error" } } };
        addUnhandledReasonType(payload, {
            _isUncaught: true,
            _originalArgs: ["Script error", {}, undefined],
        });
        expect(payload.body.message.body).toBe("Script error");
    });
});
