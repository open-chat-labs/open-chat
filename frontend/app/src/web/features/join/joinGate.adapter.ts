import {
    i18nKey,
    isCompositeGate,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type ReadonlyMap,
    type ResourceKey,
} from "@client";
import type { Gate } from "@openchat/ui/src/features/components/JoinGateDialog.svelte";
import type { WalletToken } from "@openchat/ui/src/lib/types";
import type { EvaluatedLeafGate } from "@src/logic/access/gateEvaluation.svelte";
import type { GateLookups } from "@src/logic/access/gateValues";
import {
    neuronRequirement,
    otherRequirement,
    recheckNotice,
    recurringPaymentNotice,
} from "@src/logic/join/joinGate";
import { diamondWalletTokens, units } from "../diamond/diamond.adapter";

// JoinGateDialog's props for the gate being evaluated (one level: the community's, then the
// channel's). Each row's id is its leaf's `originalIndex`, which the dialog hands back with a
// payment, so the payment approved is the gate's own amount (logic/join/joinGate), never the
// dialog's number. A requirement the dialog has no row of its own for shows as `other`, met or
// not as the app found it. A requirement the backend refused the join for (the leaf's `refused`)
// shows not met, saying so.

export type JoinGateProps = {
    community: { name: string };
    /** "Join channel", "Join community" …: the gate's level. */
    title: string;
    rule: "all" | "any";
    gates: Gate[];
    tokens: WalletToken[];
    /** The gate is checked again: the text saying so and how often (logic/join/joinGate). */
    recheckNotice: string | undefined;
    /** The gate's payments recur: the text saying so and how often (logic/join/joinGate). */
    recurring: string | undefined;
};

/** A row's id, for the leaf it shows. */
export function rowId(leaf: EvaluatedLeafGate): string {
    return String(leaf.originalIndex);
}

function other(leaf: EvaluatedLeafGate, text: (key: ResourceKey) => string): Gate {
    const requirement = otherRequirement(leaf);
    return {
        kind: "other",
        id: rowId(leaf),
        label: text(requirement.label),
        detail: requirement.detail === undefined ? undefined : text(requirement.detail),
        met: leaf.satisfied,
        icon: requirement.icon,
    };
}

function refusedRow(leaf: EvaluatedLeafGate, gate: Gate, text: (key: ResourceKey) => string): Gate {
    return leaf.refused ? { ...gate, refused: text(i18nKey("access.refusedRequirement")) } : gate;
}

function row(
    leaf: EvaluatedLeafGate,
    tokens: ReadonlyMap<string, EnhancedTokenDetails>,
    nervousSystems: GateLookups["nervousSystems"],
    text: (key: ResourceKey) => string,
    shortfalls: ReadonlyMap<number, bigint>,
): Gate {
    const id = rowId(leaf);
    switch (leaf.kind) {
        case "payment_gate": {
            const token = tokens.get(leaf.ledgerCanister);
            const shortfall = shortfalls.get(leaf.originalIndex);
            return token === undefined
                ? other(leaf, text)
                : {
                      kind: "pay",
                      id,
                      symbol: token.symbol,
                      ledger: token.ledger,
                      amount: units(leaf.amount, token.decimals),
                      ...(shortfall === undefined
                          ? {}
                          : { short: units(shortfall, token.decimals) }),
                  };
        }
        case "token_balance_gate": {
            const token = tokens.get(leaf.ledgerCanister);
            const shortfall = shortfalls.get(leaf.originalIndex);
            return token === undefined
                ? other(leaf, text)
                : {
                      kind: "balance",
                      id,
                      symbol: token.symbol,
                      ledger: token.ledger,
                      amount: units(leaf.minBalance, token.decimals),
                      ...(shortfall === undefined
                          ? {}
                          : { short: units(shortfall, token.decimals) }),
                  };
        }
        case "neuron_gate": {
            const { label, limits, confirm } = neuronRequirement(leaf, nervousSystems);
            return {
                kind: "neuron",
                id,
                label: text(label),
                detail: limits.length > 0 ? limits.map(text).join(" · ") : undefined,
                confirm: confirm && text(confirm),
            };
        }
        case "lifetime_diamond_gate":
            return { kind: "diamond", id };
        case "diamond_gate":
            return { kind: "diamond", id, lifetime: false };
        default:
            return other(leaf, text);
    }
}

/**
 * The dialog's props for a gate and its leaves (GateEvaluation's), with the user's tokens and the
 * nervous systems a neuron requirement may name. A
 * payment or balance in `shortfalls` (GateEvaluation's: the payments on a ledger counted
 * together, and a balance after them) shows as short by that much, so the dialog doesn't offer a
 * join the wallet can't pay for or that would leave a balance short.
 */
export function joinGateProps(
    gate: EnhancedAccessGate,
    leaves: EvaluatedLeafGate[],
    tokens: ReadonlyMap<string, EnhancedTokenDetails>,
    nervousSystems: GateLookups["nervousSystems"],
    text: (key: ResourceKey) => string,
    shortfalls: ReadonlyMap<number, bigint>,
): JoinGateProps {
    const ledgers = new Set(
        leaves.flatMap((l) =>
            l.kind === "payment_gate" || l.kind === "token_balance_gate" ? [l.ledgerCanister] : [],
        ),
    );
    const held = [...ledgers].flatMap((ledger) => tokens.get(ledger) ?? []);
    const recheck = recheckNotice(gate);
    const recurring = recurringPaymentNotice(gate);
    return {
        community: { name: gate.collectionName },
        title: text(i18nKey("joinGroup", undefined, gate.level, true)),
        rule: isCompositeGate(gate) && gate.operator === "or" ? "any" : "all",
        gates: leaves.map((leaf) =>
            refusedRow(leaf, row(leaf, tokens, nervousSystems, text, shortfalls), text),
        ),
        tokens: diamondWalletTokens(held),
        recheckNotice: recheck && text(recheck),
        recurring: recurring && text(recurring),
    };
}

/** The leaves the dialog's payments are for (`paid`'s ids), as GateChoice's indexes. */
export function paidLeaves(paid: { id?: string }[]): number[] {
    return paid.flatMap((p) => (p.id === undefined ? [] : [Number(p.id)]));
}
