import type { CommunityMatch, OpenChat } from "@client";
import { communitySearchState } from "@src/stores/search.svelte";
import { expect, test, vi } from "vitest";
import { EXPLORE_PAGE_SIZE } from "./explore.adapter";
import { exploreFirstPage, exploreNextPage } from "./exploreFeed";

const total = EXPLORE_PAGE_SIZE + 2;
const ids = Array.from({ length: total }, (_, i) => `c${i}`);
const ranking = ids.map(
    (communityId) => ({ id: { kind: "community", communityId } }) as CommunityMatch,
);

test("Explore loads its communities a page at a time, and asks for no more once it has them all", async () => {
    const exploreCommunities = vi.fn<OpenChat["exploreCommunities"]>(async (_term, page, size) => ({
        kind: "success",
        matches: ranking.slice(page * size, (page + 1) * size),
        total,
    }));
    const client = { exploreCommunities };
    const query = { text: "rust", languages: ["fr"] };
    const held = () => communitySearchState.results.map((c) => c.id.communityId);

    await exploreFirstPage(client, query, 1);
    expect(held()).toEqual(ids.slice(0, EXPLORE_PAGE_SIZE));

    expect(await exploreNextPage(client, query, 1)).toBe("success");
    expect(exploreCommunities).toHaveBeenLastCalledWith("rust", 1, EXPLORE_PAGE_SIZE, 1, ["fr"]);
    expect(held()).toEqual(ids);

    expect(exploreNextPage(client, query, 1)).toBeUndefined();
    expect(exploreCommunities).toHaveBeenCalledTimes(2);
});
