import type { CommunityMatch, GroupMatch, OpenChat } from "@client";
import { IDL } from "@icp-sdk/core/candid";
import { describe, expect, test, vi } from "vitest";
import {
    findCommunities,
    findGroups,
    VerificationForm,
    type VerificationProposalType,
} from "./verification.svelte";

const COMMUNITY = "rrkah-fqaaa-aaaaa-aaaaq-cai";
const GROUP = "ryjl3-tyaaa-aaaaa-aaaba-cai";

const community = {
    kind: "community_match",
    id: { kind: "community", communityId: COMMUNITY },
    name: "Community",
} as CommunityMatch;
const group = {
    kind: "group_match",
    chatId: { kind: "group_chat", groupId: GROUP },
    name: "Group",
} as GroupMatch;

function filled(type: VerificationProposalType): VerificationForm {
    const form = new VerificationForm(type);
    form.select(form.level === "community" ? community : group);
    return form;
}

// The function a verification runs, and the arguments it's given
function decoded(form: VerificationForm, record: Record<string, IDL.Type>) {
    const action = form.action();
    if (action === undefined) throw new Error("no action");
    const [args] = IDL.decode([IDL.Record(record)], action.payload);
    return [action.functionId, JSON.parse(JSON.stringify(args))];
}

describe("a proposal to verify a community or group", () => {
    // #11199 invariant 6
    test("runs its type's function on the community or group chosen, under the name typed", () => {
        const id = (text: string) => ({ __principal__: text });
        const { Principal, Text } = IDL;

        const verify = filled("set_community_verification");
        expect(decoded(verify, { community_id: Principal, name: Text })).toEqual([
            2006n,
            { community_id: id(COMMUNITY), name: "Community" },
        ]);
        const renamed = filled("set_group_verification");
        renamed.name = "New name";
        expect(decoded(renamed, { group_id: Principal, name: Text })).toEqual([
            2007n,
            { group_id: id(GROUP), name: "New name" },
        ]);
        expect(
            decoded(filled("revoke_community_verification"), { community_id: Principal }),
        ).toEqual([2008n, { community_id: id(COMMUNITY) }]);
        expect(decoded(filled("revoke_group_verification"), { group_id: Principal })).toEqual([
            2009n,
            { group_id: id(GROUP) },
        ]);
    });

    // #11199 invariant 7
    test("gives no action with nothing chosen, or a name of the wrong length", () => {
        const form = filled("set_group_verification");
        for (const name of ["ab", "a".repeat(26)]) {
            form.name = name;
            expect([form.valid, form.action()]).toEqual([false, undefined]);
        }
        form.select(undefined);
        expect([form.valid, form.action()]).toEqual([false, undefined]);
    });

    test("a search that can't be asked is told apart from one that finds nothing", async () => {
        const searchGroups = vi.fn<OpenChat["searchGroups"]>();
        searchGroups.mockResolvedValueOnce({ kind: "success", matches: [], total: 0 });
        expect((await findGroups({ searchGroups }, "x"))?.matches).toEqual([]);
        searchGroups.mockRejectedValueOnce(new Error("offline"));
        expect(await findGroups({ searchGroups }, "x")).toBeUndefined();
        const exploreCommunities = vi.fn<OpenChat["exploreCommunities"]>();
        exploreCommunities.mockResolvedValueOnce({ kind: "offline" });
        expect(await findCommunities({ exploreCommunities }, "x")).toBeUndefined();
    });
});
