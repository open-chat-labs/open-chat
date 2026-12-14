import type { EnhancedExternalBot } from "@client";
import { PendingRemovals } from "@src/logic/chats/pendingRemovals.svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
    botRows,
    botsPageState,
    checkWebhookName,
    regenerateWebhookUrl,
    removeBotKey,
    removeBotWithUndo,
} from "./bots.adapter";
import { detailsState } from "../communitySettings/communitySettings.adapter";

const community = { kind: "community", communityId: "c1" } as const;

describe("Bots and webhooks", () => {
    // #11105 invariant 1: neither list is shown, so neither says there are none, before it's loaded
    describe("before the lists have loaded", () => {
        test("a group's bots wait for its details, and its webhooks with them", () => {
            expect(botsPageState(undefined, detailsState(true, false, true), true)).toEqual({
                bots: "failed",
                webhooks: undefined,
            });
            expect(botsPageState(undefined, detailsState(true, false, false), true)).toEqual({
                bots: "loading",
                webhooks: undefined,
            });
            expect(botsPageState(undefined, detailsState(true, true, false), true)).toEqual({
                bots: "held",
                webhooks: "held",
            });
        });

        test("a channel's bots wait for its community's details, its webhooks for its own", () => {
            expect(botsPageState("failed", "held", true)).toEqual({
                bots: "failed",
                webhooks: "held",
            });
            expect(botsPageState("held", "loading", true)).toEqual({
                bots: "held",
                webhooks: "loading",
            });
        });

        test("bots installed wait for the list of all bots, which names them", () => {
            expect(botsPageState(undefined, "held", false).bots).toBe("loading");
        });
    });

    describe("removing a bot", () => {
        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        function setup() {
            const uninstallBot = vi.fn(async () => true);
            const undo: { run?: () => void } = {};
            const removals = new PendingRemovals(5000);
            const context = {
                removals,
                toast: vi.fn((_: string, u?: unknown) => {
                    undo.run = u as () => void;
                    return () => {};
                }),
            };
            removeBotWithUndo({ uninstallBot }, context, community, "b1", "Price bot removed");
            return { uninstallBot, undo, removals };
        }

        // #10373 invariant: Remove bot takes it off the list at once and sends nothing until its
        // Undo has gone; Undo brings it back having sent nothing
        test("sends the uninstall only once the Undo has gone", () => {
            const { uninstallBot, removals } = setup();
            expect(removals.has(removeBotKey(community, "b1"))).toBe(true);
            vi.advanceTimersByTime(4999);
            expect(uninstallBot).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(uninstallBot).toHaveBeenCalledWith(community, "b1");
        });

        // #11029 invariant 2: a direct chat's bot hides its chat, whose opening takes it back
        test("hides a direct chat's bot by its chat", () => {
            const uninstallBot = vi.fn(async () => true);
            const removals = new PendingRemovals(5000);
            const me = { kind: "direct_chat", userId: "me" } as const;
            const context = { removals, toast: () => () => {} };
            removeBotWithUndo({ uninstallBot }, context, me, "b1", "Removed", "dm-b1");
            expect(removals.has("dm-b1")).toBe(true);
            vi.advanceTimersByTime(5000);
            expect(uninstallBot).toHaveBeenCalledWith(me, "b1");
        });

        test("sends nothing when it's undone", () => {
            const { uninstallBot, undo, removals } = setup();
            undo.run?.();
            vi.advanceTimersByTime(10000);
            expect(uninstallBot).not.toHaveBeenCalled();
            expect(removals.has(removeBotKey(community, "b1"))).toBe(false);
        });
    });

    test("lists the bots by name with what each may do, less one waiting to be removed", () => {
        const bot = (id: string, name: string, chat: string[], message: string[]) =>
            ({
                id,
                name,
                grantedPermissions: {
                    command: {
                        chatPermissions: chat,
                        communityPermissions: [],
                        messagePermissions: message,
                    },
                    autonomous: {
                        chatPermissions: [],
                        communityPermissions: [],
                        messagePermissions: message,
                    },
                },
            }) as unknown as EnhancedExternalBot;
        const rows = botRows(
            [
                bot("b2", "Zed", [], []),
                bot("b1", "Alpha", ["pinMessages"], ["text"]),
                bot("b3", "Mid", [], []),
            ],
            (scope, name) => `${scope}.${name}`,
            (id) => id === "b3",
        );
        expect(rows.map((r) => [r.name, r.can])).toEqual([
            ["Alpha", "chat.pinMessages · message.text"],
            ["Zed", ""],
        ]);
    });

    test("takes a webhook name of letters, digits and underscores, unique ignoring case", () => {
        const check = (name: string) => checkWebhookName(name, ["deploy_bot"], 3, 15);
        expect(check("ci_alerts")).toBe("ok");
        expect(check("")).toBe("empty");
        expect(check("ci alerts")).toBe("invalid");
        expect(check("ci")).toBe("length");
        expect(check("Deploy_Bot")).toBe("taken");
    });
});

describe("a webhook's URL", () => {
    // #10373 invariant (review round one): once a webhook's URL is regenerated, the old one is
    // revoked, so nothing goes on offering it to copy: the list under the webhook's screen reads
    // the same URLs
    test("is the new one everywhere once it's regenerated", async () => {
        const urls = new Map([["h1", "https://old"]]);
        const client = {
            regenerateWebhook: vi.fn(async () => "s2"),
            webhookUrl: vi.fn(({ secret }: { secret?: string }) => `https://new/${secret}`),
        };
        const chatId = { kind: "group_chat", groupId: "g1" } as const;
        expect(await regenerateWebhookUrl(client, chatId, "h1", urls)).toBe("https://new/s2");
        expect(urls.get("h1")).toBe("https://new/s2");
    });
});
