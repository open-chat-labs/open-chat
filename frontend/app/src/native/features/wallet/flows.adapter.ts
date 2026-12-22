// Send, Receive and Swap (native design notes §3.9 Flows; the plan's 13) as the native screens draw
// them: what each pinned button says and whether it can go, the amount's quick picks, the address
// as Receive splits it. The rules are the web wallet's (logic/wallet: walletSend's routes, costs
// and minimums; the swap's fees), worked out in ledger units, exactly (6b invariant 1).
import {
    LEDGER_CANISTER_CKBTC,
    type EvmChain,
    type NamedAccount,
    type ResourceKey,
    type SwapQuote,
} from "@client";
import { checkRecipientAddress } from "@src/logic/wallet/addressBook";
import {
    amountUnits,
    chainRoutes,
    oneSecChains,
    sendCost,
    sendMaximum,
    sendMinimum,
    type Minters,
    type SendToken,
} from "@src/logic/wallet/walletSend";
import type { WalletSendRequest } from "@src/logic/wallet/walletSendFlow";
import { addressNetwork } from "@src/utils/cryptoAddress";
import {
    addressNetworkName,
    searchContacts,
    type Recipient,
    type SendContact,
} from "@src/logic/wallet/walletFlows";
import { SWAP_MIN_FEES } from "@src/logic/wallet/swapForm.svelte";
import type { WalletToken } from "@openchat/ui/src/lib/types";
import { currencyRates, formatMoney, walletTokenId } from "@openchat/ui/src/lib/wallet";
import type { WalletFigures } from "./wallet.adapter";

/** A token of the catalogue by its id (its ledger), as the wallet shows it. */
export function tokenFace(f: WalletFigures, id: string | undefined): WalletToken | undefined {
    return id === undefined ? undefined : f.tokens.find((t) => walletTokenId(t) === id);
}

/** A value in USD in the display currency ("$12.00", "0.0041 BTC"). */
export function displayValue(f: WalletFigures, usd: number): string {
    return formatMoney(usd, f.currency, currencyRates(f.tokens, f.rates), f.locale);
}

/** A token as a flow needs it, in ledger units. */
export type FlowToken = { symbol: string; decimals: number; transferFee: bigint; balance: bigint };

/** An address as Receive shows it: the middle dimmed, between its first and last six characters. */
export function addressParts(address: string): { head: string; middle: string; tail: string } {
    if (address.length <= 12) return { head: address, middle: "", tail: "" };
    return { head: address.slice(0, 6), middle: address.slice(6, -6), tail: address.slice(-6) };
}

/** An address in a row: its first and last six characters. */
export function shortAddress(address: string): string {
    const p = addressParts(address);
    return p.middle === "" ? address : `${p.head}…${p.tail}`;
}

/** Ledger units as a plain decimal in whole tokens, exactly, without trailing zeros ("1.5"). */
export function plainUnits(units: bigint, decimals: number): string {
    const negative = units < 0n;
    const digits = (negative ? -units : units).toString().padStart(decimals + 1, "0");
    const whole = digits.slice(0, digits.length - decimals);
    const fraction = digits.slice(digits.length - decimals).replace(/0+$/, "");
    return `${negative ? "-" : ""}${whole}${fraction === "" ? "" : `.${fraction}`}`;
}

/** A locale's decimal point, "." or ",": "," for German, "." for English. */
export function decimalPoint(locale: string | undefined): "." | "," {
    try {
        const part = new Intl.NumberFormat(locale)
            .formatToParts(1.5)
            .find((p) => p.type === "decimal");
        return part?.value === "," ? "," : ".";
    } catch {
        return ".";
    }
}

/**
 * An amount as it's typed or pasted: digits and one decimal point, at most `decimals` after it.
 * A number written with thousands separators, exactly ("1,000", "1,234.5", "1.234,5",
 * "1,000,000"), has them dropped, the other mark being its decimal point. A single group with no
 * decimal point is a decimal ("1.000", the field's own way of writing 1), but for a comma where
 * the locale's decimal point (`point`) is a full stop ("1,000" pasted in English). Anything else, as when typing, takes
 * either mark as the decimal point and drops later ones, so a slip ("1.5,") never multiplies
 * the amount; the field is rewritten, so the user sees how it was read.
 */
export function cleanAmount(text: string, decimals: number, point: "." | "," = "."): string {
    const marks = text.replace(/[^0-9.,]/g, "");
    const plain = ungrouped(marks, point) ?? marks.replace(/,/g, ".");
    const dot = plain.indexOf(".");
    if (dot < 0) return plain;
    const fraction = plain
        .slice(dot + 1)
        .replace(/\./g, "")
        .slice(0, decimals);
    return `${plain.slice(0, dot)}.${fraction}`;
}

