import {
    ANON_USER_ID,
    anonymousUser,
    currentUserStore,
    localUpdates,
    routeStore,
    type CommunityIdentifier,
    type CommunitySummary,
} from "@client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { RouteCommunitySelection } from "./selectRouteCommunity";

const community = (communityId: string): CommunityIdentifier => ({
    kind: "community",
    communityId,
});

const signIn = (userId: string) => currentUserStore.set({ ...anonymousUser(), userId });
const goTo = (id: string) =>
    routeStore.set({
        kind: "selected_community_route",
        scope: { kind: "community", id: community(id) },
        communityId: community(id),
    });

describe("RouteCommunitySelection", () => {
    let selection: RouteCommunitySelection;
    let lookups: number;

    beforeEach(() => {
        selection = new RouteCommunitySelection();
        lookups = 0;
        signIn("me");
    });

    afterEach(() => {
        routeStore.set({ kind: "home_route", scope: { kind: "none" } });
        localUpdates.removeCommunityPreview(community("open"));
        currentUserStore.set(anonymousUser());
    });

    // selects the route's community, with a client whose lookup does `lookup` and previews it or not
    function select(id: string, lookup: () => void = () => {}, previews = false) {
        goTo(id);
        const setSelectedCommunity = async () => {
            lookups++;
            lookup();
            return previews;
        };
        return selection.select({ setSelectedCommunity }, community(id));
    }

    test("Invariant 1 (#11088): no access for a guest, or for someone else, isn't said to who signs in", async () => {
        signIn(ANON_USER_ID);
        expect(await select("mine")).toBe("undecided");
        expect(await select("mine", () => signIn("me"))).toBe("undecided");
        expect(await select("mine", () => signIn("someone else"))).toBe("undecided");
    });

    test("Invariant 2 (#11088): one the viewer can't see is looked up again as them, and said to be so", async () => {
        signIn(ANON_USER_ID);
        await select("hidden");
        signIn("me");
        expect(await select("hidden")).toBe("not_found");
        expect(lookups).toBe(2);
    });

    test("one the user has left isn't said to be missing", async () => {
        expect(await select("left", () => goTo("other"))).toBe("undecided");
    });

    test("one that's there isn't loaded again for the account a guest makes", async () => {
        signIn(ANON_USER_ID);
        const preview = () =>
            localUpdates.addCommunityPreview({
                kind: "community",
                id: community("open"),
            } as CommunitySummary);
        expect(await select("open", preview, true)).toBe("previewed");
        signIn("me");
        expect(await select("open")).toBe("selected");
        expect(lookups).toBe(1);
        // until the chats start afresh, as for someone who signs in to their account
        selection.reset();
        expect(await select("open")).toBe("selected");
        expect(lookups).toBe(2);
    });
});
