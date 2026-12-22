// A send from the wallet, as the web wallet's Send asks for it: the amount in the ledger's units,
// exactly; the fee from the token's ledger; and where it goes, to a person in their DM or to an
// address over the route the address calls for.
import {
    ARBITRUM_NETWORK,
    BASE_NETWORK,
    decodeIcrcAccount,
    encodeIcrcAccount,
    ETHEREUM_NETWORK,
    ICP_SYMBOL,
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKSOL,
    ONE_SEC_TOKENS,
    walletApprovalFee,
    type CksolMinterWithdrawalInfo,
    type CryptocurrencyDetails,
    type CryptoTransferOutcome,
    type EvmChain,
    type OneSecTransferFees,
    type ResourceKey,
    type WithdrawalRoute,
    type WithdrawOutcome,
} from "@client";
import { addressNetwork, type AddressNetwork } from "@src/utils/cryptoAddress";
import { userWalletAddress } from "./receiveAddress";

/**
 * A decimal amount in whole tokens ("1.5", "0.00000001") as the ledger's units, exactly: digits
 * are moved, never multiplied as a float (6b invariant 1). Digits past the token's decimals are
 * dropped (rounded down); anything that isn't a plain decimal is 0.
 */
export function amountUnits(text: string, decimals: number): bigint {
    const match = text.trim().match(/^(\d*)(?:[.,](\d*))?$/);
    if (match === null || (match[1] === "" && (match[2] ?? "") === "")) return 0n;
    const whole = match[1] || "0";
    const fraction = (match[2] ?? "").slice(0, decimals).padEnd(decimals, "0");
    return BigInt(whole + fraction);
}

/** The token sent, as the ledger has it, and whether oneSec takes it to EVM chains. */
export type SendToken = Pick<
    CryptocurrencyDetails,
    "ledger" | "symbol" | "decimals" | "transferFee" | "oneSecEnabled" | "evmContractAddresses"
>;

/** What the Send form asked for. */
export type SendRequest = {
    amountText: string;
    /** The whole available balance (Max). */
    max: boolean;
    /** An OpenChat user, or an address. */
    userId?: string;
    to: string;
    /**
     * The network the form chose: "btc" for a native Bitcoin send, the chain (an `EvmChain`) for an
     * EVM address, else the address's own.
     */
    network: string;
};

/**
 * The send to make: a transfer in the DM with a person (`sendInDirectChat`, which pays the ledger's
 * fee), or a withdrawal to an address paying `fee`. `too_small`: under the least a send may be
 * (`sendMinimum`), so nothing is sent. `too_large`: over the most (`sendMaximum`), the same.
 */
export type SendPlan =
    | { kind: "transfer"; userId: string; amount: bigint }
    | { kind: "withdraw"; to: string; route: WithdrawalRoute; amount: bigint; fee: bigint }
    | { kind: "too_small"; minimum: bigint }
    | { kind: "too_large"; maximum: bigint };

/**
 * The least a transfer to a person may be, as the old in-chat transfer has it
 * (`TokenState.minAmount`). A withdrawal to an address over the ledger has none (`WithdrawForm`).
 */
export function minimumSend(token: Pick<SendToken, "transferFee">): bigint {
    return token.transferFee * 10n;
}

/** The ckBTC minter's say on a Bitcoin withdrawal: its fee (an estimate) and the least it takes. */
export type BtcWithdrawal = { fee: bigint; minimum: bigint };

/**
 * What the minters that take a token off the IC have said: the ckBTC minter's fee and minimum, the
 * ckSOL minter's, and oneSec's fees. Each is undefined until it has answered.
 */
export type Minters = {
    btc?: BtcWithdrawal;
    sol?: CksolMinterWithdrawalInfo;
    oneSec?: OneSecTransferFees[];
};

/**
 * What a send's route costs on top of what arrives, in ledger units, as Send shows it (6b
 * invariant 2: from the ledger, never the form): one fee to an address over the ledger; to a
 * person, or through a minter (Bitcoin, Solana, oneSec), the approval it's pulled through as well.
 * A minter's own fee isn't on top: it comes out of the amount (#10827 invariant 1 for Bitcoin).
 */