// A number written with thousands separators, exactly, as digits with one "." at most; none for
// anything else. The first group never starts with 0, so "0,500" stays half, and a decimal point
// needs digits after it, so one typed after a group ("1.000," as the field reads 1.000) is a slip,
// not a regrouping.
function ungrouped(text: string, point: "." | ","): string | undefined {
    const match = text.match(/^([1-9]\d{0,2})([.,])(\d{3}(?:\2\d{3})*)(?:([.,])(\d+))?$/);
    if (match === null) return undefined;
    const [, head, group, groups, mark, fraction] = match;
    if (mark !== undefined && mark === group) return undefined;
    // one group, no decimal point: grouped only by a comma where the locale's point isn't one. Never
    // by a point: the field itself reads "1.000" for 1 (a comma typed becomes one), so that has to
    // stay a decimal as more is typed
    if (mark === undefined && groups.length === 3 && (group === "." || group === point)) {
        return undefined;
    }
    const whole = head + groups.split(group).join("");
    return mark === undefined ? whole : `${whole}.${fraction}`;
}

/** The quick picks under an amount: a quarter, a half, three quarters, and all of it. */
export const QUICK_PICKS = [25, 50, 75, 100] as const;
export type QuickPick = (typeof QUICK_PICKS)[number];

/** A pick of the amount's own, in the quick picks' place (a tip's $0.01 / $0.10 / $1). */
export type QuickStep = { label: string; disabled: boolean; onClick: () => void };

/** A quick pick of what's available, rounded down to a unit, as the amount field takes it. */
export function quickAmount(available: bigint, pick: QuickPick, decimals: number): string {
    if (available <= 0n) return "0";
    return plainUnits((available * BigInt(pick)) / 100n, decimals);
}

/** Who a send goes to. */
export type SendTo =
    | { kind: "person"; userId: string; name: string; handle: string }
    | { kind: "address"; address: string; name?: string };

/**
 * Whether the receipt offers Save address: only for an address, and only one the address book takes
 * (never one already saved: saving it again would rename it). Not until the address book has loaded
 * (`saved` is undefined): it may have the address.
 */
export function offersSave(
    sentTo: SendTo,
    saved: NamedAccount[] | undefined,
    isUserIdAccount: (address: string) => boolean,
): boolean {
    return (
        sentTo.kind === "address" &&
        saved !== undefined &&
        checkRecipientAddress(sentTo.address, saved, isUserIdAccount).kind === "valid"
    );
}

/** A token as Send needs it: what its route is worked out from, and what's held of it. */
export type SendFlowToken = SendToken & { balance: bigint };

/**
 * How a send travels: a transfer to a person, over the ledger, or off the IC through a minter, over
 * Bitcoin's own network, Solana's, or an EVM chain (oneSec's).
 */
export type SendRoute = "person" | "address" | "btc" | "sol" | "one_sec";

/**
 * A send's route, from its address's network, as walletSend's plan has it. Whether the token can
 * go there is walletAddressCheck's to say, before an address is taken.
 */
export function sendRoute(token: Pick<SendToken, "ledger">, to: SendTo): SendRoute {
    if (to.kind === "person") return "person";
    switch (addressNetwork(to.address)) {
        case "btc":
            return token.ledger === LEDGER_CANISTER_CKBTC ? "btc" : "address";
        case "sol":
            return "sol";
        case "eth":
            return "one_sec";
        default:
            return "address";
    }
}

// The network Send asks for (walletSend's SendRequest): "btc" for Bitcoin's own, "sol" for
// Solana's, the chain for an EVM address, else the ledger's.
function sendNetwork(route: SendRoute, chain: EvmChain | undefined): string {
    switch (route) {
        case "btc":
        case "sol":
            return route;
        case "one_sec":
            return chain ?? "";
        default:
            return "ledger";
    }
}

/** The network a send leaves the IC for, as Send names it; none for one that stays on it. */
export function sendNetworkName(route: SendRoute, chain: EvmChain | undefined): string | undefined {
    switch (route) {
        case "btc":
        case "sol":
            return addressNetworkName(route);
        case "one_sec":
            return chain;
        default:
            return undefined;
    }
}

/**
 * The line under the receipt's heading. A minter has only accepted a send by the time it's done, so
 * one through a minter is never said to be delivered, nor, while it sends, to take seconds (no line).
 */
