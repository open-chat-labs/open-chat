import type { MessageMatch } from "@client";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
    ChatSearch,
    rankedMatches,
    SEARCH_DEBOUNCE_MS,
    searchTerms,
    type ChatSearchOptions,
} from "./chatSearch.svelte";

const match = (messageIndex: number, score: number) => ({ messageIndex, score }) as MessageMatch;

describe("the matches shown", () => {
    test("are the good ones, newest first", () => {
        expect(rankedMatches([match(3, 10), match(9, 5), match(5, 1)])).toEqual([
            match(9, 5),
            match(3, 10),
        ]);
        expect(rankedMatches([])).toEqual([]);
    });
});

describe("what's searched for", () => {
    const lookup = (name: string) => ({ ann: "u1" })[name];

    test("in a group, an @name that names someone searches for them as a sender", () => {
        expect(searchTerms("@ann hello @bob", true, lookup)).toEqual({
            term: " hello @bob",
            mentions: ["u1"],
        });
    });

    test("in a DM, it's all words", () => {
        expect(searchTerms("@ann hello", false, lookup)).toEqual({
            term: "@ann hello",
            mentions: [],
        });
    });
});

describe("a search in a chat", () => {
    afterEach(() => vi.useRealTimers());

    function setup(found: MessageMatch[] | "failed" = [match(1, 4), match(7, 5), match(4, 3)]) {
        const options = {
            search: vi.fn(async () => (found === "failed" ? undefined : found)),
            group: false,
            lookup: () => undefined,
            onGoTo: vi.fn(),
        } satisfies ChatSearchOptions;
        return { search: new ChatSearch(options), options };
    }

    test("shows the newest match first, then steps to older and newer ones", async () => {
        const { search, options } = setup();
        await search.search("Hello");
        expect(options.search).toHaveBeenCalledWith("hello", []);
        expect(search.matches.map((m) => m.messageIndex)).toEqual([7, 4, 1]);
        expect(options.onGoTo).toHaveBeenLastCalledWith(7);
        expect(search.hasNewer).toBe(false);

        search.older(false);
        search.older(false);
        expect(options.onGoTo).toHaveBeenLastCalledWith(1);
        expect(search.hasOlder).toBe(false);
        // past the oldest it stops, or goes round when asked to
        search.older(false);
        expect(search.current).toBe(2);
        search.older(true);
        expect(options.onGoTo).toHaveBeenLastCalledWith(7);
        search.newer(true);
        expect(options.onGoTo).toHaveBeenLastCalledWith(1);
    });

    test("doesn't search a term too short, or the same text again", async () => {
        const { search, options } = setup();
        await search.search("hi");
        expect(options.search).not.toHaveBeenCalled();
        await search.search("hello");
        await search.search("hello");
        expect(options.search).toHaveBeenCalledTimes(1);
    });

    test("searches again for a search typed again after a shorter one", async () => {
        const { search, options } = setup();
        await search.search("hello");
        await search.search("he");
        await search.search("hello");
        expect(options.search).toHaveBeenCalledTimes(2);
    });

    test("waits for typing to pause", async () => {
        vi.useFakeTimers();
        const { search, options } = setup();
        search.typed("hel");
        search.typed("hello");
        expect(options.search).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
        expect(options.search).toHaveBeenCalledTimes(1);
        expect(options.search).toHaveBeenCalledWith("hello", []);
    });

    test("says when the chat had no matches, but not for a term too short or a failure", async () => {
        const none = setup([]);
        await none.search.search("hi");
        expect(none.search.noMatches).toBe(false);
        await none.search.search("hello");
        expect(none.search.noMatches).toBe(true);
        none.search.dispose();
        expect(none.search.noMatches).toBe(false);
        const some = setup();
        await some.search.search("hello");
        expect(some.search.noMatches).toBe(false);
        const failed = setup("failed");
        await failed.search.search("hello");
        expect(failed.search.noMatches).toBe(false);
    });

    test("a response to a search that ended comes to nothing, even for the same text", async () => {
        // chat A's search for "hello" is under way when the chat changes (the search ends) and
        // chat B's search for "hello" starts: A's answer, coming last, must not show in B
        const answers: ((found: MessageMatch[]) => void)[] = [];
        const options = {
            search: vi.fn(
                () => new Promise<MessageMatch[] | undefined>((resolve) => answers.push(resolve)),
            ),
            group: false,
            lookup: () => undefined,
            onGoTo: vi.fn(),
        } satisfies ChatSearchOptions;
        const search = new ChatSearch(options);
        const inA = search.search("hello");
        search.dispose();
        const inB = search.search("hello");
        expect(search.searching).toBe(true);
        answers[0]([match(9, 5)]);
        await inA;
        expect(search.matches).toEqual([]);
        expect(search.searching).toBe(true);
        expect(options.onGoTo).not.toHaveBeenCalledWith(9);
        answers[1]([match(2, 5)]);
        await inB;
        expect(search.matches.map((m) => m.messageIndex)).toEqual([2]);
        expect(search.searching).toBe(false);
        expect(options.onGoTo).toHaveBeenLastCalledWith(2);
    });

    test("says the words of what's shown, mentions taken out, as each match is shown", async () => {
        const terms: string[] = [];
        const options = {
            search: vi.fn(async () => [match(1, 4), match(7, 5)]),
            group: true,
            lookup: (name: string) => ({ ann: "u1" })[name],
            onGoTo: vi.fn(() => terms.push(search.term)),
        } satisfies ChatSearchOptions;
        const search = new ChatSearch(options);
        expect(search.term).toBe("");
        await search.search("@ann Hello");
        expect(search.term).toBe(" Hello");
        search.older(false);
        // a new search unmarks the old match with no words: they're the new search's only after
        expect(terms).toEqual(["", " Hello", " Hello"]);
        await search.search("hi");
        expect(search.term).toBe("");
        search.dispose();
        expect(search.term).toBe("");
    });

    test("a failed search shows nothing, and ending it unmarks the match", async () => {
        const { search, options } = setup("failed");
        await search.search("hello");
        expect(search.matches).toEqual([]);
        expect(search.searching).toBe(false);
        search.dispose();
        expect(options.onGoTo).toHaveBeenLastCalledWith(-1);
    });

    test("typing back to the last search drops the one waiting", async () => {
        vi.useFakeTimers();
        const { search, options } = setup();
        await search.search("hello");
        search.typed("hell");
        search.typed("hello");
        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
        expect(options.search).toHaveBeenCalledTimes(1);
        expect(search.searched("hello")).toBe(true);
    });

    test("ended and reopened, the same text is searched again", async () => {
        vi.useFakeTimers();
        const { search, options } = setup();
        search.typed("hello");
        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
        search.dispose();
        expect(search.searched("hello")).toBe(false);

        search.typed("hell");
        search.typed("hello");
        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
        expect(options.search).toHaveBeenCalledTimes(2);
        expect(options.search).toHaveBeenLastCalledWith("hello", []);
        expect(search.searched("hello")).toBe(true);
        expect(search.matches.map((m) => m.messageIndex)).toEqual([7, 4, 1]);
    });

    test("a search still under way when it ends shows nothing", async () => {
        let finish: (found: MessageMatch[]) => void = () => {};
        const options = {
            search: vi.fn(
                () => new Promise<MessageMatch[] | undefined>((resolve) => (finish = resolve)),
            ),
            group: false,
            lookup: () => undefined,
            onGoTo: vi.fn(),
        } satisfies ChatSearchOptions;
        const search = new ChatSearch(options);
        const searching = search.search("hello");
        search.dispose();
        finish([match(1, 4)]);
        await searching;
        expect(search.matches).toEqual([]);
        expect(search.searching).toBe(false);
        expect(options.onGoTo).toHaveBeenLastCalledWith(-1);
    });
});
