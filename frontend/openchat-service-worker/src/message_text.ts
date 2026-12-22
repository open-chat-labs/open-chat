import type { CryptoTransferDetails } from "@shared";

/** The body of a message's notification: its text, or a description of a message without any */
export function messageText(
    messageText: string | undefined,
    messageType: string,
    cryptoTransfer: CryptoTransferDetails | undefined,
    tokenDecimals: number | undefined,
): string {
    if (messageText !== undefined && messageText.length > 0) {
        return messageText.replace(/@(?:CustomEmoji|CE)\(([^)]+)\)/g, (_, p1) => {
            return `:${p1}:`;
        });
    }

    if (cryptoTransfer !== undefined) {
        const { amount, symbol } = cryptoTransfer;
        // Without the token's decimals any amount would be a guess, and could be out by a factor
        // of billions
        return tokenDecimals !== undefined
            ? `Sent ${formatAmount(amount, tokenDecimals)} ${symbol}`
            : `Sent ${symbol}`;
    }

    return messageType === "Poll" ? "Created a poll" : `${messageTypeName(messageType)} message`;
}

// All the amount's figures, with up to two decimal places kept ("1.50"), as the client's
// formatExactTokens shows an amount being sent. This worker doesn't bundle the client.
function formatAmount(amount: bigint, decimals: number): string {
    const digits = amount.toString().padStart(decimals + 1, "0");
    const point = digits.length - decimals;
    const minDecimalPlaces = Math.max(0, Math.min(2, 6 - point));
    const fraction =
        digits.slice(point, point + minDecimalPlaces) +
        digits.slice(point + minDecimalPlaces).replace(/0+$/, "");
    return digits.slice(0, point) + (fraction.length > 0 ? `.${fraction}` : "");
}

// The backend names a type in PascalCase ("VideoCall", "P2PSwap"), except a custom type, which has
// whatever name its creator gave it ("user_referral_card")
function messageTypeName(messageType: string): string {
    const [first, ...rest] = messageType
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
        .split(/[ _]+/);
    const name = [first, ...rest.map((word) => word.toLowerCase())].join(" ");
    return name.charAt(0).toUpperCase() + name.slice(1);
}
