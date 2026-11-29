import { ownReplica, sendIcp } from "../replica/replica.mjs";
import type { User } from "./users";

/** The ICP ledger, on the local replica as on mainnet. */
export const ICP_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";

/**
 * Gives `user` `icp` of the suite's replica's test ICP, sent to their wallet from the replica's own
 * dfx identity. Only on the suite's replica: a developer's own replica's ICP is left alone.
 */
export async function fundIcp(user: User, icp: number): Promise<void> {
    if (!ownReplica) throw new Error("Funding a user needs the suite's own replica (npm run seed)");
    const account = await user.page.evaluate(
        async () => (await window.__ocTest!.client.getCurrentUser()).cryptoAccount!,
    );
    sendIcp(account, icp);
}

/** `user`'s ICP balance in e8s, fetched afresh. */
export async function icpBalance(user: User): Promise<bigint> {
    const e8s = await user.page.evaluate(
        async (ledger) =>
            (await window.__ocTest!.client.refreshAccountBalance(ledger, false))?.toString(),
        ICP_LEDGER,
    );
    if (e8s === undefined) throw new Error("couldn't read the ICP balance");
    return BigInt(e8s);
}
