import { rawQuery } from "@client";
import {
    dialogScreensAhead,
    dialogs,
    dialogsToShow,
    linkedDialog,
    linkedDialogNeedsAccount,
    linkedDialogParam,
    openLinkedDialog,
    shareQuery,
    shownLinkedDialog,
    type OpenDialogs,
} from "./dialogs";

describe("the linked dialogs a guest is asked to sign in for", () => {
    test("are all but the leaderboard, which anyone can read", () => {
        for (const query of [
            "profile",
            "profile=chit",
            "diamond",
            "chit",
            "chit=earn",
            "chit=puzzle",
            "share={}",
        ]) {
            const dialog = linkedDialog(new URLSearchParams(query));
            expect(dialog && linkedDialogNeedsAccount(dialog)).toBe(true);
        }
        expect(linkedDialogNeedsAccount({ kind: "leaderboard" })).toBe(false);
    });
});

describe("the dialog a URL's query opens", () => {
    test("is the one its param names", () => {
        expect(linkedDialog(new URLSearchParams("profile"))).toEqual({ kind: "profile" });
        expect(linkedDialog(new URLSearchParams("diamond"))).toEqual({ kind: "diamond" });
        expect(linkedDialog(new URLSearchParams("chit"))).toEqual({ kind: "chit" });
        expect(linkedDialog(new URLSearchParams("hof"))).toEqual({ kind: "leaderboard" });
    });

    test("is the profile on a section it names, if it's one a link can open", () => {
        expect(linkedDialog(new URLSearchParams("profile=chit"))).toEqual({
            kind: "profile",
            section: "chit",
        });
        expect(linkedDialog(new URLSearchParams("profile=nope"))).toEqual({ kind: "profile" });
    });

    test("is one of the CHIT dialog's views its value names", () => {
        expect(linkedDialog(new URLSearchParams("chit=earn"))).toEqual({ kind: "achievements" });
        expect(linkedDialog(new URLSearchParams("chit=earn%3Asent_text"))).toEqual({
            kind: "achievements",
            highlight: "sent_text",
        });
        expect(linkedDialog(new URLSearchParams("chit=insurance"))).toEqual({
            kind: "streak_insurance",
        });
        expect(linkedDialog(new URLSearchParams("chit=years"))).toEqual({ kind: "streak_years" });
        expect(linkedDialog(new URLSearchParams("chit=puzzle"))).toEqual({ kind: "puzzle" });
        expect(linkedDialog(new URLSearchParams("chit=puzzle%3Abridges"))).toEqual({
            kind: "puzzle",
            gameId: "bridges",
        });
        expect(linkedDialog(new URLSearchParams("chit=howto%3Abridges"))).toEqual({
            kind: "puzzle",
            gameId: "bridges",
            how: true,
        });
        expect(linkedDialog(new URLSearchParams("chit=howto"))).toEqual({
            kind: "puzzle",
            how: true,
        });
        expect(linkedDialog(new URLSearchParams("chit=calendar"))).toEqual({
            kind: "claim_history",
        });
        expect(linkedDialog(new URLSearchParams("chit=share%3Abridges"))).toEqual({
            kind: "puzzle_share",
            gameId: "bridges",
        });
        // sharing names the game whose result it shares
        expect(linkedDialog(new URLSearchParams("chit=share%3A"))).toEqual({ kind: "chit" });
        expect(linkedDialog(new URLSearchParams("chit=nope"))).toEqual({ kind: "chit" });
    });

    test("is none for a query without one", () => {
        expect(linkedDialog(new URLSearchParams("threads&open=true"))).toBeUndefined();
    });

    test("is one at a time, the profile first", () => {
        expect(linkedDialog(new URLSearchParams("hof&profile"))).toEqual({ kind: "profile" });
    });

    test("closes by dropping its param", () => {
        expect(linkedDialogParam({ kind: "leaderboard" })).toBe("hof");
        expect(linkedDialogParam({ kind: "profile" })).toBe("profile");
    });
});

describe("the linked dialog shown", () => {
    test("is the one the URL opens, but the CHIT dialog while CHIT is off", () => {
        expect(shownLinkedDialog({ kind: "chit" }, false)).toEqual({ kind: "chit" });
        expect(shownLinkedDialog({ kind: "chit" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "profile" }, true)).toEqual({ kind: "profile" });
        expect(shownLinkedDialog({ kind: "achievements" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "streak_insurance" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "streak_years" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "puzzle" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "puzzle_share", gameId: "tents" }, true)).toBeUndefined();
        expect(shownLinkedDialog({ kind: "claim_history" }, true)).toBeUndefined();
        expect(shownLinkedDialog(undefined, false)).toBeUndefined();
    });
});

describe("the dialogs shown of those open", () => {
    // #11196 invariant 1: a dialog that opened after the terms prompt would own Esc, Tab and focus
    test("are none while the user has the changed terms to accept, and all of them once they have", () => {
        const open: OpenDialogs = {
            linked: { kind: "diamond" },
            stack: [{ kind: "create_group", level: "group" }],
            prompt: { kind: "rules", request: { resolve: () => undefined } },
            recoveryEmail: "someone@example.com",
            appDialog: { kind: "not_found" },
        };
        expect(dialogsToShow(open, true)).toEqual({
            linked: undefined,
            stack: [],
            prompt: { kind: "none" },
            recoveryEmail: undefined,
            appDialog: undefined,
        });
        expect(dialogsToShow(open, false)).toBe(open);
    });
});

