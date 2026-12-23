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

/**
 * Reads a video's length (`videoToMeasure`) once its row is on screen. One scrolled away before
 * it's read is let go, so scrolling through a chat doesn't read every video on the way.
 */
export function measureVideo(node: HTMLElement, url: string | undefined) {
    let watched = url;
    let stop = watch(node, url);
    return {
        update(next: string | undefined) {
            if (next === watched) return;
            stop?.();
            watched = next;
            stop = watch(node, next);
        },
        destroy: () => stop?.(),
    };
}

function watch(node: HTMLElement, url: string | undefined): (() => void) | undefined {
    if (url === undefined) return undefined;
    const unobserve = observeIntersection(node, (entry) => {
        if (entry.isIntersecting) lengths.want([{ id: url, url }]);
        else lengths.drop(url);
    });
    return () => {
        unobserve();
        lengths.drop(url);
    };
}
