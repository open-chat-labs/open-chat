import { CHAT_LEDGER, ownReplica, sendChat, sendIcp } from "../replica/replica.mjs";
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

/** Gives `user` `chat` whole CHAT of the suite's replica's test CHAT, as `fundIcp` does ICP. */
export async function fundChat(user: User, chat: number): Promise<void> {
    if (!ownReplica) throw new Error("Funding a user needs the suite's own replica (npm run seed)");
    const principal = await user.page.evaluate(() => window.__ocTest!.client.OcIdentityPrincipal);
    sendChat(principal, BigInt(chat) * 100_000_000n);
}

/** `user`'s ICP balance in e8s, fetched afresh. */
export function icpBalance(user: User): Promise<bigint> {
    return balanceOf(user, ICP_LEDGER);
}

/** `user`'s CHAT balance in e8s, fetched afresh. */
export function chatBalance(user: User): Promise<bigint> {
    return balanceOf(user, CHAT_LEDGER);
}

async function balanceOf(user: User, ledger: string): Promise<bigint> {
    // a page just opened has no client yet
    await user.page.waitForFunction(() => window.__ocTest !== undefined);
    const e8s = await user.page.evaluate(
        async (ledger) =>
            (await window.__ocTest!.client.refreshAccountBalance(ledger, false))?.toString(),
        ledger,
    );
    if (e8s === undefined) throw new Error(`couldn't read the balance on ${ledger}`);
    return BigInt(e8s);
}
