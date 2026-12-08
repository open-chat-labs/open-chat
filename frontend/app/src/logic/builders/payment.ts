// What the composer's payment builders (Send crypto, Prize, Swap offer) share in both trees: a
// token's face, who a transfer can go to, and amounts as the chip says them and a field holds them.
import {
    formatTokens,
    ownUserAvatarUrl,
    type CryptocurrencyDetails,
    type EnhancedTokenDetails,
    type UserSummary,
} from "@client";
import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/avatarGradients";
import type { TokenRef, Transfer } from "@openchat/ui/src/lib/types";
import { swatchFor } from "@src/logic/chats/chatRow";

/** A library resource key (or the app's) with its values, in the app's language. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

/** A token's face: its symbol's first letter on the swatch its ledger picks (as the wallet's). */
export function tokenRef(token: Pick<EnhancedTokenDetails, "symbol" | "ledger">): TokenRef {
    return {
        symbol: token.symbol,
        mark: token.symbol.slice(0, 1),
        gradient: AVATAR_GRADIENTS[swatchFor(token.ledger)],
    };
}

/** Someone a transfer can go to (the library's `CryptoMember`), with their own picture. */
export type CryptoMember = Transfer["recipient"] & { avatarUrl?: string };

/** Someone a transfer can go to, as `SendCryptoDialog` lists them, with their own picture. */
export function cryptoMember(user: UserSummary): CryptoMember {
    return {
        id: user.userId,
        name: user.displayName ?? user.username,
        handle: `@${user.username}`,
        avatarUrl: ownUserAvatarUrl(user),
    };
}

/**
 * Whoever in a chat a transfer can go to, as Send crypto lists them: not the user, nor a bot or
 * anyone not loaded (`users` has no summary for them).
 */
export function payableMembers(
    memberIds: Iterable<string>,
    users: { get(userId: string): UserSummary | undefined },
    me: string,
): CryptoMember[] {
    return [...memberIds].flatMap((userId) => {
        const user = users.get(userId);
        return user === undefined || user.kind === "bot" || userId === me
            ? []
            : [cryptoMember(user)];
    });
}

/** What a staged payment's chip needs to know of its token (the registry's). */
export type TokenFacts = Pick<
    CryptocurrencyDetails,
    "symbol" | "ledger" | "decimals" | "transferFee"
>;

/** An amount in a token, as the composer's chip says it: "1.5 ICP". */
export function tokenAmount(amount: bigint, token: TokenFacts): string {
    return `${formatTokens(amount, token.decimals)} ${token.symbol}`;
}

/** An amount as a builder's field holds it: its digits with a "." (no grouping), in full. */
export function typedAmount(amount: bigint, decimals: number): string {
    return formatTokens(amount, decimals, ".", true);
}

/** The index of the entry in `list` nearest `ms` (a builder's durations). */
export function nearest(list: number[], ms: number): number {
    let best = 0;
    list.forEach((d, i) => {
        if (Math.abs(d - ms) < Math.abs(list[best] - ms)) best = i;
    });
    return best;
}
