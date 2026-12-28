import { CHAT_LEDGER } from "../replica/replica.mjs";
import { ICP_LEDGER } from "./money";

// Access gates as the client takes them (openchat-shared domain/access), for the group,
// community and channel fixtures.

const ICP_FEE = 10_000n;
const CHAT_FEE = 100_000n;

export const diamondGate = { kind: "diamond_gate" };

export const lifetimeDiamondGate = { kind: "lifetime_diamond_gate" };

/** No one can join. */
export const lockedGate = { kind: "locked_gate" };

/** Pay `icp` to join. */
export const paymentGate = (icp: number) => ({
    kind: "payment_gate",
    ledgerCanister: ICP_LEDGER,
    amount: BigInt(Math.round(icp * 1e8)),
    fee: ICP_FEE,
});

/** Pay `chat` CHAT to join. */
export const chatPaymentGate = (chat: number) => ({
    kind: "payment_gate",
    ledgerCanister: CHAT_LEDGER,
    amount: BigInt(Math.round(chat * 1e8)),
    fee: CHAT_FEE,
});

/** Have earned at least `minEarned` CHIT. */
export const chitGate = (minEarned: number) => ({ kind: "chit_earned_gate", minEarned });

/** Meet every one of `gates`. */
export const allOf = (...gates: Record<string, unknown>[]) => ({
    kind: "composite_gate",
    operator: "and",
    gates,
});

/** Meet any one of `gates`. */
export const anyOf = (...gates: Record<string, unknown>[]) => ({
    kind: "composite_gate",
    operator: "or",
    gates,
});

/** Hold at least `icp` to join. */
export const balanceGate = (icp: number) => ({
    kind: "token_balance_gate",
    ledgerCanister: ICP_LEDGER,
    minBalance: BigInt(Math.round(icp * 1e8)),
});
