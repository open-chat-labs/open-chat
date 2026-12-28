import { describe, expect, test } from "vitest";
import { selectedChannelRoute, shareRoute } from "./routes";

function ctx(channelId: string): PageJS.Context {
    return {
        params: { communityId: "community", channelId },
        querystring: "",
    } as PageJS.Context;
}

describe("selectedChannelRoute", () => {
    // Rollbar #32144 / #32091: a non-numeric channel id threw from BigInt and took down the app
    test("a channel id that isn't an integer shows the community instead of throwing", () => {
        for (const fav of [false, true]) {
            const route = selectedChannelRoute(fav)(ctx("example.com"));
            expect(route.kind).toBe("selected_community_route");
        }
    });
});

describe("shareRoute", () => {
    // #11207 invariant 1
    test("a shared link arrives whole, with the & and + in it", () => {
        const shared = { title: "Q&A", text: "1 + 1 = 100%?", url: "https://x.y/?a=1&b=c%2Bd#e" };
        const query = new URLSearchParams(shared).toString();
        // as page.js has them: the path as it came, the query string decoded
        const ctx = {
            path: `/share/?${query}`,
            querystring: decodeURIComponent(query.replace(/\+/g, " ")),
        } as PageJS.Context;
        expect(shareRoute(ctx)).toMatchObject({ kind: "share_route", ...shared });
    });
});
