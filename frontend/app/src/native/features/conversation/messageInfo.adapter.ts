import type { Message } from "@client";
import {
    tippers,
    type MessageStatus,
    type TipChipContext,
} from "@src/logic/conversation/messageRow";

// A message's info (native design notes §3.3): its status in words, its reactions as rows of who
// added which, and its tips as rows of who gave how much.

/** A DM's own message's status, as the info's Status row says it (the double tick, "delivered", is read). */
export function infoStatus(status: MessageStatus): string {
    switch (status) {
        case "sending":
            return "native.conversation.info.sending";
        case "failed":
            return "native.conversation.info.failed";
        case "delivered":
            return "native.conversation.info.read";
        case "sent":
            return "native.conversation.info.sent";
    }
}

export type ReactionRow = { userId: string; name: string; emoji: string };

/**
 * Who reacted with what: a row for each, by reaction as the message lists them, the reader's own
 * first in each, then by name.
 */
export function reactionRows(
    reactions: readonly { reaction: string; userIds: ReadonlySet<string> }[],
    me: string,
    name: (userId: string) => string,
): ReactionRow[] {
    return reactions.flatMap((r) =>
        [...r.userIds]
            .map((userId) => ({ userId, name: name(userId), emoji: r.reaction }))
            .sort(readerFirst(me)),
    );
}

export type TipRow = { userId: string; name: string; ledger: string; amount: string };

/**
 * Who tipped and how much ("1.5 CHAT"): a row for each, by token, the reader's own first in each,
 * then by name. A token the registry doesn't carry has none, as it has no chip (`tipChips`).
 */
export function tipRows(tips: Message["tips"], ctx: TipChipContext): TipRow[] {
    return Object.entries(tips).flatMap(([ledger, byUser]) => {
        const token = ctx.token(ledger);
        if (token === undefined) return [];
        return tippers(byUser, token.amount, ctx)
            .map((t) => ({ ...t, ledger, amount: `${t.amount} ${token.symbol}` }))
            .sort(readerFirst(ctx.me));
    });
}

type Named = { userId: string; name: string };

function readerFirst(me: string): (a: Named, b: Named) => number {
    return (a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : a.name.localeCompare(b.name));
}