export function receiptLine(route: SendRoute, done: boolean, name: string): FlowLabel | undefined {
    switch (route) {
        case "btc":
        case "sol":
        case "one_sec":
            return done ? { key: "native.walletFlows.onItsWayToAddress" } : undefined;
        case "person":
        case "address":
            if (!done) return { key: "native.walletFlows.sendingSub" };
            return route === "person"
                ? { key: "native.walletFlows.sentToPerson", values: { name } }
                : { key: "native.walletFlows.sentToAddress" };
    }
}

/** The EVM chain an EVM address is sent to on, and shown: the one picked, else the token's first. */
export function sendChain(
    token: Parameters<typeof oneSecChains>[0],
    picked: EvmChain | undefined,
): EvmChain | undefined {
    const chains = oneSecChains(token);
    return chains.find((c) => c === picked) ?? chains[0];
}

/** Send's form, once it has a token and a recipient. */
export type SendForm = {
    token: SendFlowToken;
    to: SendTo;
    /** The EVM chain picked, if one has been (sendChain). */
    pickedChain: EvmChain | undefined;
    amountText: string;
    max: boolean;
    memo?: string;
};

/** The send the form asks for: what its button is checked against, and what's sent. */
export function sendRequest(form: SendForm): WalletSendRequest {
    const { token, to } = form;
    const person = to.kind === "person";
    return {
        amountText: form.amountText,
        max: form.max,
        userId: person ? to.userId : undefined,
        to: person ? to.userId : to.address,
        network: sendNetwork(sendRoute(token, to), sendChain(token, form.pickedChain)),
        memo: person ? form.memo?.trim() : undefined,
    };
}

// what the minter a send goes through takes from what arrives; nothing where there's none
function minterFee(
    token: SendFlowToken,
    route: SendRoute,
    network: string,
    amount: bigint,
    minters: Minters,
): bigint {
    switch (route) {
        case "btc":
            return minters.btc?.fee ?? 0n;
        case "sol":
        case "one_sec":
            return (
                chainRoutes(token, route === "sol" ? "sol" : "eth", amount, minters).find(
                    (r) => r.id === network,
                )?.deducted ?? 0n
            );
        default:
            return 0n;
    }
}

/**
 * The recipient sheet (the prototype's "Send to"): an address typed or pasted in the search that
 * the token can be sent to, then the saved addresses and the people (those already DM'd, latest
 * first: "Recent") that match it; all of them with no search. Something typed that Send refuses by
 * name (a user id: `userIdAddressRefusal`) says why (`refused`).
 */
export function recipientSheet(
    query: string,
    contacts: SendContact[],
    saved: Recipient[],
    takesAddress: (address: string) => boolean,
    refusal: (address: string) => ResourceKey | undefined,
): {
    address: string | undefined;
    refused: ResourceKey | undefined;
    saved: Recipient[];
    people: SendContact[];
} {
    const text = query.trim();
    const needle = text.toLowerCase();
    return {
        address: text !== "" && takesAddress(text) ? text : undefined,
        refused: refusal(text),
        saved:
            needle === ""
                ? saved
                : saved.filter(
                      (r) =>
                          r.name.toLowerCase().includes(needle) ||
                          r.address.toLowerCase().includes(needle),
                  ),
        people: needle === "" ? contacts : searchContacts(contacts, text),
    };
}

/** A saved address's second line: the network it's on, as the web's list tags it, then the address. */
export function savedAddressLine(r: Pick<Recipient, "address" | "networkName">): string {
    return [r.networkName, shortAddress(r.address)].filter(Boolean).join(" · ");
}

/** What Send's button says, and so whether it can go (only `send`). */
export type SendCta =
    | { kind: "choose_token" }
    | { kind: "choose_recipient" }
    | { kind: "enter_amount" }
    | { kind: "over_balance" }
    | { kind: "too_small"; minimum: bigint }
    | { kind: "too_large"; maximum: bigint }
    | { kind: "waiting_fee" }
    | { kind: "send"; amount: bigint };

/** A line of a flow's text: its i18n key and the values it takes, already formatted. */
export type FlowLabel = { key: string; values?: Record<string, string> };

/**
 * What Send's pinned button says (the prototype's, but with no token yet it says "Choose a token
 * first", as the amount's note under the field does): the send itself names who it goes to, or
 * "an address" for one with no name.
 */
