import { allUsersStore, FIND_MEMBERS_DELAY_MS, type UserOrUserGroup } from "@client";
import { flushSync } from "svelte";
import { UserArgSearch } from "./userArgSearch.svelte";

const user = (username: string) =>
    ({ kind: "user", userId: `id_${username}`, username }) as UserOrUserGroup;

describe("who a bot command's user argument can be", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    // Invariant 2 (#11047): anyone who can be picked in the old UIs can be found
    test("is looked for among the members the chat doesn't hold, and shown once found", () => {
        const lookup: Record<string, UserOrUserGroup> = { bob: user("bob") };
        const search = new UserArgSearch({
            getUserLookupForMentions: () => lookup,
            findMembersToMention: async (prefix) => {
                if (!"alice".startsWith(prefix)) return;
                lookup.alice = user("alice");
                allUsersStore.set(new Map());
            },
        });
        let shown: string[] = [];
        const stop = $effect.root(() => {
            $effect(() => {
                shown = search.found(0, "me").map((u) => u.username);
            });
        });
        search.type(0, "@ali");
        flushSync();
        expect(shown).toEqual([]);
        vi.advanceTimersByTime(FIND_MEMBERS_DELAY_MS);
        flushSync();
        expect(shown).toEqual(["alice"]);
        stop();
    });

    // Invariant 2 (#11047), where more groups match than the list has room for
    test("isn't crowded out by user groups", () => {
        const lookup: Record<string, UserOrUserGroup> = { alice: user("alice") };
        for (let id = 0; id < 300; id++) {
            lookup[id] = { kind: "user_group", id, name: `al${id}` } as UserOrUserGroup;
        }
        const search = new UserArgSearch({
            getUserLookupForMentions: () => lookup,
            findMembersToMention: async () => {},
        });
        search.type(0, "al");
        expect(search.found(0, "me").map((u) => u.username)).toEqual(["alice"]);
    });
});
