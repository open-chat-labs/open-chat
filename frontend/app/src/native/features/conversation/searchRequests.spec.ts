import { describe, expect, test, vi } from "vitest";
import {
    dropWaitingSearch,
    onSearchRequest,
    requestSearch,
    searchOnceOpen,
} from "./searchRequests";

describe("search requests", () => {
    test("open the search of the conversation for that chat", () => {
        const open = vi.fn();
        const other = vi.fn();
        const off = onSearchRequest("g1", open);
        const offOther = onSearchRequest("g2", other);
        expect(requestSearch("g1")).toBe(true);
        expect(open).toHaveBeenCalledOnce();
        expect(other).not.toHaveBeenCalled();
        off();
        offOther();
    });

    test("find no one once the conversation has gone", () => {
        const open = vi.fn();
        onSearchRequest("g1", open)();
        expect(requestSearch("g1")).toBe(false);
        expect(open).not.toHaveBeenCalled();
    });

    // a conversation that replaced another for the same chat keeps its registration when the old
    // one goes after it
    test("keep the latest conversation's when an older one unregisters", () => {
        const first = vi.fn();
        const second = vi.fn();
        const offFirst = onSearchRequest("g1", first);
        const offSecond = onSearchRequest("g1", second);
        offFirst();
        expect(requestSearch("g1")).toBe(true);
        expect(second).toHaveBeenCalledOnce();
        expect(first).not.toHaveBeenCalled();
        offSecond();
    });

    // #11488 invariant 3
    test("carry the words of /search, to that chat only", () => {
        const open = vi.fn();
        const other = vi.fn();
        const off = onSearchRequest("g1", open);
        const offOther = onSearchRequest("g2", other);
        requestSearch("g1", "cats");
        expect(open).toHaveBeenCalledExactlyOnceWith("cats");
        expect(other).not.toHaveBeenCalled();
        off();
        offOther();
    });

    test("wait for a conversation about to be opened, once", () => {
        const open = vi.fn();
        searchOnceOpen("g1", "cats");
        onSearchRequest("g1", open)();
        onSearchRequest("g1", open)();
        expect(open).toHaveBeenCalledExactlyOnceWith("cats");
    });

    test("are dropped when another conversation is opened first", () => {
        const open = vi.fn();
        const other = vi.fn();
        searchOnceOpen("g1", "cats");
        onSearchRequest("g2", other)();
        onSearchRequest("g1", open)();
        expect(other).not.toHaveBeenCalled();
        expect(open).not.toHaveBeenCalled();
    });

    test("are dropped when the user goes back before the conversation opens", () => {
        const open = vi.fn();
        searchOnceOpen("g1", "cats");
        dropWaitingSearch();
        onSearchRequest("g1", open)();
        expect(open).not.toHaveBeenCalled();
    });
});
