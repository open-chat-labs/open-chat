import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { User } from "./users";

// The suite's replica has no ckSOL, no oneSec token and none of the minters that take them off the
// IC. `stubMinters` stands in for them where the page talks to its worker: the tokens, what's held of
// them and the minters' terms are made up, and a withdrawal is recorded and answered there. It never
// reaches the worker, so nothing is sent to a canister or a chain. The app's own code, up to the
// request it gives the worker, is what runs. A swap is stood in for the same way, by two exchanges
// that quote 49 and 50 USDC for any amount of SOL, the best one second. ICP's history is made up too: the suite's replica
// has no index canisters.

/** The ckSOL ledger, by which the app knows SOL (LEDGER_CANISTER_CKSOL). */
export const CKSOL_LEDGER = "ls5lp-lqaaa-aaaar-qb5oa-cai";
/** The ledger of the stand-in USDC, which oneSec takes to Ethereum, Arbitrum and Base. */
export const USDC_LEDGER = "53nhb-haaaa-aaaar-qbn5q-cai";

/** The ckBTC ledger. */
export const CKBTC_LEDGER = "mxzaz-hqaaa-aaaar-qaada-cai";
/** Where the stand-in minters take deposits. */
export const DEPOSIT_ADDRESSES = {
    btc: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
    sol: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
    evm: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
};

/** A withdrawal as the app asked its worker for it. The amount is in the ledger's units. */
export type AskedWithdrawal = Record<string, unknown> & { kind: string; amount?: bigint };

/** The backend's code for a wrong PIN (ErrorCode.PinIncorrect). */
export const PIN_INCORRECT = 237;

/** Withdrawals' replies, kept back while a test looks at what's shown as one runs. */
type Held = { __e2eHeld?: (() => void)[] };

type Message = Record<string, unknown> & { kind: string; correlationId: number };

/**
 * Puts the stand-ins in `user`'s pages from their next load on. Each holds 100.123456789 SOL
 * (more figures than the web counts in), 100 USDC and 100 BTC. `swaps` are the worker's replies to each swap in
 * turn, its steps then its outcome; one after them goes through. */
