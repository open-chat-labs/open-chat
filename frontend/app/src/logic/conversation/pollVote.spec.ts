import type { ChatSummary, PollContent, UserSummary } from "@client";
import { describe, expect, test, vi } from "vitest";
import { pollVotesList, votePoll } from "./pollVote";

function poll(user: number[] = []): PollContent {
    return {
        kind: "poll_content",
        votes: { total: { kind: "anonymous_poll_votes", votes: {} }, user },
        config: {
            allowMultipleVotesPerUser: false,
            allowUserToChangeVote: true,
            showVotesBeforeEndDate: true,
            anonymous: true,
            options: ["a", "b"],
        },
        ended: false,
    };
}

const group = { kind: "group_chat", id: { kind: "group_chat", groupId: "g" } } as ChatSummary;
const dm = { kind: "direct_chat", id: { kind: "direct_chat", userId: "u" } } as ChatSummary;
const msg = { sender: "alice", messageId: 9n, messageIndex: 4 };

function client(voted: boolean) {
    return {
        isChatReadOnly: vi.fn(() => false),
        registerPollVote: vi.fn(async () => voted),
    };
}

describe("a vote on a poll", () => {
    test("registers the answer added, and says when it didn't go through", async () => {
        const ok = client(true);
        expect(await votePoll(ok, group, "me", msg, poll(), [1])).toBe("voted");
        expect(ok.registerPollVote).toHaveBeenCalledWith(group.id, undefined, 9n, 4, 1, "register");
        expect(await votePoll(client(false), group, "me", msg, poll(), [1])).toBe("failed");
    });

    test("takes back the answer removed", async () => {
        const ok = client(true);
        await votePoll(ok, group, "me", msg, poll([0]), []);
        expect(ok.registerPollVote).toHaveBeenCalledWith(group.id, undefined, 9n, 4, 0, "delete");
    });

    test("sends nothing in a DM, or when nothing changed", async () => {
        const ok = client(true);
        expect(await votePoll(ok, dm, "me", msg, poll(), [1])).toBe("none");
        expect(await votePoll(ok, group, "me", msg, poll([1]), [1])).toBe("none");
        expect(ok.registerPollVote).not.toHaveBeenCalled();
    });
});

describe("a poll's who-voted list", () => {
    const users = new Map([
        ["alice", { userId: "alice", username: "alice", displayName: "Alice" } as UserSummary],
    ]);
    // votes naming their voters, given to an anonymous poll too, so it's the poll's own setting
    // that hides them
    const voted = (anonymous: boolean): PollContent => ({
        ...poll([0]),
        votes: {
            total: { kind: "visible_poll_votes", votes: { 0: ["alice", "bob"] } },
            user: [0],
        },
        config: { ...poll().config, anonymous },
    });
    const reader = { me: "me", sender: "alice" };

    test("names a public poll's voters, and those still to load", () => {
        const list = pollVotesList(voted(false), reader, users);
        expect(list.answers[0].voters.map((v) => v.name)).toEqual(["Alice"]);
        expect(list.missing).toEqual(["bob"]);
    });

    // #10807 invariant 1
    test("an anonymous poll never shows who voted for what", () => {
        const list = pollVotesList(voted(true), reader, users);
        expect(list.answers.map((a) => a.voters)).toEqual([[], []]);
        expect(list.missing).toEqual([]);
    });

    // #11023 invariant: the votes name their voters here too, so it's the poll's setting that
    // hides them
    test("a poll that hides its votes until it ends names no voter before then", () => {
        const open = voted(false);
        const hiding: PollContent = {
            ...open,
            config: { ...open.config, showVotesBeforeEndDate: false, endDate: 1n },
        };
        const before = pollVotesList(hiding, reader, users);
        expect(before.answers.map((a) => a.voters)).toEqual([[], []]);
        expect(before.missing).toEqual([]);
        const after = pollVotesList({ ...hiding, ended: true }, reader, users);
        expect(after.answers[0].voters.map((v) => v.name)).toEqual(["Alice"]);
    });
});
