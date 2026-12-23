import { formatClock, type MessageContent } from "@client";
import type { GroupMessage } from "@openchat/ui/src/lib/types";
import { getProxyAdjustedBlobUrl } from "@src/utils/media";
import { observeIntersection } from "@src/utils/sharedIntersectionObserver";
import { withFields } from "./messageRow";
import { readVideoDuration, VideoDurations } from "./videoDurations.svelte";

// How long a chat's videos run, for their tiles, in both v3 trees. A message doesn't say, so it's
// read from the start of the video's file, by URL, and kept until the app is reloaded.

const lengths = new VideoDurations(readVideoDuration);

/**
 * The video to read the length of for a message's tile on screen: none for anything but a video,
 * and none in low bandwidth, where nothing is fetched for it (#11208).
 */
export function videoToMeasure(content: MessageContent, lowBandwidth: boolean): string | undefined {
    if (lowBandwidth || content.kind !== "video_content") return undefined;
    return getProxyAdjustedBlobUrl(content.videoData.blobUrl);
}

/**
 * A video's message with its length ("0:42") once that's known, and none until then. It's a getter,
 * so the row isn't redone when the length comes in. Any other message as it is.
 */
export function withVideoLength(
    message: GroupMessage,
    content: MessageContent,
    known: Pick<VideoDurations, "of"> = lengths,
): GroupMessage {
    if (message.kind !== "video" || content.kind !== "video_content") return message;
    const url = getProxyAdjustedBlobUrl(content.videoData.blobUrl);
    if (url === undefined) return message;
    return withFields(message, {
        get duration() {
            const seconds = known.of(url);
            return seconds === undefined ? undefined : formatClock(seconds);
        },
    });
}

/** How many tiles on screen each video being read is for: the same one can show in two places. */
const onScreen = new Map<string, number>();

/**
 * Reads a video's length (`videoToMeasure`) once its row is on screen. One scrolled away before
 * it's read is let go, so scrolling through a chat doesn't read every video on the way, unless it's
 * on screen somewhere else too.
 */
export function measureVideo(
    node: HTMLElement,
    url: string | undefined,
    from: Pick<VideoDurations, "want" | "drop"> = lengths,
) {
    let watched = url;
    let stop = watch(node, url, from);
    return {
        update(next: string | undefined) {
            if (next === watched) return;
            stop?.();
            watched = next;
            stop = watch(node, next, from);
        },
        destroy: () => stop?.(),
    };
}

function watch(
    node: HTMLElement,
    url: string | undefined,
    from: Pick<VideoDurations, "want" | "drop">,
): (() => void) | undefined {
    if (url === undefined) return undefined;
    let shown = false;
    const show = (now: boolean) => {
        if (now === shown) return;
        shown = now;
        const count = (onScreen.get(url) ?? 0) + (now ? 1 : -1);
        if (count > 0) {
            onScreen.set(url, count);
        } else {
            onScreen.delete(url);
        }
        if (now) {
            from.want([{ id: url, url }]);
        } else if (count === 0) {
            from.drop(url);
        }
    };
    const unobserve = observeIntersection(node, (entry) => show(entry.isIntersecting));
    return () => {
        unobserve();
        show(false);
    };
}