export async function stubMinters(user: User, swaps: unknown[][] = []): Promise<void> {
    await user.context.addInitScript(
        ({ cksol, usdc, ckbtc, deposits, swaps }) => {
            const token = {
                index: undefined,
                logo: "",
                infoUrl: "",
                transactionUrlFormat: "",
                supportedStandards: ["ICRC-1", "ICRC-2"],
                added: 0n,
                enabled: true,
                lastUpdated: 0n,
            };
            const chains = ["Ethereum", "Arbitrum", "Base"];
            const tokens = [
                {
                    ...token,
                    name: "Solana",
                    symbol: "SOL",
                    ledger: cksol,
                    decimals: 9,
                    transferFee: 5_000n,
                    oneSecEnabled: false,
                    evmContractAddresses: [],
                },
                {
                    ...token,
                    name: "Bitcoin",
                    symbol: "BTC",
                    ledger: ckbtc,
                    decimals: 8,
                    transferFee: 10n,
                    oneSecEnabled: false,
                    evmContractAddresses: [],
                },
                {
                    ...token,
                    name: "USD Coin",
                    symbol: "USDC",
                    ledger: usdc,
                    decimals: 6,
                    transferFee: 10_000n,
                    oneSecEnabled: true,
                    evmContractAddresses: chains.map((chain) => ({
                        token: "USDC",
                        chain,
                        address: "0x0000000000000000000000000000000000000001",
                    })),
                },
            ];
            const balances: Record<string, bigint> = {
                [cksol]: 100_123_456_789n,
                [usdc]: 10n ** 8n,
                [ckbtc]: 10n ** 10n,
            };
            const asked: unknown[] = [];
            (window as unknown as { __e2eWithdrawals: unknown[] }).__e2eWithdrawals = asked;

            const indexes: unknown[] = [];
            (window as unknown as { __e2eIndexes: unknown[] }).__e2eIndexes = indexes;

            const memos = ["TIP", "PRZCL", "MSG", "SEND", "PRZ", "PRZRF", "INS"].map(
                (memo) => `OC_${memo}`,
            );
            // 12 transfers to the user, newest first, in pages of 10. As from an index canister, a page
            // leaves out the transaction it's asked to start from
            const history = (before: bigint) =>
                Array.from({ length: 12 }, (_, i) => BigInt(12 - i))
                    .filter((id) => id < before)
                    .slice(0, 10)
                    .map((id) => ({
                        kind: "transfer",
                        id,
                        timestamp: new Date(Date.now() - Number(13n - id) * 60_000),
                        // each its own amount: 0.12 ICP, 0.11, and so on
                        amount: id * 1_000_000n,
                        // what OpenChat writes on its own transfers, one of each
                        memo: memos[Number(12n - id)],
                        from: "8df403b9474044317fe0726d2301f90679cbe36009e9f2b35d1249b15d02dc63",
                        to: undefined,
                    }));

            // what's answered here; undefined goes on to the worker
            function answer(req: Message): { response: unknown; steps?: unknown[] } | undefined {
                switch (req.kind) {
                    case "cksolMinterWithdrawalInfo":
                        return {
                            response: {
                                minWithdrawalAmount: 10_000_000n,
                                withdrawalFee: 1_990_000n,
                            },
                        };
                    case "ckbtcMinterWithdrawalInfo":
                        return {
                            response: { minWithdrawalAmount: 50_000n, feeEstimate: 2_000n },
                        };
                    case "cksolMinterDepositInfo":
                        return { response: { minimumDepositAmount: 20_000_000n } };
                    case "ckbtcMinterDepositInfo":
                        return { response: { minConfirmations: 4, depositFee: 100n } };
                    case "generateBtcAddress":
                        return { response: deposits.btc };
                    case "generateSolAddress":
                        return { response: deposits.sol };
                    case "generateOneSecAddress":
                        return { response: deposits.evm };
                    case "getAccountTransactions":
                        indexes.push(req.ledgerIndex);
                        return {
                            response: {
                                kind: "success",
                                transactions: history((req.fromId as bigint | undefined) ?? 13n),
                                oldestTransactionId: 1n,
                            },
                        };
                    case "oneSecGetTransferFees":
                        return {
                            response: chains.map((chain, i) => ({
                                sourceToken: "USDC",
                                sourceChain: "ICP",
                                destinationToken: "USDC",
                                destinationChain: chain,
                                minAmount: 1_000_000n,
                                maxAmount: 50_000_000n,
                                // a different fee for each: 3, 2 and 1 USDC
                                latestTransferFee: BigInt(3 - i) * 1_000_000n,
                                protocolFeePercent: 0,
                            })),
                        };
                    case "refreshAccountBalance": {
                        const balance = balances[req.ledger as string];
                        return balance === undefined ? undefined : { response: balance };
                    }
                    case "canSwap":
                        return { response: new Set([cksol, usdc]) };
                    case "getTokenSwaps":
                        return {
                            response: {
                                [req.inputTokenLedger === cksol ? usdc : cksol]: [
                                    "taco",
                                    "icpswap",
                                ],
                            },
                        };
                    case "getTokenSwapQuote":
                        return {
                            response: {
                                kind: "quoted",
                                amountOut: req.dex === "icpswap" ? 50_000_000n : 49_000_000n,
                            },
                        };
                    case "swapTokens": {
                        asked.push({
                            kind: req.kind,
                            from: (req.inputTokenDetails as { ledger: string }).ledger,
                            to: (req.outputTokenDetails as { ledger: string }).ledger,
                            amount: req.amountIn,
                            dex: req.dex,
                            minAmountOut: req.minAmountOut,
                        });
                        const replies = swaps.shift() ?? [
                            { kind: "success", amountOut: 50_000_000n },
                        ];
                        return { response: replies.at(-1), steps: replies.slice(0, -1) };
                    }
                    case "withdrawSol":
                    case "withdrawViaOneSec":
                    case "withdrawBtc":
                    case "withdrawCryptocurrency": {
                        asked.push(
                            Object.fromEntries(
                                Object.entries(req).filter(([key]) => key !== "correlationId"),
                            ),
                        );
                        return { response: { kind: "success" } };
                    }
                    default:
                        return undefined;
                }
            }

            type Handler = ((ev: MessageEvent) => unknown) | null;

            window.Worker = class extends Worker {
                #handler: Handler = null;

                override postMessage(message: unknown, ...rest: unknown[]) {
                    const req = message as Message;
                    const stub = answer(req);
                    if (stub === undefined) {
                        super.postMessage(message, ...(rest as [Transferable[]]));
                        return;
                    }
                    const respond = (response: unknown, final: boolean) =>
                        this.#handler?.(
                            new MessageEvent("message", {
                                data: {
                                    kind: "worker_response",
                                    requestKind: req.kind,
                                    correlationId: req.correlationId,
                                    response,
                                    final,
                                },
                            }),
                        );
                    const reply = () => {
                        stub.steps?.forEach((step) => respond(step, false));
                        respond(stub.response, true);
                    };
                    const { __e2eHeld: held } = window as unknown as Held;
                    if (held !== undefined && req.kind.startsWith("withdraw")) held.push(reply);
                    else setTimeout(reply);
                }

                override get onmessage() {
                    return this.#handler;
                }

                override set onmessage(handler: Handler) {
                    this.#handler = handler;
                    super.onmessage =
                        handler === null
                            ? null
                            : (ev: MessageEvent) => {
                                  const data = ev.data;
                                  if (
                                      data?.kind === "worker_response" &&
                                      data.requestKind === "updateRegistry"
                                  ) {
                                      data.response[0].tokenDetails.push(...tokens);
                                      data.response[0].swapProviders = ["taco", "icpswap"];
                                  }
                                  handler(ev);
                              };
                }
            };
        },
        {
            cksol: CKSOL_LEDGER,
            usdc: USDC_LEDGER,
            ckbtc: CKBTC_LEDGER,
            deposits: DEPOSIT_ADDRESSES,
            swaps,
        },
    );
}

