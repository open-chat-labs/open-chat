import {
    formatTokens,
    i18nKey,
    isCompositeGate,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type GateCheckFailedReason,
    type ReadonlyMap,
    type ResourceKey,
    type RulesToAccept,
} from "@client";
import {
    refusalNamesRequirement,
    type EvaluatedLeafGate,
} from "@src/logic/access/gateEvaluation.svelte";
import type { JoinStart } from "@src/logic/join/joinFlow.svelte";
import {
    gatePeriod,
    otherRequirement,
    recurringPaymentNotice,
    type GateChoice,
} from "@src/logic/join/joinGate";
import type { PreviewBar } from "@src/logic/join/previewBar";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What the join sheet opens on: the rules to agree to first, or the requirements to meet (with
 * the one the backend refused the join for, `refusal`, not met).
 */
export type JoinSheetStart =
    | { kind: "rules"; rules: RulesToAccept }
    | { kind: "gates"; gates: EnhancedAccessGate[]; refusal?: GateCheckFailedReason };

/**
 * What the sheet shows for a join's next step, if anything: the rules, the requirements, or the
 * requirements again with the one the backend refused the join for (when it names one shown;
 * otherwise a toast says why the join didn't go through).
 */
export function sheetStart(step: JoinStart): JoinSheetStart | undefined {
    switch (step.kind) {
        case "agree_to_rules":
            return { kind: "rules", rules: step.rules };
        case "evaluate_gates":
            return { kind: "gates", gates: step.gates };
        case "gate_check_failed":
            return refusalNamesRequirement(step.gates, step.reason)
                ? { kind: "gates", gates: step.gates, refusal: step.reason }
                : undefined;
        default:
            return undefined;
    }
}

// The requirements sheet (N8b PR 2, native plan 12 "Join sheet"): a gate's requirements as a
// checklist, one level at a time (GateEvaluation's), and what Join pays. What the user chose is
// recorded by logic/join's recordGateChoice, which approves the gates' own amounts; this says which
// leaves the user is paying for, never how much.

/**
 * A requirement's row. met: the app found it met (or the user confirmed it); pay: a payment the
 * user can afford, made on Join; short: a payment or balance their wallet can't cover; todo: not
 * met, and nothing here can meet it but Diamond (`getDiamond`).
 */
export type SheetRowState = "met" | "pay" | "short" | "todo";

export type SheetRow = {
    /** The leaf's `originalIndex`, which a payment is recorded by. */
    id: number;
    label: ResourceKey;
    detail: ResourceKey | undefined;
    state: SheetRowState;
    icon: string;
    /** The neuron row: only the user can say they hold one, by tapping it. */
    confirmable: boolean;
    /** Diamond isn't met: the row offers Get Diamond. */
    getDiamond: boolean;
    /** short: the token to top up, for the row's Receive. */
    receive?: { ledger: string; symbol: string };
    /** pay: what Join pays, for its label. */
    payment?: { amount: string; symbol: string };
};

function tokenRow(
    leaf: Extract<EvaluatedLeafGate, { kind: "payment_gate" | "token_balance_gate" }>,
    token: EnhancedTokenDetails,
    shortfalls: ReadonlyMap<number, bigint>,
    store: boolean,
): SheetRow {
    const pay = leaf.kind === "payment_gate";
    const needed = pay ? leaf.amount : leaf.minBalance;
    const amount = formatTokens(needed, token.decimals);
    const values = { amount, symbol: token.symbol };
    const state: SheetRowState = pay
        ? shortfalls.has(leaf.originalIndex)
            ? "short"
            : "pay"
        : leaf.satisfied && !shortfalls.has(leaf.originalIndex)
          ? "met"
          : "short";
    return {
        id: leaf.originalIndex,
        label: i18nKey(pay ? "native.join.sheet.pay" : "native.join.sheet.hold", values),
        detail:
            pay && state === "pay"
                ? i18nKey("native.join.sheet.charged")
                : state === "short" && pay
                  ? i18nKey("native.join.sheet.notEnough", { symbol: token.symbol })
                  : i18nKey("native.join.sheet.youHold", {
                        amount: formatTokens(token.balance, token.decimals),
                        symbol: token.symbol,
                    }),
        state,
        icon: pay ? "wallet" : "coins",
        confirmable: false,
        getDiamond: false,
        receive:
            state === "short" && !store
                ? { ledger: leaf.ledgerCanister, symbol: token.symbol }
                : undefined,
        payment: pay ? values : undefined,
    };
}

