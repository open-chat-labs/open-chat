import type { ChatIdentifier, GroupChatSummary, MessageActivityEvent } from "@client";
import { ModerationFlags } from "@shared";
import { afterEach, describe, expect, test, vi } from "vitest";
import { unrestrictedActivity } from "./unrestrictedActivity";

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
