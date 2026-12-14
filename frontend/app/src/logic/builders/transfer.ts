// A transfer from Send crypto, staged in the composer (both trees): as the composer's chip shows it
// and as the builder edits it again.
import {
    formatExactTokens,
    LEDGER_CANISTER_ICP,
    walletApprovalFee,
    type AttachmentContent,
    type CryptocurrencyContent,
    type UserSummary,
} from "@client";
import type { Transfer } from "@openchat/ui/src/lib/types";
import { formatConvertedValue } from "@src/logic/wallet/walletState.svelte";
import { wholeTokens } from "@src/logic/wallet/walletTokens";
import {
    cryptoMember,
    tokenRef,
    typedAmount,
    type CryptoMember,
    type TokenFacts,
    type Translate,
} from "./payment";

/**
 * A transfer staged in the composer, as the composer's chip shows it and as `SendCryptoDialog`
 * edits it again: the amount, who it goes to and its dollar value, and what it costs with the fees
 * (the transfer's and its approval's). None for a transfer that isn't pending.
 */
export function composerTransfer(
    content: CryptocurrencyContent,
    token: TokenFacts,
    price: number | undefined,
    recipient: UserSummary | undefined,
    t: Translate,
): Transfer | undefined {
    const transfer = content.transfer;
    if (transfer.kind !== "pending") return undefined;
    const fee = (transfer.feeE8s ?? token.transferFee) + walletApprovalFee(token.transferFee);
    const usd = price === undefined ? 0 : wholeTokens(transfer.amountE8s, token.decimals) * price;
    const usdText = price === undefined ? "" : formatConvertedValue("usd", usd);
    const member: CryptoMember =
        recipient === undefined
            ? { id: transfer.recipient, name: transfer.recipient, handle: "" }
            : cryptoMember(recipient);
    const amountText = formatExactTokens(transfer.amountE8s, token);
    return {
        type: "transfer",
        token: tokenRef(token),
        amount: transfer.amountE8s,
        amountText,
        usd,
        usdText,
        recipient: { id: member.id, name: member.name, handle: member.handle },
        fee,
        feeText: formatExactTokens(fee, token),
        totalText: formatExactTokens(transfer.amountE8s + fee, token),
        title: amountText,
        summary: t("ui.sendCryptoDialog.summary", { handle: member.handle, usd: usdText }),
        draft: {
            tok: token.ledger,
            amt: typedAmount(transfer.amountE8s, token.decimals),
            to: transfer.recipient,
        },
    };
}

/**
 * The draft's attachment as the composer's chip shows it, when it's a pending transfer in a token
 * the registry carries (`tokens`, by ledger); none for anything else.
 */
export function stagedTransfer(
    content: AttachmentContent | undefined,
    tokens: { get(ledger: string): TokenFacts | undefined },
    prices: { get(ledger: string): { toUSD?: number } | undefined },
    users: { get(userId: string): UserSummary | undefined },
    t: Translate,
): Transfer | undefined {
    if (content?.kind !== "crypto_content") return undefined;
    const transfer = content.transfer;
    if (transfer.kind !== "pending") return undefined;
    const token = tokens.get(transfer.ledger);
    if (token === undefined) return undefined;
    return composerTransfer(
        content,
        token,
        prices.get(transfer.ledger)?.toUSD,
        users.get(transfer.recipient),
        t,
    );
}

/**
 * Where Send crypto starts: a staged transfer being edited (the chip's Edit) keeps its own token,
 * amount and recipient; a new one starts from the token last sent (else ICP), with nothing typed,
 * to `defaultReceiver` (the one the draft replies to).
 */
export function transferStart(
    editing: AttachmentContent | undefined,
    lastSent: string | undefined,
    defaultReceiver: string | undefined,
): { ledger: string; amount: bigint; recipient: string | undefined } {
    if (editing?.kind === "crypto_content" && editing.transfer.kind === "pending") {
        const { ledger, amountE8s, recipient } = editing.transfer;
        return { ledger, amount: amountE8s, recipient };
    }
    return { ledger: lastSent ?? LEDGER_CANISTER_ICP, amount: 0n, recipient: defaultReceiver };
}