export function sendCost(
    token: Pick<SendToken, "transferFee">,
    to: "person" | "address" | "btc" | "sol" | "one_sec",
): bigint {
    const fee = token.transferFee;
    if (to === "address") return fee;
    return fee + walletApprovalFee(fee);
}

/** The EVM chains oneSec takes a token to, as Receive lists them: none for a token it doesn't. */
export function oneSecChains(
    token: Pick<SendToken, "symbol" | "oneSecEnabled" | "evmContractAddresses">,
): EvmChain[] {
    if (!token.oneSecEnabled || !ONE_SEC_TOKENS.includes(token.symbol.toUpperCase())) return [];
    const chains: EvmChain[] = [ETHEREUM_NETWORK, ARBITRUM_NETWORK, BASE_NETWORK];
    return chains.filter((chain) => token.evmContractAddresses.some((c) => c.chain === chain));
}

/** oneSec's fees for taking a token from the IC to `chain`, once it has said. */
export function oneSecFees(
    fees: OneSecTransferFees[] | undefined,
    symbol: string,
    chain: EvmChain,
): OneSecTransferFees | undefined {
    return fees?.find(
        (f) =>
            f.sourceToken === symbol &&
            f.destinationToken === symbol &&
            f.sourceChain === ICP_SYMBOL &&
            f.destinationChain === chain,
    );
}

/** What oneSec takes from `amount` on the way: its transfer fee (an estimate) and its share. */
export function oneSecNetworkFee(fees: OneSecTransferFees, amount: bigint): bigint {
    // rounded: a percentage is a float, which needn't be whole however it's scaled (#11055)
    const millionths = BigInt(Math.round(fees.protocolFeePercent * 1_000_000));
    return fees.latestTransferFee + (amount * millionths) / 100_000_000n;
}

type Destination =
    | { kind: "person"; userId: string }
    | { kind: "address"; route: WithdrawalRoute }
    | undefined;

/**
 * Where a request goes (6b invariant 3; #10825 invariant 2): to a person; to an address over the
 * route its network calls for: Bitcoin's own network when the form chose it (for ckBTC, by ledger), Solana through the
 * ckSOL minter (for ckSOL, by ledger), the EVM chain the form chose through oneSec (for a token
 * oneSec takes there), else the ledger. Nowhere for a Bitcoin address off Bitcoin's own network,
 * nor for a Solana or EVM address the token can't reach.
 */
function destination(request: SendRequest, token: SendToken): Destination {
    if (request.userId !== undefined) return { kind: "person", userId: request.userId };
    // only ckBTC (by ledger): the Bitcoin route burns ckBTC whatever token asks (#10825 invariant 4)
    if (request.network === "btc") {
        return token.ledger === LEDGER_CANISTER_CKBTC
            ? { kind: "address", route: { kind: "btc" } }
            : undefined;
    }
    switch (addressNetwork(request.to)) {
        case "btc":
            return undefined;
        case "sol":
            return token.ledger === LEDGER_CANISTER_CKSOL
                ? { kind: "address", route: { kind: "sol" } }
                : undefined;
        case "eth": {
            const chain = oneSecChains(token).find((c) => c === request.network);
            return chain === undefined
                ? undefined
                : { kind: "address", route: { kind: "one_sec", chain } };
        }
        default:
            return { kind: "address", route: { kind: "ledger" } };
    }
}

/**
 * The least a send may be, in what the user types (#10825 invariant 1: Send shows it before
 * Confirm, and `sendPlan` refuses anything under it): 10 fees to a person; nothing to an address
 * over the ledger; through a minter, the least it takes.
 * Undefined while that minter hasn't answered, and for a send that goes nowhere.
 */
