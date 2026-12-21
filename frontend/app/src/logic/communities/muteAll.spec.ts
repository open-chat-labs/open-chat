import type { ChatSummary, CommunityIdentifier } from "@client";
import { describe, expect, test } from "vitest";
import {
    allChannelsMuted,
    communityMutes,
    everyoneMutedInAll,
    muteAll,
    mutesByCommunity,
    sameMutes,
} from "./muteAll";

const channel = (communityId: string, muted: boolean, everyoneMuted = false) =>
    ({
        kind: "channel",
        id: { kind: "channel", communityId, channelId: 1 },
        membership: { notificationsMuted: muted, atEveryoneMuted: everyoneMuted },
    }) as ChatSummary;

describe("a community's mutes", () => {
    test("muted when every channel of the user's is", () => {
        expect(allChannelsMuted([channel("c1", true), channel("c1", true)])).toBe(true);
        expect(allChannelsMuted([channel("c1", true), channel("c1", false)])).toBe(false);
        expect(allChannelsMuted([])).toBe(false);
    });

    test("@everyone muted when it is in every channel of the user's", () => {
        expect(everyoneMutedInAll([channel("c1", false, true), channel("c1", true, true)])).toBe(
            true,
        );
        expect(everyoneMutedInAll([channel("c1", true, true), channel("c1", true, false)])).toBe(
            false,
        );
        expect(communityMutes([channel("c1", false, true)])).toEqual({
            muted: false,
            everyoneMuted: true,
        });
    });

    // #11225 invariants 1 and 2: the rail's menus read each community's own channels, so one
    // community's mute never shows as another's, and a change of mute is seen as a change
    test("each community's are worked out from its own channels", () => {
        const group = { kind: "group_chat", membership: { notificationsMuted: true } };
        const before = mutesByCommunity([
            channel("c1", true),
            channel("c1", true, true),
            channel("c2", false, true),
            group as ChatSummary,
        ]);
        expect([...before]).toEqual([
            ["c1", { muted: true, everyoneMuted: false }],
            ["c2", { muted: false, everyoneMuted: true }],
        ]);
        const after = mutesByCommunity([channel("c1", true), channel("c2", true, true)]);
        expect(
            sameMutes(before, mutesByCommunity([channel("c1", true), channel("c2", false, true)])),
        ).toBe(true);
        expect(sameMutes(before, after)).toBe(false);
        // @everyone alone: the rail's menu has to flip for it too
        expect(
            sameMutes(before, mutesByCommunity([channel("c1", true), channel("c2", false, false)])),
        ).toBe(false);
    });

    // #11225 invariant 2: Mute and Unmute @everyone ask for @everyone only, each way, never a
    // channel's own mute (Mute all and Unmute all: the native community.adapter.spec)
    test("Mute and Unmute @everyone ask the client for @everyone, each way", async () => {
        const calls: unknown[][] = [];
        const client = {
            muteAllChannels: async (...args: unknown[]) => {
                calls.push(args);
                return true;
            },
        };
        const id: CommunityIdentifier = { kind: "community", communityId: "c1" };
        expect(await muteAll(client, id, "mute_everyone")).toBe(true);
        expect(await muteAll(client, id, "unmute_everyone")).toBe(true);
        expect(calls).toEqual([
            [id, true, true],
            [id, true, false],
        ]);
    });
});