/**
 * The rows for a gate's leaves (GateEvaluation's), with the user's tokens and their balances. A
 * payment or balance is short when it's in `shortfalls` (GateEvaluation's: the payments on a
 * ledger counted together, and a balance after them). A requirement the backend refused the join
 * for (the leaf's `refused`) isn't met, saying so. A store build (`appStoreBuild`) moves no crypto and sells no
 * Diamond, as v2's store build: a payment can't be met in it, a Diamond row doesn't offer Get
 * Diamond, and a balance that's short doesn't offer Receive.
 */
export function sheetRows(
    leaves: EvaluatedLeafGate[],
    tokens: ReadonlyMap<string, EnhancedTokenDetails>,
    shortfalls: ReadonlyMap<number, bigint>,
    neuronConfirmed: boolean,
    store: boolean,
): SheetRow[] {
    const rows = leaves.map((leaf): SheetRow => {
        const base = { id: leaf.originalIndex, confirmable: false, getDiamond: false };
        switch (leaf.kind) {
            case "payment_gate":
                if (store) {
                    return {
                        ...base,
                        label: i18nKey("native.join.sheet.storePayment"),
                        detail: undefined,
                        state: "todo",
                        icon: "wallet",
                    };
                }
            // falls through
            case "token_balance_gate": {
                const token = tokens.get(leaf.ledgerCanister);
                if (token !== undefined) return tokenRow(leaf, token, shortfalls, store);
                break;
            }
            case "neuron_gate": {
                // the stake asked for, else the dissolve delay (days), as the old trees said them
                const detail =
                    leaf.minStakeE8s !== undefined
                        ? i18nKey("access.minStakeN", {
                              n: formatTokens(BigInt(leaf.minStakeE8s), 8),
                          })
                        : leaf.minDissolveDelay !== undefined
                          ? i18nKey("access.minDissolveDelayN", {
                                n: Math.round(leaf.minDissolveDelay / DAY_MS),
                            })
                          : undefined;
                return {
                    ...base,
                    label: i18nKey("access.neuronHolder"),
                    detail,
                    state: neuronConfirmed || leaf.satisfied ? "met" : "todo",
                    icon: "lock",
                    confirmable: true,
                };
            }
            case "diamond_gate":
            case "lifetime_diamond_gate": {
                const lifetime = leaf.kind === "lifetime_diamond_gate";
                return {
                    ...base,
                    label: i18nKey(
                        lifetime ? "access.lifetimeDiamondMember" : "access.diamondMember",
                    ),
                    detail: i18nKey(
                        leaf.satisfied
                            ? lifetime
                                ? "native.join.sheet.lifetimeYes"
                                : "native.join.sheet.diamondYes"
                            : "native.join.sheet.diamondNo",
                    ),
                    state: leaf.satisfied ? "met" : "todo",
                    icon: "diamond",
                    getDiamond: !leaf.satisfied && !store,
                };
            }
        }
        // a requirement only the app can check (CHIT, a referral …), a credential (which can't be
        // met), or a payment on a ledger the registry doesn't carry, which is offered no payment
        const requirement = otherRequirement(leaf);
        return {
            ...base,
            label: requirement.label,
            detail: requirement.detail,
            state: leaf.satisfied ? "met" : "todo",
            icon: requirement.icon,
        };
    });
    return rows.map(
        (row, i): SheetRow =>
            leaves[i].refused
                ? {
                      ...row,
                      state: "todo",
                      detail: i18nKey("access.refusedRequirement"),
                      confirmable: false,
                      payment: undefined,
                  }
                : row,
    );
}

/**
 * Whether a join takes the community and its channel together (a channel of a community being
 * previewed, or lapsed). The community canister then drops `compositeGateIndex` at both levels
 * and pulls each "any" gate's first payment with an allowance (`c2c_join_channel`), so the sheet
 * can't offer a pick there.
 */
export function joinsTogether(bar: PreviewBar): boolean {
    return (
        bar.community !== undefined &&
        bar.target.kind === "group" &&
        bar.target.chat.kind === "channel"
    );
}

