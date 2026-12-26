import type { OpenChat } from "@client";
import { expect, test, vi } from "vitest";
import { botSearchTerm, findBots } from "./findBots";

// #11199 invariant 13: the user index leaves out unpublished bots only when it's given no location
test("a bot to remove is looked for among the published ones, whoever owns them", async () => {
    const exploreBots = vi.fn<OpenChat["exploreBots"]>(async () => ({
        kind: "success",
        matches: [],
        total: 0,
    }));
    await findBots({ exploreBots }, botSearchTerm(" a "));
    await findBots({ exploreBots }, botSearchTerm(" dice "));

    expect(exploreBots.mock.calls).toEqual([
        [undefined, 0, 50, undefined, false],
        ["dice", 0, 50, undefined, false],
    ]);
});