/** The withdrawals the app has asked for since `page` loaded. */
export function askedWithdrawals(page: Page): Promise<AskedWithdrawal[]> {
    return page.evaluate(
        () => (window as unknown as { __e2eWithdrawals: AskedWithdrawal[] }).__e2eWithdrawals,
    );
}

/** The index canisters the app has asked for a token's history since `page` loaded. */
export function askedIndexes(page: Page): Promise<string[]> {
    return page.evaluate(() => (window as unknown as { __e2eIndexes: string[] }).__e2eIndexes);
}

/** Presses the web wallet's `send`: while it runs, it doesn't say it takes seconds (#11108). */
export async function sendWithNoTime(page: Page, send: Locator): Promise<void> {
    await page.evaluate(() => {
        (window as unknown as Held).__e2eHeld = [];
    });
    await send.click();
    await expect(page.getByRole("status").filter({ hasText: /Sending \d/ })).toBeVisible();
    await expect(page.getByText(/arrives within a few seconds/)).toBeHidden();
    await page.evaluate(() => {
        (window as unknown as Held).__e2eHeld?.forEach((reply) => reply());
    });
}

/** Opens Send, or mobile's Swap, from the page of `symbol`, a token the wallet holds. */
export async function openWalletSend(
    { page }: User,
    symbol: string,
    flow: "Send" | "Swap" = "Send",
): Promise<void> {
    await page.goto("/wallet");
    // its row, once its balance is in
    const row = page
        .getByRole("button", { name: new RegExp(`\\b${symbol}\\b.*\\b100\\b`) })
        .first();
    await row.click();
    await page.getByRole("button", { name: `${flow} ${symbol}`, exact: true }).click();
}

/** In the wallet's Send, gives `address` as where it goes. */
export async function sendToAddress({ page, tree }: User, address: string): Promise<void> {
    if (tree === "desktop") {
        await page.getByText("Wallet address", { exact: true }).click();
        await page.getByRole("textbox", { name: "Destination address" }).fill(address);
        return;
    }
    await page.getByRole("button", { name: "Choose who to pay", disabled: false }).first().click();
    const recipients = page.getByRole("dialog", { name: "Send to" });
    await recipients.getByRole("searchbox").fill(address);
    await recipients.getByRole("button", { name: /Send to this address/ }).click();
}

/** In the wallet's Send, `address` is shown in full as where it goes. */
export async function expectAddress({ page, tree }: User, address: string): Promise<void> {
    if (tree === "desktop") {
        const field = page.getByRole("textbox", { name: "Destination address" });
        await expect(field).toHaveValue(address);
    } else {
        await expect(page.getByText(address, { exact: true })).toBeVisible();
    }
}

/** In the wallet's Send, the network shown for the address is `network`, at `fee`. */
export async function expectNetwork({ page, tree }: User, network: string, fee: string) {
    if (tree === "desktop") {
        // the picker says both
        await expect(
            page.getByRole("button", { name: new RegExp(`^${network} ?${fee}`) }),
        ).toBeVisible();
        return;
    }
    const row = (label: string) =>
        page.getByText(label, { exact: true }).locator("xpath=following-sibling::*");
    await expect(row("Network").last()).toHaveText(network);
    await expect(row("Network fee")).toHaveText(fee);
}

/** In the wallet's Send, picks the EVM chain to send on. */
export async function pickChain({ page, tree }: User, chain: string, from: string): Promise<void> {
    if (tree === "desktop") {
        await page.getByRole("button", { name: new RegExp(`^${from}`) }).click();
        await page.getByRole("option", { name: new RegExp(`^${chain}`) }).click();
    } else {
        await page
            .getByRole("group", { name: "Network" })
            .getByText(chain, { exact: true })
            .click();
    }
}
