import {
    ROLE_NONE,
    type AccessGate,
    type CommunitySummary,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type NervousSystemDetails,
} from "@client";
import { describe, expect, test } from "vitest";
import { channelsNote, requirementCard } from "./communityPreview.adapter";

const icp = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const tokens = new Map([
    [
        icp,
        {
            ledger: icp,
            symbol: "ICP",
            decimals: 8,
            balance: 10n ** 10n,
            transferFee: 10_000n,
        } as EnhancedTokenDetails,
    ],
]);

function community(gate: AccessGate, expiry?: bigint): EnhancedAccessGate {
    return { ...gate, level: "community", collectionName: "DAO Builders", expiry };
}

describe("a community's preview (#10375)", () => {
    test("invariant 9: the Requirements card shows every requirement, met ones included, with the sheet's status", () => {
        const gate = community(
            {
                kind: "composite_gate",
                operator: "and",
                gates: [
                    { kind: "diamond_gate" },
                    { kind: "token_balance_gate", ledgerCanister: icp, minBalance: 100n },
                    {
                        kind: "payment_gate",
                        ledgerCanister: icp,
                        amount: 300_000_000n,
                        fee: 10_000n,
                    },
                ],
            },
            7n * 24n * 60n * 60n * 1000n,
        );
        // a Diamond member holding enough: the gate's met but for the payment
        const card = requirementCard(
            gate,
            (g) => g.kind !== "payment_gate",
            tokens,
            new Map(),
            false,
        );
        expect(card.rows.map((r) => [r.state, r.status.key])).toEqual([
            ["met", "native.community.preview.met"],
            ["met", "native.community.preview.met"],
            ["pay", "native.community.preview.onJoin"],
        ]);
        expect(card.notes.map((n) => n.key)).toEqual([
            "native.community.preview.all",
            "native.community.preview.recheck.week",
        ]);

        // all of it met, it still lists them
        expect(requirementCard(gate, () => true, tokens, new Map(), false).rows).toHaveLength(3);
    });

    // #11205: nobody confirms anything on the card, so it doesn't speak for the reader
    test("a neuron requirement says what the gate asks for, not the words the sheet has confirmed", () => {
        const nervousSystems = new Map([
            [
                "gov",
                {
                    token: { name: "OpenChat", symbol: "CHAT", decimals: 8 },
                } as NervousSystemDetails,
            ],
        ]);
        const gate = community({
            kind: "neuron_gate",
            governanceCanister: "gov",
            minStakeE8s: 20_00000000,
        });
        const [row] = requirementCard(gate, () => false, tokens, nervousSystems, false).rows;
        expect(row.label.key).toBe("access.tokenNeuronHolder");
        expect(row.details.map((d) => d.key)).toEqual(["native.groupSettings.gates.stakeEntry"]);
    });
});

describe("the note under a community preview's channels (#11118)", () => {
    const previewed = (isPublic: boolean, gate: AccessGate) =>
        ({
            kind: "community",
            id: { kind: "community", communityId: "c" },
            public: isPublic,
            membership: { role: ROLE_NONE, lapsed: false },
            gateConfig: { gate, expiry: undefined },
        }) as CommunitySummary;
    const payment: AccessGate = {
        kind: "payment_gate",
        ledgerCanister: icp,
        amount: 300_000_000n,
        fee: 10_000n,
    };
    const open = { messagesVisibleToNonMembers: true };
    const hidden = { messagesVisibleToNonMembers: false };

    test("invariant 1: it never offers reading the channels when the backend serves them to members only", () => {
        const membersOnly = "native.community.preview.channelsNoteMembersOnly";
        expect(channelsNote(previewed(false, { kind: "no_gate" }), [open]).key).toBe(membersOnly);
        expect(channelsNote(previewed(true, payment), [open]).key).toBe(membersOnly);
    });

    test("invariant 1: it never offers reading the channels when each of them hides its messages from non-members", () => {
        expect(channelsNote(previewed(true, { kind: "no_gate" }), [hidden, hidden]).key).toBe(
            "native.community.preview.channelsNoteMembersOnly",
        );
    });

    test("it offers reading them in any other public community, if one can be read", () => {
        const readable = "native.community.preview.channelsNote";
        expect(channelsNote(previewed(true, { kind: "no_gate" }), [hidden, open]).key).toBe(
            readable,
        );
        expect(channelsNote(previewed(true, { kind: "diamond_gate" }), [open]).key).toBe(readable);
    });
});
