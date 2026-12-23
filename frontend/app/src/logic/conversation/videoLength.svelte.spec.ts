import type { MessageContent } from "@client";
import type { GroupMessage } from "@openchat/ui/src/lib/types";
import { describe, expect, test, vi } from "vitest";
import { VideoDurations } from "./videoDurations.svelte";
import { measureVideo, videoToMeasure, withVideoLength } from "./videoLength.svelte";

const observed = new Map<unknown, (entry: { isIntersecting: boolean }) => void>();
vi.mock("@src/utils/sharedIntersectionObserver", () => ({
    observeIntersection: (
        node: unknown,
        handler: (entry: { isIntersecting: boolean }) => void,
    ) => {
        observed.set(node, handler);
        return () => observed.delete(node);
    },
}));

const URL = "https://bucket.raw.icp0.io/files/1";
const video = { kind: "video_content", videoData: { blobUrl: URL } } as MessageContent;
const tile: GroupMessage = { kind: "video", time: "", items: [] };

describe("the length on a video message's tile (#11208)", () => {
    test("invariant 1: shows as m:ss once it's read, and nothing until then", async () => {
        const lengths = new VideoDurations(async () => 41.6);
        const shown = withVideoLength(tile, video, lengths);
        expect(shown).toHaveProperty("duration", undefined);
        lengths.want([{ id: URL, url: URL }]);
        await vi.waitFor(() => expect(shown).toHaveProperty("duration", "0:42"));
    });

    test("invariant 1: shows nothing for a length that can't be read, or has no end", async () => {
        for (const read of [undefined, Infinity, 0]) {
            const lengths = new VideoDurations(async () => read);
            lengths.want([{ id: URL, url: URL }]);
            await new Promise((resolve) => setTimeout(resolve));
            expect(withVideoLength(tile, video, lengths)).toHaveProperty("duration", undefined);
        }
    });

    test("invariant 2: is read for a video, and not in low bandwidth", () => {
        expect(videoToMeasure(video, false)).toBe(URL);
        expect(videoToMeasure(video, true)).toBeUndefined();
        const image = { kind: "image_content", blobUrl: URL } as MessageContent;
        expect(videoToMeasure(image, false)).toBeUndefined();
    });

    test("invariants 3 and 4: is let go once it's on screen nowhere, not while another place shows it", () => {
        const from = { want: vi.fn(), drop: vi.fn() };
        const [chat, pinned] = [{} as HTMLElement, {} as HTMLElement];
        const inChat = measureVideo(chat, URL, from);
        const inPinned = measureVideo(pinned, URL, from);
        observed.get(chat)?.({ isIntersecting: true });
        // a row off screen reports so as it mounts
        observed.get(pinned)?.({ isIntersecting: false });
        expect(from.want).toHaveBeenCalledWith([{ id: URL, url: URL }]);
        observed.get(pinned)?.({ isIntersecting: true });
        inPinned.destroy();
        expect(from.drop).not.toHaveBeenCalled();
        observed.get(chat)?.({ isIntersecting: false });
        expect(from.drop).toHaveBeenCalledExactlyOnceWith(URL);
        inChat.destroy();
    });
});