export function sendMinimum(
    request: SendRequest,
    token: SendToken,
    minters: Minters,
): bigint | undefined {
    const to = destination(request, token);
    if (to === undefined) return undefined;
    if (to.kind === "person") return minimumSend(token);
    const route = to.route;
    switch (route.kind) {
        case "ledger":
            return 0n;
        case "btc": {
            return minters.btc?.minimum;
        }
        case "sol":
            return minters.sol?.minWithdrawalAmount;
        case "one_sec":
            return oneSecFees(minters.oneSec, token.symbol, route.chain)?.minAmount;
    }
}

/**
 * The most a send may be, in what the user types (#11055: Send shows it before it can be confirmed,
 * and `sendPlan` refuses anything over it): what oneSec takes to the chain. Undefined for a route
 * with none, and while oneSec hasn't answered, when `sendMinimum` is undefined too.
 */
export function sendMaximum(
    request: SendRequest,
    token: SendToken,
    minters: Minters,
): bigint | undefined {
    const to = destination(request, token);
    if (to?.kind !== "address" || to.route.kind !== "one_sec") return undefined;
    return oneSecFees(minters.oneSec, token.symbol, to.route.chain)?.maxAmount;
}

/** What Max sends: all that's left of `balance` after `sendCost`. Undefined for a send that goes nowhere. */
export function sendAll(
    request: SendRequest,
    token: SendToken,
    balance: bigint,
): bigint | undefined {
    const to = destination(request, token);
    if (to === undefined) return undefined;
    const cost =
        to.kind === "person" ? "person" : to.route.kind === "ledger" ? "address" : to.route.kind;
    const left = balance - sendCost(token, cost);
    return left > 0n ? left : 0n;
}

/**
 * The send the form's request makes (6b invariants 2 and 3; #10825 invariant 2): to a person, a
 * transfer in the DM with that user id; to an address, a withdrawal over `destination`'s route. The
 * fee is always the token's ledger fee, never the form's figure. A withdrawal through a minter
 * (Bitcoin, Solana, EVM) is for the amount typed, exactly, and the minter takes its fee from what
 * arrives, as the old WithdrawForm sends it (#10827 invariant 1 for Bitcoin). Max sends
 * `sendAll`. No plan for nothing to send, for a send that goes nowhere, or for one through a
 * minter that hasn't answered.
 */
export function sendPlan(
    request: SendRequest,
    token: SendToken,
    balance: bigint,
    minters: Minters = {},
): SendPlan | undefined {
    const to = destination(request, token);
    const minimum = sendMinimum(request, token, minters);
    if (to === undefined || minimum === undefined) return undefined;
    const amount = request.max
        ? (sendAll(request, token, balance) ?? 0n)
        : amountUnits(request.amountText, token.decimals);
    if (amount <= 0n) return undefined;
    if (amount < minimum) return { kind: "too_small", minimum };
    const maximum = sendMaximum(request, token, minters);
    if (maximum !== undefined && amount > maximum) return { kind: "too_large", maximum };
    if (to.kind === "person") return { kind: "transfer", userId: to.userId, amount };
    return {
        kind: "withdraw",
        to: request.to,
        route: to.route,
        amount,
        fee: token.transferFee,
    };
}

/** Who can't be sent to, and what's the user's own. */
export type AddressContext = {
    /** The user's own wallet for the token, in each form, canonical (`ownAccounts`): they can't send to it. */
    ownAccounts: string[];
    /** An account of a MultiUser user id: anything sent there is lost. */
    isUserIdAccount: (address: string) => boolean;
};

/**
 * Whether a send could reach an address on the networks it may be on: never the user's own wallet,
 * never an account of a MultiUser user id (whatever the network), and only an address on one of
 * `networks`. WithdrawForm and the web wallet's Send both ask this.
 */
export function acceptsAddress(
    address: string,
    networks: AddressNetwork[],
    ctx: AddressContext,
): boolean {
    if (ctx.ownAccounts.includes(canonicalAccount(address))) return false;
    if (ctx.isUserIdAccount(address)) return false;
    const network = addressNetwork(address);
    return network !== undefined && networks.includes(network);
}

