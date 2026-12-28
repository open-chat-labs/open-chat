import { carriesOutCommand } from "./builtInCommands";

describe("the built-in commands the new trees carry out", () => {
    test("those that post on their own, and registering a webhook", () => {
        for (const name of ["diamond", "faq", "register_webhook"]) {
            expect(carriesOutCommand(name, [])).toBe(true);
        }
    });

    test("a poll and a transfer where the + menu offers their builders", () => {
        expect(carriesOutCommand("poll", ["media", "poll"])).toBe(true);
        expect(carriesOutCommand("crypto", ["media", "poll"])).toBe(false);
        expect(carriesOutCommand("crypto", ["crypto"])).toBe(true);
    });

    // #10984 invariant 6
    test("a developer's own bots only in a tree with the screens for them", () => {
        for (const name of ["register_bot", "update_bot", "remove_bot"]) {
            expect(carriesOutCommand(name, [], true)).toBe(true);
            expect(carriesOutCommand(name, [])).toBe(false);
        }
    });

    test("none of those it has no screen for", () => {
        for (const name of [
            "gif",
            "search",
            "witch",
            "test-msg",
        ]) {
            expect(carriesOutCommand(name, ["poll", "crypto"], true)).toBe(false);
        }
    });
});
