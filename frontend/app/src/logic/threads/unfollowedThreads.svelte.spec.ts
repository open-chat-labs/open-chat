import {
    ChatMap,
    type GroupChatIdentifier,
    type ThreadPreview,
    type ThreadSyncDetails,
} from "@client";
import { describe, expect, test } from "vitest";
import { UnfollowedThreads } from "./unfollowedThreads.svelte";

const chatId: GroupChatIdentifier = { kind: "group_chat", groupId: "g1" };

const preview = (rootIndex: number) =>
    ({
        chatId,
        rootMessage: { index: rootIndex, timestamp: 1n, event: { messageIndex: rootIndex } },
        latestReplies: [],
        totalReplies: 1,
    }) as unknown as ThreadPreview;

const followed = (...rootIndexes: number[]) => {
    const threads = new ChatMap<ThreadSyncDetails[]>();
    threads.set(
        chatId,
        rootIndexes.map((threadRootMessageIndex) => ({
            threadRootMessageIndex,
            lastUpdated: 1n,
            latestEventIndex: 1,
            latestMessageIndex: 1,
        })),
    );
    return threads;
};

const answering = (answer: boolean) => ({ followThread: async () => answer });

describe("UnfollowedThreads", () => {
    test("an unfollowed thread leaves the list before the call answers", async () => {
        const unfollowed = new UnfollowedThreads();
        const list = [preview(1), preview(2)];
        const call = unfollowed.unfollow(answering(true), list[0]);
        expect(unfollowed.listed(list)).toEqual([preview(2)]);
        expect(await call).toBeUndefined();
        expect(unfollowed.listed(list)).toEqual([preview(2)]);
    });

    test("a failed unfollow lists it again and says so", async () => {
        const unfollowed = new UnfollowedThreads();
        const failure = await unfollowed.unfollow(answering(false), preview(1));
        expect(failure?.key).toBe("unfollowThreadFailed");
        expect(unfollowed.listed([preview(1)])).toEqual([preview(1)]);
    });

    test("it stays hidden while the chats still list it, and shows once followed again", async () => {
        const unfollowed = new UnfollowedThreads();
        await unfollowed.unfollow(answering(true), preview(1));
        unfollowed.followedChanged(followed(1, 2));
        expect(unfollowed.listed([preview(1)])).toEqual([]);
        unfollowed.followedChanged(followed(2));
        unfollowed.followedChanged(followed(1, 2));
        expect(unfollowed.listed([preview(1)])).toEqual([preview(1)]);
    });
});
