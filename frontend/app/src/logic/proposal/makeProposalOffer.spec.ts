import type { ChatSummary, NervousSystemDetails, OpenChat } from "@client";
import { describe, expect, test } from "vitest";
import { makeProposalTo } from "./makeProposalOffer";

const chat = (subtype: object | undefined) =>
    ({ kind: "group_chat", id: { kind: "group_chat", groupId: "g" }, subtype }) as ChatSummary;
const proposals = chat({ kind: "governance_proposals", governanceCanisterId: "gov" });

function client({ enabled = true, readOnly = false } = {}) {
    const sns = { submittingProposalsEnabled: enabled } as NervousSystemDetails;
    return {
        isChatReadOnly: () => readOnly,
        tryGetNervousSystem: (id) => (id === "gov" ? sns : undefined),
    } satisfies Pick<OpenChat, "isChatReadOnly" | "tryGetNervousSystem">;
}

// #11199 invariant 1: Make proposal is offered only in a proposals group whose nervous system
// accepts proposals, and never in a store build
describe("where a proposal can be made (#11199 invariant 1)", () => {
    test("in a proposals group whose nervous system takes proposals, and in no other chat", () => {
        expect(makeProposalTo(client(), proposals, false)).toBeDefined();
        expect(makeProposalTo(client({ enabled: false }), proposals, false)).toBeUndefined();
        expect(makeProposalTo(client(), chat(undefined), false)).toBeUndefined();
        const unknown = chat({ kind: "governance_proposals", governanceCanisterId: "other" });
        expect(makeProposalTo(client(), unknown, false)).toBeUndefined();
    });

    test("not by someone only previewing the group, or suspended", () => {
        expect(makeProposalTo(client({ readOnly: true }), proposals, false)).toBeUndefined();
    });

    test("never in an app store build", () => {
        expect(makeProposalTo(client(), proposals, true)).toBeUndefined();
    });
});
