import { describe, expect, test, vi } from "vitest";
import { deleteIfNamed } from "./deleteByName";

// #10842 invariant 3: a delete is sent only after the typed name matches the chat's name
describe("deleting by name", () => {
    test("sends nothing until the typed name matches", () => {
        const remove = vi.fn();
        expect(deleteIfNamed("", "Book Club", remove)).toBe(false);
        expect(deleteIfNamed("Book", "Book Club", remove)).toBe(false);
        expect(deleteIfNamed("Book Club!", "Book Club", remove)).toBe(false);
        expect(remove).not.toHaveBeenCalled();
    });

    test("sends the delete once it matches, case and spaces around it aside", () => {
        const remove = vi.fn();
        expect(deleteIfNamed("  book club ", "Book Club", remove)).toBe(true);
        expect(remove).toHaveBeenCalledOnce();
    });
});