/**
 * What Join does with the rows. All: every row met or paid, and every payment made. Any: one way
 * in, a requirement already met if there is one (nothing paid), else a payment. On a single-level
 * join (`pick`, not `together`) it's the payment the user picked (`picked`: its row's id), never
 * one they didn't (#8980); the user is asked to pick only between two or more ways in
 * (`pickable`: the payments they can afford, while there's also another one or a neuron to
 * confirm), and a lone payment is the one Join pays. On a community and channel joined together,
 * or without `pick`, it's the first payment the user can afford, the one the backend pulls
 * (joinsTogether). `chosen`: an "any" gate's way in, shown as picked. Not ready: Join can't be
 * pressed.
 */
export function sheetChoice(
    gate: EnhancedAccessGate,
    rows: SheetRow[],
    neuronConfirmed: boolean,
    pick?: { together: boolean; picked: number | undefined },
): {
    ready: boolean;
    choice: GateChoice;
    payments: NonNullable<SheetRow["payment"]>[];
    chosen: number | undefined;
    pickable: number[];
} {
    const any = isCompositeGate(gate) && gate.operator === "or";
    const met = rows.find((r) => r.state === "met");
    const pays = rows.filter((r) => r.state === "pay");
    const asks = pick !== undefined && !pick.together;
    const ways = pays.length + rows.filter((r) => r.confirmable).length;
    const pickable = asks && any && met === undefined && ways > 1 ? pays.map((r) => r.id) : [];
    const picked =
        pickable.length > 0
            ? pays.find((r) => r.id === pick?.picked)
            : !asks || ways === 1
              ? pays[0]
              : undefined;
    const chosen = any ? [met ?? picked].filter((r) => r !== undefined) : rows;
    const ready = chosen.length > 0 && chosen.every((r) => r.state === "met" || r.state === "pay");
    const paying = ready ? chosen.filter((r) => r.state === "pay") : [];
    return {
        ready,
        choice: { paid: paying.map((r) => r.id), neuronConfirmed },
        payments: paying.flatMap((r) => (r.payment === undefined ? [] : [r.payment])),
        chosen: any ? chosen[0]?.id : undefined,
        pickable,
    };
}

/**
 * How often a gate that expires checks its members again ("Members are re-checked every 30
 * days."), for the join sheet and the community preview's card. Undefined for one that doesn't.
 */
export function recheckNote(gate: EnhancedAccessGate): ResourceKey | undefined {
    const period = gatePeriod(gate);
    return (
        period &&
        i18nKey(`native.community.preview.recheck.${period.unit}`, { count: period.count })
    );
}

/**
 * The sheet's words around the rows: what to meet (`picking`: which way in is the user's to
 * pick), how often a gate that expires is checked again (`recheck`), Join's label and the note
 * under it. `recurring`: Join pays (`payments`) through a gate that expires, so the payment
 * recurs, said with how often before it's paid (#11205).
 */
export function sheetCopy(
    gate: EnhancedAccessGate,
    payments: NonNullable<SheetRow["payment"]>[],
    picking: boolean,
): {
    intro: ResourceKey;
    recheck: ResourceKey | undefined;
    recurring: ResourceKey | undefined;
    join: ResourceKey;
    icon: string;
    foot: ResourceKey;
} {
    const any = isCompositeGate(gate) && gate.operator === "or";
    return {
        intro: i18nKey(
            picking
                ? "native.join.sheet.introPick"
                : any
                  ? "native.join.sheet.introAny"
                  : "native.join.sheet.introAll",
        ),
        recheck: recheckNote(gate),
        recurring: payments.length > 0 ? recurringPaymentNotice(gate) : undefined,
        join:
            payments.length === 1
                ? i18nKey("native.join.sheet.payAndJoin", payments[0])
                : payments.length > 1
                  ? i18nKey("access.payAndJoin")
                  : i18nKey("joinGroup", undefined, gate.level, true),
        icon: payments.length > 0 ? "wallet" : "check",
        foot:
            payments.length > 0
                ? i18nKey("access.paymentDistributionMessage", undefined, gate.level, true)
                : i18nKey("native.join.sheet.leaveAnyTime"),
    };
}