describe("opening a linked dialog", () => {
    test("adds its param to the query", () => {
        expect(openLinkedDialog(new URLSearchParams("threads"), { kind: "leaderboard" })).toBe(
            "?threads=&hof",
        );
        expect(openLinkedDialog(new URLSearchParams(""), { kind: "profile" })).toBe("?profile");
    });

    test("keeps the other params' values as they were written", () => {
        expect(openLinkedDialog(new URLSearchParams("?code=a%26b%3Dc"), { kind: "profile" })).toBe(
            "?code=a%26b%3Dc&profile",
        );
    });

    test("takes the place of the one showing", () => {
        expect(openLinkedDialog(new URLSearchParams("profile"), { kind: "diamond" })).toBe(
            "?diamond",
        );
        expect(openLinkedDialog(new URLSearchParams("hof&chit"), { kind: "profile" })).toBe(
            "?profile",
        );
    });

    test("opens the profile on a section with its value", () => {
        expect(
            openLinkedDialog(new URLSearchParams("chit"), { kind: "profile", section: "chit" }),
        ).toBe("?profile=chit");
        expect(
            openLinkedDialog(new URLSearchParams("profile"), { kind: "profile", section: "chit" }),
        ).toBe("?profile=chit");
    });

    test("opens a CHIT view in the CHIT dialog's place, and back again", () => {
        expect(openLinkedDialog(new URLSearchParams("chit"), { kind: "achievements" })).toBe(
            "?chit=earn",
        );
        expect(
            openLinkedDialog(new URLSearchParams(""), {
                kind: "achievements",
                highlight: "Partner quest",
            }),
        ).toBe("?chit=earn%3APartner%20quest");
        expect(openLinkedDialog(new URLSearchParams("chit=earn"), { kind: "chit" })).toBe("?chit");
        expect(openLinkedDialog(new URLSearchParams("chit"), { kind: "streak_years" })).toBe(
            "?chit=years",
        );
        expect(
            openLinkedDialog(new URLSearchParams("chit=insurance"), { kind: "streak_insurance" }),
        ).toBeUndefined();
        expect(
            openLinkedDialog(new URLSearchParams("chit"), {
                kind: "puzzle",
                gameId: "tents",
                how: true,
            }),
        ).toBe("?chit=howto%3Atents");
        expect(openLinkedDialog(new URLSearchParams("chit"), { kind: "claim_history" })).toBe(
            "?chit=calendar",
        );
        // how to play is another view of the same puzzle
        expect(
            openLinkedDialog(new URLSearchParams("chit=puzzle%3Atents"), {
                kind: "puzzle",
                gameId: "tents",
                how: true,
            }),
        ).toBe("?chit=howto%3Atents");
        // sharing a result takes the puzzle's place
        expect(
            openLinkedDialog(new URLSearchParams("chit=puzzle%3Atents"), {
                kind: "puzzle_share",
                gameId: "tents",
            }),
        ).toBe("?chit=share%3Atents");
        expect(linkedDialogParam({ kind: "puzzle_share", gameId: "tents" })).toBe("chit");
        // the same param, so closing any of them drops it
        expect(linkedDialogParam({ kind: "streak_insurance" })).toBe("chit");
    });

    test("is nothing when it's the one showing", () => {
        expect(
            openLinkedDialog(new URLSearchParams("profile"), { kind: "profile" }),
        ).toBeUndefined();
        expect(
            openLinkedDialog(new URLSearchParams("profile&diamond"), { kind: "profile" }),
        ).toBeUndefined();
    });
});

describe("the dialogs loaded ahead", () => {
    test("are the ones the user can open: a moderator's only for a platform moderator", () => {
        const built = Object.values(dialogs).filter((load) => load !== undefined);
        expect(dialogScreensAhead(true)).toEqual(built);
        expect(dialogScreensAhead(false)).toContain(dialogs.profile);
        expect(dialogScreensAhead(false)).not.toContain(dialogs.nca_filing);
    });
});

describe("the share picker's link", () => {
    // #11207 invariant 1, on v3 desktop: DialogHost reads the page's path, as page.js has it
    test("keeps an &, a + and a % in what was shared", () => {
        const shared = { title: "Q&A", text: "1 + 1 = 100%", url: "https://x.y/?a=1&b=c%2Bd" };
        expect(linkedDialog(rawQuery(`/chats${shareQuery(shared)}`))).toEqual({
            kind: "share",
            ...shared,
        });
    });

    test("carries what another app shared, and nothing from a value that isn't it", () => {
        const query = shareQuery({ title: "T", text: "Look at this", url: "https://x.y" });
        expect(linkedDialog(new URLSearchParams(query.slice(1)))).toEqual({
            kind: "share",
            title: "T",
            text: "Look at this",
            url: "https://x.y",
        });
        expect(linkedDialog(new URLSearchParams("share=not-json"))).toEqual({
            kind: "share",
            title: undefined,
            text: undefined,
            url: undefined,
        });
        // from the /share route itself, whose own kind isn't the dialog's
        const route = { kind: "share_route" as const, title: "T", text: "", url: "u" };
        expect(shareQuery(route)).toContain("?share=");
        // empty fields are left out, as the draft adds no blank line for them
        const empty = shareQuery({ title: "", text: "", url: "https://x.y" });
        expect(linkedDialog(new URLSearchParams(empty.slice(1)))).toMatchObject({
            kind: "share",
            text: undefined,
            url: "https://x.y",
        });
    });
});
