import type { Proposal } from "@shared";
import { beforeEach, describe, expect, test } from "vitest";
import { FilteredProposals } from "./filteredProposals.svelte";

const proposal = (topic: number) => ({ kind: "nns", topic }) as Proposal;

describe("a proposals group's filters", () => {
    beforeEach(() => localStorage.clear());

    // what a reload reads back
    const collapsed = (topics: number[]) => {
        const reloaded = FilteredProposals.fromStorage("gov");
        return topics.filter((topic) => reloaded.isCollapsed(1n, proposal(topic)));
    };

    test("#11200 invariant 1: a type switched off is collapsed, and stays so after a reload", () => {
        const filters = FilteredProposals.fromStorage("gov");
        filters.toggleFilter(4);
        expect(filters.isCollapsed(1n, proposal(4))).toBe(true);
        expect(filters.isCollapsed(1n, proposal(5))).toBe(false);
        expect(collapsed([4, 5])).toEqual([4]);
    });

    test("#11200 invariant 2: Disable all and Enable all change every type at once", () => {
        const filters = FilteredProposals.fromStorage("gov");
        filters.disableAll([4, 5, 6]);
        expect(collapsed([4, 5, 6])).toEqual([4, 5, 6]);
        filters.enableAll();
        expect(collapsed([4, 5, 6])).toEqual([]);
    });

    test("one proposal can be collapsed and expanded again, whatever its type's filter", () => {
        const filters = FilteredProposals.fromStorage("gov");
        filters.toggleFilter(4);
        filters.toggleMessageExpansion(1n, true);
        filters.toggleMessageExpansion(2n, false);
        expect(filters.isCollapsed(1n, proposal(4))).toBe(false);
        expect(filters.isCollapsed(3n, proposal(4))).toBe(true);
        expect(filters.isCollapsed(2n, proposal(5))).toBe(true);
        filters.toggleMessageExpansion(2n, true);
        expect(filters.isCollapsed(2n, proposal(5))).toBe(false);
    });
});
