import { proposalTopicLabel, type EventWrapper, type Message } from "@client";
import { expiryCountdown } from "./disappearing";
import {
    linkedQuotes,
    messageRow,
    isOpenThread,
    pollTimeLeft,
    prizeCountdown,
    proposalVoting,
    quoteAuthor,
    quoteText,
    rowSender,
    swapTimeLeft,
    threadFaces,
    type ConversationContext,
    type DailyResultView,
    type MessageRow,
    type MessageStatus,
} from "./messageRow";

/**
 * The conversation's rows, kept per event while nothing a row shows changes (the event, its
 * status, the names in it, its quote's text with the mentions named, its sender's picture, and its
 * thread link's state: whether it's the thread open and its unread replies, whether a deleted
 * message is being undeleted, a proposal's type, the reader's vote on it this session, how long
 * its voting has left and whether it's collapsed, and how long a prize, an open swap offer or a
 * disappearing message has left: the screen's clock moves those on), so a row stays the same object,
 * and its bubble isn't redone, as users and other chat state update. The screen clears it when the
 * wording, the day or the chat changes.
 */
export class RowCache {
    #rows = new Map<
        string,
        {
            evt: EventWrapper<Message>;
            status: MessageStatus;
            names: string;
            thread: string;
            undeleting: boolean;
            proposal: string;
            result: string;
            expiry: string;
            row: MessageRow;
        }
    >();

    row(
        key: string,
        evt: EventWrapper<Message>,
        status: MessageStatus,
        ctx: ConversationContext,
    ): MessageRow {
        const msg = evt.event;
        const reply = msg.repliesTo;
        // a quote's mentions are named from the users and user groups, which can load after the row
        // is made; the sender's picture goes with their name: one loading late redoes their rows,
        // as does the profile of the account a relayed message came from (or its linking); so do
        // the names in the messages it links to
        const quoted = reply?.kind === "rehydrated_reply_context" ? reply : undefined;
        const sender = rowSender(msg, ctx);
        const linked = linkedQuotes(msg, ctx).map((l) => `${l.name}\n${l.text}`);
        const names = `${sender.side}\n${sender.senderName}\n${quoted ? `${quoteAuthor(quoted.senderId, quoted.senderContext, ctx)}\n${quoteText(quoted.content, ctx)}` : ""}\n${sender.avatarUrl ?? ""}\n${sender.color}\n${namedInRow(msg, ctx).join("\n")}\n${linked.join("\n")}`;
        // another thread opening, or a thread's replies being read, redoes only the rows it concerns;
        // so does the picture of someone in it loading after the row is made (its link's faces)
        const thread =
            msg.thread === undefined || !ctx.threads
                ? ""
                : `${isOpenThread(msg, ctx.openThread)}|${ctx.unreadInThread(msg.messageIndex)}|${threadFaces(msg.thread, ctx).join(" ")}`;
        // a deleted message's tombstone says while it's being undeleted
        const undeleting = msg.content.kind === "deleted_content" && ctx.undeleting(msg.messageId);
        // a proposal's type (the chat's names load late), a vote cast on it this session, how long
        // its voting has left ("" once it's over) and whether it's collapsed; a prize's time left
        // ("" once it's over, when Claim goes), an open swap offer's (when Accept goes), and a poll's
        const content = msg.content;
        const proposal =
            content.kind === "proposal_content"
                ? `${ctx.proposalVote(msg.messageId) ?? ""}|${proposalTopicLabel(content, ctx.proposalTopics)}|${proposalVoting(content.proposal.deadline, ctx.now).left}|${ctx.proposalCollapsed(msg)}`
                : content.kind === "prize_content" || content.kind === "prize_content_initial"
                  ? prizeKey(prizeCountdown(content.endDate, ctx.now))
                  : content.kind === "p2p_swap_content"
                    ? swapTimeLeft(content, ctx.now)
                    : content.kind === "poll_content"
                      ? pollTimeLeft(content, ctx.now)
                      : "";
        // a daily puzzle result's check against the results index landing, and whether it still
        // offers today's puzzle
        const result =
            content.kind === "daily_result" ? dailyResultKey(ctx.dailyResult(content)) : "";
        // how long a disappearing message has left, beside its time
        const expiry = expiryCountdown(evt, ctx.now);
        const kept = this.#rows.get(key);
        if (
            kept?.evt === evt &&
            kept.status === status &&
            kept.names === names &&
            kept.thread === thread &&
            kept.undeleting === undeleting &&
            kept.proposal === proposal &&
            kept.result === result &&
            kept.expiry === expiry
        ) {
            return kept.row;
        }
        const row = messageRow(evt, status, ctx);
        this.#rows.set(key, {
            evt,
            status,
            names,
            thread,
            undeleting,
            proposal,
            result,
            expiry,
            row,
        });
        return row;
    }

    clear(): void {
        this.#rows.clear();
    }
}

function prizeKey(countdown: { endsIn: string; endingSoon: boolean }): string {
    return `${countdown.endsIn}|${countdown.endingSoon}`;
}

function dailyResultKey(view: DailyResultView): string {
    return `${view.verification.kind}|${view.drawable}|${view.offersPlay}`;
}

/**
 * The names a message's row shows besides its sender's and its quote's, which can load after the
 * row is made: whoever deleted it (its placeholder's popover, or a revealed message's bin's), a
 * transfer's or a prize win's recipient, whoever tipped it (its tip chips' tooltips) and who
 * reacted (its reaction chips').
 */
export function namedInRow(
    msg: Message,
    ctx: Pick<ConversationContext, "userName" | "deletion" | "reactors">,
): string[] {
    const content = msg.content;
    const names: string[] = [];
    if (content.kind === "deleted_content") names.push(ctx.userName(content.deletedBy));
    else if (msg.deleted) {
        // revealed: who deleted it is the server's copy's
        const deletion = ctx.deletion(msg.messageId);
        if (deletion !== undefined) names.push(ctx.userName(deletion.deletedBy));
    }
    if (content.kind === "crypto_content") names.push(ctx.userName(content.transfer.recipient));
    if (content.kind === "prize_winner_content") {
        names.push(ctx.userName(content.transaction.recipient));
    }
    for (const byUser of Object.values(msg.tips)) {
        for (const userId of Object.keys(byUser)) names.push(ctx.userName(userId));
    }
    for (const r of msg.reactions) names.push(ctx.reactors(r.userIds));
    return names;
}
