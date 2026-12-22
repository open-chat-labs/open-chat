import type { ChannelIdentifier, ChannelMatch } from "@client";
import { describe, expect, test } from "vitest";
import { canReadChannel, otherChannels } from "./otherChannels";

function channel(channelId: number, flags: Partial<ChannelMatch> = {}): ChannelMatch {
    return {
        id: { kind: "channel", communityId: "c", channelId },
        name: `channel ${channelId}`,
        public: true,
        invited: false,
        ...flags,
    } as ChannelMatch;
}

describe("a community's other channels", () => {
    test("are those found the user isn't in, in the order found", () => {
        const joined = new Set([2]);
        const gone = (id: ChannelIdentifier) => joined.has(id.channelId);
        const found = otherChannels([channel(3), channel(2), channel(1)], gone, false);
        expect(found.map((c) => c.id.channelId)).toEqual([3, 1]);
    });

    const mixed = [
        channel(1),
        channel(2, { public: false }),
        channel(3, { public: false, invited: true }),
    ];
    const listed = (canDelete: boolean) =>
        otherChannels(mixed, () => false, canDelete).map((c) => c.id.channelId);

    // #11215 and #11235
    test("invariant: someone who isn't an owner is never shown a private channel they can't read", () => {
        expect(listed(false)).toEqual([1, 3]);
    });

    test("invariant: an owner is shown the private channels they aren't in, which they can't read", () => {
        expect(listed(true)).toEqual([1, 2, 3]);
        expect(canReadChannel(mixed[1])).toBe(false);
    });

    test("can be read when public, or private and invited to", () => {
        expect(canReadChannel(channel(1))).toBe(true);
        expect(canReadChannel(channel(1, { public: false }))).toBe(false);
        expect(canReadChannel(channel(1, { public: false, invited: true }))).toBe(true);
    });
});
