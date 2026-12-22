import { expect, test } from "vitest";
import { communityDetailsUpdatesResponse } from "./mappersV2";

// The community's summary is compared with it to tell whether it says the rules held are accepted
// (the client's `syncedSinceRules`, #10954): the time of the query would always be later
test("updated details are as of their last change, not the time of the query", () => {
    expect(
        communityDetailsUpdatesResponse({ Success: { timestamp: 9n, last_updated: 5n } }),
    ).toMatchObject({ kind: "success", lastUpdated: 5n });
});
