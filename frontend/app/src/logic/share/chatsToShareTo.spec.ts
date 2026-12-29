import type {
    CommunitySummary,
    DirectChatSummary,
    GroupChatSummary,
    UserLookup,
    UserSummary,
} from "@client";
import { ChatSet, ModerationFlags } from "@shared";
import { afterEach, describe, expect, test, vi } from "vitest";
import { chatsToShareTo, chatToLeaveOut } from "./chatsToShareTo";

const dm = (userId: string) =>
    ({
        kind: "direct_chat",
        id: { kind: "direct_chat", userId },
        them: { userId },
    }) as DirectChatSummary;

const user = (userId: string, username: string, displayName?: string) =>
    ({ kind: "user", userId, username, displayName }) as UserSummary;

describe("the chats to share to", () => {
    test("a DM goes by its user's display name as plain text, not marked up bold", () => {
        const users: UserLookup = new Map([
            ["u1", user("u1", "zoe", "Zoe")],
            ["u2", user("u2", "adam")],
        ]);
        const targets = chatsToShareTo(
            { canSendMessage: () => true },
            {
                directChats: [dm("u1"), dm("u2")],
                groupChats: [],
                communities: [],
                favourites: new Set(),
                users,
            },
            undefined,
            "",
        );
        expect(targets.directChats.map((t) => [t.name, t.username])).toEqual([
            ["adam", "adam"],
            ["Zoe", "zoe"],
        ]);
    });
});

describe("the open chat (#11476)", () => {
    const offered = (purpose: "share" | "forward") =>
        chatsToShareTo(
            { canSendMessage: ({ kind }) => kind === "direct_chat" },
            {
                directChats: [dm("open"), dm("other")],
                groupChats: [],
                communities: [],
                favourites: new Set(),
                users: new Map([
                    ["open", user("open", "open")],
                    ["other", user("other", "other")],
                ]),
            },
            chatToLeaveOut(purpose, dm("open").id),
            "",
        ).directChats.map((t) => t.name);

    test("sharing in from another app offers it", () => {
        expect(offered("share")).toEqual(["open", "other"]);
    });

    test("forwarding leaves it out: the message comes from it", () => {
        expect(offered("forward")).toEqual(["other"]);
    });
});

describe("the chats to share to in an app store build", () => {
    const group = (groupId: string, moderationFlags: number) =>
        ({
            kind: "group_chat",
            id: { kind: "group_chat", groupId },
            name: groupId,
            moderationFlags,
        }) as GroupChatSummary;
    const community = (communityId: string, moderationFlags: number) =>
        ({
            kind: "community",
            id: { kind: "community", communityId },
            name: communityId,
            moderationFlags,
            channels: [
                {
                    kind: "channel",
                    id: { kind: "channel", communityId, channelId: 1 },
                    name: `${communityId} general`,
                },
            ],
        }) as CommunitySummary;

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    /** #10846 invariant 2: a store build never shows a restricted chat or community */
    test("offers no restricted group, community or favourite channel in one", async () => {
        vi.stubEnv("OC_APP_STORE", "true");
        vi.resetModules();
        const store = await import("./chatsToShareTo");
        const adult = community("adult", ModerationFlags.Adult);
        const fine = community("fine", 0);
        const targets = store.chatsToShareTo(
            { canSendMessage: () => true },
            {
                directChats: [],
                groupChats: [group("offensive", ModerationFlags.Offensive), group("ok", 0)],
                communities: [adult, fine],
                favourites: new ChatSet([adult.channels[0].id, fine.channels[0].id]),
                users: new Map(),
            },
            undefined,
            "",
        );

        expect(targets.groupChats.map((t) => t.name)).toEqual(["ok"]);
        expect(targets.communities.map((c) => c.community.name)).toEqual(["fine"]);
        expect(targets.favourites.map((t) => t.name)).toEqual(["fine general"]);
    });
});
