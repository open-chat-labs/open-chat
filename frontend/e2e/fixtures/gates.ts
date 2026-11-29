import { ICP_LEDGER } from "./money";

// Access gates as the client takes them (openchat-shared domain/access), for createPublicGroup.
// Amounts are strings of e8s: createGroup makes them bigints in the page.

const ICP_FEE = "10000";

export const diamondGate = { kind: "diamond_gate" };

/** Pay `icp` to join. */
export const paymentGate = (icp: number) => ({
    kind: "payment_gate",
    ledgerCanister: ICP_LEDGER,
    amount: String(Math.round(icp * 1e8)),
    fee: ICP_FEE,
});

/** Hold at least `icp` to join. */
export const balanceGate = (icp: number) => ({
    kind: "token_balance_gate",
    ledgerCanister: ICP_LEDGER,
    minBalance: String(Math.round(icp * 1e8)),
});
