import { Principal } from "@icp-sdk/core/principal";
import { describe, expect, test } from "vitest";
import type { UserSwapTokensExchangeArgs, UserTokenSwapsTokenSwap } from "../../typebox";
import { tokenSwapsResponse } from "./mappersV2";

const ICP_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const CHAT_LEDGER = "2ouva-viaaa-aaaaq-aaamq-cai";
const POOL = "uushh-3aaaa-aaaar-qb7fa-cai";

const bytes = (text: string) => Principal.fromText(text).toUint8Array();

function swap(swapId: bigint, exchange_args: UserSwapTokensExchangeArgs): UserTokenSwapsTokenSwap {
    return {
        args: {
            swap_id: swapId,
            input_token: { ledger: bytes(CHAT_LEDGER) },
            output_token: { ledger: bytes(ICP_LEDGER) },
            exchange_args,
        },
        started: 1n,
        icrc2: true,
        success: true,
    } as unknown as UserTokenSwapsTokenSwap;
}

describe("mapping the swaps a user's canister has recorded", () => {
    // Swaps made by a user's old canister can be via an exchange no longer supported
    test("maps a swap via Sonic or KongSwap with no exchange, rather than failing the page", () => {
        const exchange = { swap_canister_id: bytes(POOL), zero_for_one: false };
        const response = tokenSwapsResponse({
            Success: {
                total: 3,
                swaps: [
                    swap(1n, { KongSwap: exchange }),
                    swap(2n, { Sonic: exchange }),
                    swap(3n, { ICPSwap: exchange }),
                ],
            },
        });

        expect(response.total).toBe(3);
        expect(response.swaps.map((s) => s.exchangeArgs)).toEqual([
            undefined,
            undefined,
            { dex: "icpswap", swapCanisterId: POOL, zeroForOne: false },
        ]);
    });
});