export function sendCtaLabel(
    cta: SendCta,
    ctx: {
        symbol: string;
        toName: string;
        unnamedAddress: boolean;
        amountOf: (units: bigint) => string;
    },
): FlowLabel {
    switch (cta.kind) {
        case "choose_token":
            return { key: "native.walletFlows.chooseTokenFirst" };
        case "choose_recipient":
            return { key: "native.walletFlows.chooseRecipient" };
        case "enter_amount":
            return { key: "native.walletFlows.enterAmount" };
        case "over_balance":
            return { key: "native.walletFlows.notEnough", values: { symbol: ctx.symbol } };
        case "too_small":
            return {
                key: "native.walletFlows.atLeast",
                values: { amount: ctx.amountOf(cta.minimum) },
            };
        case "too_large":
            return {
                key: "native.walletFlows.atMost",
                values: { amount: ctx.amountOf(cta.maximum) },
            };
        case "waiting_fee":
            return { key: "native.walletFlows.gettingFee" };
        case "send":
            return ctx.unnamedAddress
                ? {
                      key: "native.walletFlows.sendToAnAddress",
                      values: { amount: ctx.amountOf(cta.amount) },
                  }
                : {
                      key: "native.walletFlows.sendToName",
                      values: { amount: ctx.amountOf(cta.amount), name: ctx.toName },
                  };
    }
}

/**
 * Send's form as it stands: the button, and the fee and total its rows show (once there's a token
 * and a recipient; the fee is the route's, from the ledger, never the form's: 6b invariant 2). The
 * fee row is everything the network takes, as the web's Send shows it: what the route costs on top
 * and, through a minter (Bitcoin, Solana, oneSec's EVM chains), the minter's fee, which comes out of
 * what arrives (#10827 invariant 1); the total is what leaves the wallet, the amount and the cost on
 * top. Max sends what's left after that cost. A send through a minter waits for its answer, and one
 * under the least a send may be (sendMinimum: ten fees to a person, or the minter's minimum) or
 * over the most (sendMaximum: oneSec's) can't go, as sendPlan refuses it.
 */
export function sendCheck(
    input: Omit<SendForm, "token" | "to" | "memo"> & {
        token: SendFlowToken | undefined;
        to: SendTo | undefined;
        minters: Minters;
    },
): { cta: SendCta; fee: bigint | undefined; total: bigint | undefined } {
    const { token, to, minters } = input;
    if (token === undefined)
        return { cta: { kind: "choose_token" }, fee: undefined, total: undefined };
    if (to === undefined)
        return { cta: { kind: "choose_recipient" }, fee: undefined, total: undefined };
    const route = sendRoute(token, to);
    const request = sendRequest({ ...input, token, to });
    const minimum = sendMinimum(request, token, minters);
    if (minimum === undefined) {
        return { cta: { kind: "waiting_fee" }, fee: undefined, total: undefined };
    }
    const cost = sendCost(token, route);
    const amount = input.max ? token.balance - cost : amountUnits(input.amountText, token.decimals);
    const fee = cost + minterFee(token, route, request.network, amount > 0n ? amount : 0n, minters);
    if (amount <= 0n) {
        return {
            cta: input.max ? { kind: "over_balance" } : { kind: "enter_amount" },
            fee,
            total: undefined,
        };
    }
    const total = amount + cost;
    if (total > token.balance) return { cta: { kind: "over_balance" }, fee, total };
    if (amount < minimum) return { cta: { kind: "too_small", minimum }, fee, total };
    const maximum = sendMaximum(request, token, minters);
    if (maximum !== undefined && amount > maximum) {
        return { cta: { kind: "too_large", maximum }, fee, total };
    }
    return { cta: { kind: "send", amount }, fee, total };
}

/** What a send can spend: the balance less what the route costs on top (the quick picks' whole). */
export function sendAvailable(token: SendFlowToken, route: SendRoute): bigint {
    const left = token.balance - sendCost(token, route);
    return left > 0n ? left : 0n;
}

/** What Swap's button says, and so whether it can go (`get_quote` or `swap`). */
export type SwapCta =
    | { kind: "choose_tokens" }
    | { kind: "restricted" }
    | { kind: "enter_amount" }
    | { kind: "over_balance" }
    | { kind: "too_small"; minimum: bigint }
    | { kind: "getting_quote" }
    | { kind: "get_quote" }
    | { kind: "confirm_warning" }
    | { kind: "swap" };

/**
 * Swap's form as it stands. The amount is everything that leaves the wallet (the approve and pull
 * fees come out of it), so Max is the whole balance, and under `SWAP_MIN_FEES` fees is too little
 * to swap, as SwapForm has it (#10827 invariant 2). No quote is asked for where swapping is restricted (6c invariant 1); a
 * quote with a value warning waits for the user to confirm it (6c's value warning).
 */
