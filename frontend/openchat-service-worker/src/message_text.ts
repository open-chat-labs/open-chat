import type { CryptoTransferDetails } from "@shared";

/** The body of a message's notification: its text, or a description of a message without any */
export function messageText(
    messageText: string | undefined,
    messageType: string,
    cryptoTransfer: CryptoTransferDetails | undefined,
): string {
    if (messageText !== undefined && messageText.length > 0) {
        return messageText.replace(/@(?:CustomEmoji|CE)\(([^)]+)\)/g, (_, p1) => {
            return `:${p1}:`;
        });
    }

    if (cryptoTransfer !== undefined) {
        return `Sent ${Number(cryptoTransfer.amount) / Math.pow(10, 8)} ${cryptoTransfer.symbol}`;
    }

    return messageType === "Poll" ? "Created a poll" : `${messageTypeName(messageType)} message`;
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
