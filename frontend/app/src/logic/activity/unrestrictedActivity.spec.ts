import type { ChatIdentifier, GroupChatSummary, MessageActivityEvent } from "@client";
import { ModerationFlags } from "@shared";
import { afterEach, describe, expect, test, vi } from "vitest";
import { hiddenUnreadUpTo, unrestrictedActivity } from "./unrestrictedActivity";

const group = (groupId: string, moderationFlags: number) =>
    ({
        kind: "group_chat",
        id: { kind: "group_chat", groupId },
        moderationFlags,
    }) as GroupChatSummary;
const chats = [group("adult", ModerationFlags.Offensive), group("fine", 0)];
const lookup = (id: ChatIdentifier) =>
    chats.find((c) => id.kind === "group_chat" && c.id.groupId === id.groupId);

const mention = (groupId: string) =>
    ({
        messageContext: { chatId: { kind: "group_chat", groupId } },
        activity: "mention",
    }) as MessageActivityEvent;

describe("the activity a build shows", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    test("is all of it outside an app store build", () => {
        const events = [mention("adult"), mention("fine")];
        expect(unrestrictedActivity(events, lookup)).toEqual(events);
    });

    /** #10846 invariant 2: a store build never shows a restricted chat, in Activity included */
    test("in an app store build, leaves out what happened in a restricted chat", async () => {
        vi.stubEnv("OC_APP_STORE", "true");
        vi.resetModules();
        const store = await import("./unrestrictedActivity");
        expect(store.unrestrictedActivity([mention("adult"), mention("fine")], lookup)).toEqual([
            mention("fine"),
        ]);
    });
});

// The summary counts the events a store build hides. With only those unread, the feed has no row
// to open and no "Mark all read", and the tab bar's dot stayed lit.
describe("unread activity that's all hidden", () => {
    const at = (timestamp: bigint) => ({ timestamp }) as MessageActivityEvent;
    const [newest, middle, oldest] = [at(30n), at(20n), at(10n)];

    test("is marked read up to the newest event", () => {
        expect(hiddenUnreadUpTo([newest, middle, oldest], [oldest], 10n)).toBe(30n);
    });

    test("is left alone while something unread shows, which Mark all read will take with it", () => {
        expect(hiddenUnreadUpTo([newest, middle, oldest], [middle, oldest], 10n)).toBeUndefined();
    });

    test("is nothing when the feed is all shown, or all read", () => {
        expect(hiddenUnreadUpTo([newest, oldest], [newest, oldest], 10n)).toBeUndefined();
        expect(hiddenUnreadUpTo([newest, middle, oldest], [oldest], 30n)).toBeUndefined();
    });
});