export function swapCheck(input: {
    from: FlowToken | undefined;
    toChosen: boolean;
    amountText: string;
    restricted: boolean | undefined;
    quoting: boolean;
    quoted: boolean;
    warning: boolean;
    warningConfirmed: boolean;
}): SwapCta {
    if (input.restricted === true) return { kind: "restricted" };
    const from = input.from;
    if (from === undefined || !input.toChosen) return { kind: "choose_tokens" };
    const amount = amountUnits(input.amountText, from.decimals);
    if (amount <= 0n) return { kind: "enter_amount" };
    if (amount > from.balance) return { kind: "over_balance" };
    const minimum = BigInt(SWAP_MIN_FEES) * from.transferFee;
    if (amount < minimum) return { kind: "too_small", minimum };
    if (input.quoting) return { kind: "getting_quote" };
    if (!input.quoted) return { kind: "get_quote" };
    if (input.warning && !input.warningConfirmed) return { kind: "confirm_warning" };
    return { kind: "swap" };
}

/** The Swap form as a quote is asked for it: the tokens chosen (by ledger) and the amount typed. */
export type SwapAsk = {
    payLedger: string | undefined;
    getLedger: string | undefined;
    amountText: string;
    decimals: number;
};

/**
 * The quote Swap shows and swaps at: only one for exactly what the form asks now, the tokens
 * chosen and the amount typed. A quote for anything else (an amount typed, or a quick pick, while
 * it was on its way) is stale, so there's none: the button asks for a quote again rather than
 * swapping an amount the user no longer sees.
 */
export function currentQuote<Q extends Pick<SwapQuote, "ledgerIn" | "ledgerOut" | "amountIn">>(
    quote: Q | undefined,
    ask: SwapAsk,
): Q | undefined {
    if (quote === undefined) return undefined;
    const fits =
        quote.ledgerIn === ask.payLedger &&
        quote.ledgerOut === ask.getLedger &&
        quote.amountIn === amountUnits(ask.amountText, ask.decimals);
    return fits ? quote : undefined;
}

/**
 * Whether a change of the amount drops the form's quote (SwapForm's `backToQuote`): one shown, and
 * one still on its way, so its late answer is dropped too. Not while the swap runs.
 */
export function amountChangeDropsQuote(
    stage: "quote" | "confirm" | "swapping" | "done",
    quoting: boolean,
): boolean {
    return stage === "confirm" || stage === "done" || (stage === "quote" && quoting);
}

/**
 * Where a swap Swap has started is: `starting` until its first step, then the step it's on
 * (Deposit, Swap, Withdraw: 0 to 2), then swapped, with what arrived, or failed, with why and the
 * step it failed on (none when it failed before the first: a wrong PIN, a balance gone short).
 */
export type SwapProgress =
    | { kind: "form" }
    | { kind: "starting" }
    | { kind: "swapping"; step: number }
    | { kind: "swapped"; out: string }
    | { kind: "failed"; step: number | undefined; reason: string };

/**
 * Whether Swap shows its steps rather than the form: only once the swap has started, its first
 * step in, and once it's over, until the user leaves a failed one. The client refreshes both balances, then asks for the PIN, before
 * the first step, so until then the form stays (under the PIN sheet), its button busy: the steps
 * never show before the user has authorised the swap.
 */
export function showsSwapSteps(progress: SwapProgress): boolean {
    return progress.kind !== "form" && progress.kind !== "starting";
}

/** A swap that didn't go through, from where it had got to: it failed on the step it was on. */
export function failedSwap(
    progress: SwapProgress,
    reason: string,
): Extract<SwapProgress, { kind: "failed" }> {
    return {
        kind: "failed",
        step: progress.kind === "swapping" ? progress.step : undefined,
        reason,
    };
}

/** How one of Swap's three steps shows. */
export function swapStepState(
    progress: SwapProgress,
    step: number,
): "done" | "active" | "failed" | "pending" {
    if (progress.kind === "swapped") return "done";
    if (progress.kind !== "swapping" && progress.kind !== "failed") return "pending";
    if (progress.step === undefined || step > progress.step) return "pending";
    if (step < progress.step) return "done";
    return progress.kind === "failed" ? "failed" : "active";
}

/** How many of `out` one whole `in` buys at the quote (for its Rate row). */
export function swapRate(
    amountIn: bigint,
    decimalsIn: number,
    amountOut: bigint,
    decimalsOut: number,
): number {
    if (amountIn <= 0n) return 0;
    return Number(amountOut) / 10 ** decimalsOut / (Number(amountIn) / 10 ** decimalsIn);
}
