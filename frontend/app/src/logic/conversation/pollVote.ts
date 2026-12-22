import {
    ownUserAvatarUrl,
    percentageOfVote,
    pollView,
    pollVoteChange,
    pollVoters,
    votesForAnswer,
    type ChatSummary,
    type Message,
    type OpenChat,
    type PollContent,
    type UserLookup,
} from "@client";
import { cssUrl } from "@openchat/ui/src/lib/cssUrl";
import { swatchFor, type Swatch } from "@src/logic/swatch";

/**
 * A vote on a poll in a chat's timeline, or a thread's (`threadRootMessageIndex`), if the poll can
 * take it (`pollVoteChange`; 5a invariant
 * 4): the vote shows at once, as in the old trees. "none" when there was nothing to send (a DM's
 * poll, or no change), "failed" when the vote didn't go through, for the view to say so.
 */
export async function votePoll(
    client: Pick<OpenChat, "isChatReadOnly" | "registerPollVote">,
    chat: ChatSummary,
    me: string,
    msg: Pick<Message, "sender" | "messageId" | "messageIndex">,
    content: PollContent,
    next: number[],
    threadRootMessageIndex?: number,
): Promise<"voted" | "none" | "failed"> {
    if (chat.kind === "direct_chat") return "none";
    const change = pollVoteChange(
        content,
        { me, sender: msg.sender, direct: false, readonly: client.isChatReadOnly(chat.id) },
        next,
    );
    if (change === undefined) return "none";
    const voted = await client.registerPollVote(
        chat.id,
        threadRootMessageIndex,
        msg.messageId,
        msg.messageIndex,
        change.answerIndex,
        change.type,
    );
    return voted ? "voted" : "failed";
}

/** The most voters' faces a poll's answer shows on its card (PollMessage shows three). */
const POLL_FACES = 3;

/**
 * The faces of those who voted for an answer, on the poll's card (PollMessage's `voters`, CSS
 * backgrounds): their own picture where they have one, else their colour, as a thread's faces.
 * None on an anonymous poll, nor before its votes show (`pollVoters`).
 */
export function voterFaces(
    content: PollContent,
    idx: number,
    showVotes: boolean,
    ctx: { avatar: (userId: string) => string | undefined; face: (userId: string) => string },
): string[] {
    return pollVoters(content, idx, showVotes)
        .slice(0, POLL_FACES)
        .map((userId) => {
            const avatar = ctx.avatar(userId);
            return avatar === undefined
                ? ctx.face(userId)
                : `center/cover no-repeat ${cssUrl(avatar)}`;
        });
}

/** Someone who voted, as the who-voted list shows them (MemberRow). */
export type PollVoter = { userId: string; name: string; image: string; color: Swatch };

/** A poll's answers as the who-voted list shows them: each one's votes, share and voters. */
export type PollVotesList = {
    question: string;
    answers: { label: string; votes: number; percent: number; voters: PollVoter[] }[];
    /** Voters whose users aren't loaded yet, for the screen to load (they show once they are). */
    missing: string[];
};

/**
 * A poll's who-voted list, as the old mobile tree's public votes page: each answer with its votes,
 * its share of them and who cast them. Nobody on an anonymous poll, nor before its votes show
 * (`pollVoters`).
 */
export function pollVotesList(
    content: PollContent,
    reader: { me: string; sender: string },
    users: UserLookup,
): PollVotesList {
    const { showVotes } = pollView(content, { ...reader, direct: false, readonly: false });
    const missing: string[] = [];
    const answers = content.config.options.map((label, i) => ({
        label,
        votes: votesForAnswer(content, i),
        percent: Math.round(percentageOfVote(content, i) * 10) / 10,
        voters: pollVoters(content, i, showVotes).flatMap((userId): PollVoter[] => {
            const user = users.get(userId);
            if (user === undefined) {
                missing.push(userId);
                return [];
            }
            return [
                {
                    userId,
                    name: user.displayName ?? user.username,
                    image: ownUserAvatarUrl(user) ?? "",
                    color: swatchFor(userId),
                },
            ];
        }),
    }));
    return { question: content.config.text ?? "", answers, missing };
}
