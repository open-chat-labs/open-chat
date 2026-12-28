import { carriesOutCommand, type CommandPlaceOffers } from "./builtInCommands";

const nothing: CommandPlaceOffers = { attachKinds: [], gifs: false, ownBots: false };

describe("the built-in commands the new trees carry out", () => {
    test("those that post on their own, searching the chat, and registering a webhook", () => {
        for (const name of ["diamond", "faq", "search", "register_webhook"]) {
            expect(carriesOutCommand(name, nothing)).toBe(true);
        }
    });

    test("a poll and a transfer where the + menu offers their builders", () => {
        const poll: CommandPlaceOffers = { ...nothing, attachKinds: ["media", "poll"] };
        expect(carriesOutCommand("poll", poll)).toBe(true);
        expect(carriesOutCommand("crypto", poll)).toBe(false);
        expect(carriesOutCommand("crypto", { ...nothing, attachKinds: ["crypto"] })).toBe(true);
    });

    // #11488 invariant 1
    test("a GIF search only where the composer offers GIFs", () => {
        expect(carriesOutCommand("gif", { ...nothing, gifs: true })).toBe(true);
        expect(carriesOutCommand("gif", { ...nothing, attachKinds: ["media"] })).toBe(false);
    });

    // #10984 invariant 6
    test("a developer's own bots only in a tree with the screens for them", () => {
        for (const name of ["register_bot", "update_bot", "remove_bot"]) {
            expect(carriesOutCommand(name, { ...nothing, ownBots: true })).toBe(true);
            expect(carriesOutCommand(name, nothing)).toBe(false);
        }
    });

    test("none of those it has no screen for", () => {
        for (const name of ["witch", "test-msg"]) {
            expect(
                carriesOutCommand(name, {
                    attachKinds: ["poll", "crypto"],
                    gifs: true,
                    ownBots: true,
                }),
            ).toBe(false);
        }
    });
});
