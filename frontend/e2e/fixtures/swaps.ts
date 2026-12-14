import { expect } from "@playwright/test";
import { CHAT_LEDGER } from "../replica/replica.mjs";
import { ICP_LEDGER } from "./money";
import type { User } from "./users";

/**
 * Posts an offer of 0.5 ICP for 1 CHAT in `author`'s direct chat with `userId`, through their
 * client: the setup for specs about taking one. Making one in the builder is its own spec. The
 * author is a Diamond member with the ICP, and has the chat open.
 */
export async function postSwapOffer(
    author: User,
    userId: string,
    expiresInMs: number,
): Promise<void> {
    const outcome = await author.page.evaluate(
        async ({ userId, expiresInMs, icp, chat }) =>
            window.__ocTest!.client.sendContent(
                { chatId: { kind: "direct_chat", userId } },
                {
                    kind: "p2p_swap_content_initial",
                    token0: { ledger: icp, symbol: "ICP", decimals: 8, fee: 10_000n },
                    token1: { ledger: chat, symbol: "CHAT", decimals: 8, fee: 100_000n },
                    token0Amount: 50_000_000n,
                    token1Amount: 100_000_000n,
                    expiresIn: BigInt(expiresInMs),
                },
            ),
        { userId, expiresInMs, icp: ICP_LEDGER, chat: CHAT_LEDGER },
    );
    expect(outcome.kind).toBe("posted");
}