/**
 * An account as one spelling: an account identifier in lower case, an ICRC account re-encoded (so
 * an explicit default subaccount is the bare principal). Anything else as it is.
 */
export function canonicalAccount(address: string): string {
    const text = address.trim();
    if (/^[0-9a-f]{64}$/i.test(text)) return text.toLowerCase();
    try {
        return encodeIcrcAccount(decodeIcrcAccount(text));
    } catch {
        return text;
    }
}

/**
 * The user's own wallet for a token, in each form an address can name it, canonical: the wallet's
 * ICRC account, and for ICP its account identifier too.
 */
export function ownAccounts(
    symbol: string,
    owner: { cryptoAccount: string; userId: string; principal: () => string },
): string[] {
    const icrc = canonicalAccount(userWalletAddress(owner.userId, owner.principal));
    return symbol === ICP_SYMBOL ? [canonicalAccount(owner.cryptoAccount), icrc] : [icrc];
}

/**
 * The networks a token's address may be on, as Receive lists them, sending over its ledger or
 * through a minter: an ICP account identifier only for ICP, a Bitcoin address only for ckBTC (by ledger), a
 * Solana address only for ckSOL, an EVM address only for a token oneSec takes there.
 */
export function sendNetworks(
    token: Pick<SendToken, "ledger" | "symbol" | "oneSecEnabled" | "evmContractAddresses">,
): AddressNetwork[] {
    const networks: AddressNetwork[] = ["icrc"];
    if (token.symbol === ICP_SYMBOL) networks.push("icp");
    if (token.ledger === LEDGER_CANISTER_CKBTC) networks.push("btc");
    if (token.ledger === LEDGER_CANISTER_CKSOL) networks.push("sol");
    if (oneSecChains(token).length > 0) networks.push("eth");
    return networks;
}

/**
 * A route off the IC Send offers for a Solana or EVM address, with the form's id for it (the
 * request's `network`). It costs `cost` on top of the amount, and the minter takes `deducted` from
 * what arrives; both are undefined until the minter has answered, so it can't be sent over before.
 */
export type ChainRoute = { id: string; label: string; cost?: bigint; deducted?: bigint };

/**
 * The routes off the IC for an address on `network`, sending `amount`: Solana's for ckSOL, and
 * each EVM chain oneSec takes the token to. None for any other address or token.
 */
export function chainRoutes(
    token: SendToken,
    network: AddressNetwork,
    amount: bigint,
    minters: Minters,
): ChainRoute[] {
    if (network === "sol" && token.ledger === LEDGER_CANISTER_CKSOL) {
        const sol = minters.sol;
        const priced = sol && { cost: sendCost(token, "sol"), deducted: sol.withdrawalFee };
        return [{ id: "sol", label: "Solana", ...priced }];
    }
    if (network !== "eth") return [];
    return oneSecChains(token).map((chain) => {
        const fees = oneSecFees(minters.oneSec, token.symbol, chain);
        const priced = fees && {
            cost: sendCost(token, "one_sec"),
            deducted: oneSecNetworkFee(fees, amount),
        };
        return { id: chain, label: chain, ...priced };
    });
}

/**
 * What Send hears of a send (6b invariant 5): sent, so the receipt reads "Sent"; nothing sent, with
 * nothing to say (the user dismissed the PIN prompt), so the form stays as it was; or failed, with
 * why ("pin": the PIN was refused, and the PIN store says how), so nothing reads "Sent" either.
 */
export type SendAnswer =
    | { kind: "sent" }
    | { kind: "not_sent" }
    | { kind: "failed"; reason: ResourceKey | "pin" };

export function sendAnswer(outcome: CryptoTransferOutcome | WithdrawOutcome): SendAnswer {
    switch (outcome.kind) {
        case "sent":
            return { kind: "sent" };
        case "cancelled":
            return { kind: "not_sent" };
        case "pin_failed":
            return { kind: "failed", reason: "pin" };
        case "failed":
            return { kind: "failed", reason: outcome.message };
    }
}
