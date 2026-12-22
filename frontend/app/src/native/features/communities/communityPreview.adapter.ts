import {
    i18nKey,
    isCompositeGate,
    previewHidesChannels,
    type AccessGate,
    type ChannelSummary,
    type CommunitySummary,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type ReadonlyMap,
    type ResourceKey,
} from "@client";
import { gateLeaves, gateShortfalls } from "@src/logic/access/gateEvaluation.svelte";
import type { GateLookups } from "@src/logic/access/gateValues";
import { recheckNotice } from "@src/logic/join/joinGate";
import { sheetRows, type SheetRow, type SheetRowState } from "../join/joinSheet.adapter";

// A community's preview (N8b PR 3, native plan 12 "Preview and join"): the Requirements card, each
// requirement joining asks for with the user's status. The rows are the requirements sheet's
// (joinSheet.adapter), so the card and the sheet never disagree; the card shows them all, met ones
// included, where the sheet moves past a level once it's met.

/**
 * A requirement's row on the card: the sheet's, with its status in words. `details`: the sheet's
 * detail, except a neuron's, which nobody confirms here, so it's what the gate asks for.
 */
export type RequirementRow = SheetRow & { status: ResourceKey; details: ResourceKey[] };

export type RequirementCard = {
    rows: RequirementRow[];
    /** Under the card: whether every requirement or any one lets you in, and how often members are re-checked. */
    notes: ResourceKey[];
};

const STATUS: Record<SheetRowState, string> = {
    met: "native.community.preview.met",
    pay: "native.community.preview.onJoin",
    short: "native.community.preview.notMet",
    todo: "native.community.preview.toDo",
};

/**
 * The card for the gate joining a community asks for (`accessGatesForCommunity`), with what the
 * client knows the user meets, their tokens, the nervous systems a neuron may be in, and whether this is a store build (as the sheet).
 */
export function requirementCard(
    gate: EnhancedAccessGate,
    meets: (gate: AccessGate) => boolean,
    tokens: ReadonlyMap<string, EnhancedTokenDetails>,
    nervousSystems: GateLookups["nervousSystems"],
    store: boolean,
): RequirementCard {
    const leaves = gateLeaves(gate).map((leaf) => ({ ...leaf, satisfied: meets(leaf) }));
    const shortfalls = gateShortfalls(gate, leaves, (ledger) => tokens.get(ledger)?.balance ?? 0n);
    const rows = sheetRows(leaves, tokens, nervousSystems, shortfalls, false, store).map((row) => ({
        ...row,
        status: i18nKey(STATUS[row.state]),
        details: row.limits ?? (row.detail === undefined ? [] : [row.detail]),
    }));
    const notes: ResourceKey[] = [];
    if (isCompositeGate(gate) && rows.length > 1) {
        notes.push(
            i18nKey(
                gate.operator === "and"
                    ? "native.community.preview.all"
                    : "native.community.preview.any",
            ),
        );
    }
    const recheck = recheckNotice(gate);
    if (recheck !== undefined) notes.push(recheck);
    return { rows, notes };
}

/**
 * The note under the preview's channels (the public ones it lists): it offers reading one before
 * joining only where the backend serves at least one of them to non-members.
 */
export function channelsNote(
    community: CommunitySummary,
    listed: Pick<ChannelSummary, "messagesVisibleToNonMembers">[],
): ResourceKey {
    return i18nKey(
        !previewHidesChannels(community) && listed.some((c) => c.messagesVisibleToNonMembers)
            ? "native.community.preview.channelsNote"
            : "native.community.preview.channelsNoteMembersOnly",
    );
}
