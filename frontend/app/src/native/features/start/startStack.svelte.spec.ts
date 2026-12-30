import { StartStack, startEntry, startPath, startStepFor } from "./startStack.svelte";

describe("the signed-out start's stack", () => {
    test("goes deeper by pushing, and back by popping", () => {
        const start = new StartStack();
        expect(start.steps).toEqual(["welcome"]);
        expect(start.canGoBack).toBe(false);
        start.go("welcome_back");
        expect(start.change).toBe("push");
        start.go("link");
        expect(start.steps).toEqual(["welcome", "welcome_back", "link"]);
        expect(start.change).toBe("push");
        start.back();
        expect(start.steps).toEqual(["welcome", "welcome_back"]);
        expect(start.change).toBe("pop");
        start.back();
        start.back();
        expect(start.steps).toEqual(["welcome"]);
    });

    test("a sign-in from the other ways that has no account goes on to the username, Back to Welcome", () => {
        const start = new StartStack();
        start.go("welcome_back");
        start.go("other");
        expect(start.steps).toEqual(["welcome", "welcome_back", "other"]);
        start.go("sign_up");
        expect(start.steps).toEqual(["welcome", "sign_up"]);
    });

    test("Create an account from Welcome back replaces it, so Back goes to Welcome", () => {
        const start = new StartStack();
        start.go("welcome_back");
        start.go("sign_up");
        expect(start.change).toBe("replace");
        expect(start.steps).toEqual(startPath("sign_up"));
        start.back();
        expect(start.top).toBe("welcome");
    });

    test("starts again without motion", () => {
        const start = new StartStack();
        start.go("sign_up");
        start.reset("welcome");
        expect(start.steps).toEqual(["welcome"]);
        expect(start.change).toBe("none");
    });

    test("opens at Pick a username for an identity without an account", () => {
        expect(startStepFor({ kind: "registering" })).toBe("sign_up");
        expect(startStepFor({ kind: "loading_user", registering: true })).toBe("sign_up");
        expect(startStepFor({ kind: "anon" })).toBe("welcome");
    });
});

describe("what the native tree shows", () => {
    test("the start for someone signed out, or signing in or up there", () => {
        expect(startEntry({ kind: "anon" }, true, false, false)).toBe("start");
        expect(startEntry({ kind: "registering" }, true, false, false)).toBe("start");
        expect(startEntry({ kind: "loading_user", registering: true }, true, false, false)).toBe("start");
        // a passkey sign-in from the start loads the user with the start still showing
        expect(startEntry({ kind: "loading_user", registering: false }, true, true, false)).toBe("start");
    });

    test("a spinner while a session from before loads, rather than Welcome", () => {
        expect(startEntry({ kind: "loading_user", registering: false }, true, false, false)).toBe(
            "loading",
        );
    });

    // #11148 invariant 1: no IndexedDB shows the storage message, never the Retry error
    test("a browser with no storage for the sign-in gets only the unsupported error", () => {
        expect(
            startEntry({ kind: "loading_user", registering: false }, true, false, false, true),
        ).toBe("unsupported");
        expect(
            startEntry({ kind: "loading_user", registering: false }, true, false, true, true),
        ).toBe("unsupported");
    });

    test("an error with Retry in the spinner's place when that load failed", () => {
        expect(startEntry({ kind: "loading_user", registering: false }, true, false, true)).toBe(
            "failed",
        );
        // a sign-in or sign-up from the start isn't the start-up's: the start stays
        expect(startEntry({ kind: "loading_user", registering: false }, true, true, true)).toBe(
            "start",
        );
        expect(startEntry({ kind: "anon" }, true, false, true)).toBe("start");
        expect(startEntry({ kind: "logged_in" }, false, false, true)).toBe("app");
    });

    test("the app once there's a user", () => {
        expect(startEntry({ kind: "logged_in" }, false, true, false)).toBe("app");
        expect(startEntry({ kind: "logged_in" }, false, false, false)).toBe("app");
    });
});
