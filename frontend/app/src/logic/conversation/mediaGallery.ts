import type { ChatEvent, EventWrapper, Message } from "@client";
import type { MediaViewerItem } from "@openchat/ui/src/lib/types";
import type { SavableFile } from "@src/utils/native/saveMedia";
import { captionMarkdown } from "./messageHandlers";
import {
    isMedia,
    mediaHeld,
    mediaTile,
    senderColor,
    type ConversationContext,
    type MediaContent,
} from "./messageRow";

/** One photo, video, GIF or meme in the media viewer, and the message it's in (what its actions act on). */
export type GalleryEntry = {
    evt: EventWrapper<Message<MediaContent>>;
    item: MediaViewerItem;
    /** Where its Download fetches it from, the name it's saved under and its type. */
    download: SavableFile | undefined;
};

/** What the viewer offers on a message's media: each only where the message offers it. */
export type GalleryActions = {
    reply?: () => void;
    forward?: () => void;
    react?: (emoji: string) => void;
};

/**
 * What the viewer offers at item `i`: the actions of the message shown there, which may not be
 * the one opened (#10804 invariant 2). None past the gallery's end.
 */
export function actionsAt(
    entries: GalleryEntry[],
    i: number,
    actions: (evt: EventWrapper<Message>) => GalleryActions,
): GalleryActions {
    const entry = entries[i];
    return entry === undefined ? {} : actions(entry.evt);
}

type GalleryContext = Pick<
    ConversationContext,
    "me" | "you" | "userName" | "avatar" | "dayAndTime" | "media"
>;

/**
 * The media in the loaded events, oldest first, as the viewer pages through them (#10804). A held
 * image or GIF (low bandwidth, not revealed) isn't among them: paging to it would load its full
 * size, which only a click on its own tile may do (5a invariant 1).
 */
export function mediaGallery(
    events: EventWrapper<ChatEvent>[],
    ctx: GalleryContext,
): GalleryEntry[] {
    const entries: GalleryEntry[] = [];
    for (const evt of events) {
        const msg = evt.event;
        if (msg.kind !== "message" || !isMedia(msg.content)) continue;
        const content = msg.content;
        if (mediaHeld(content, msg.messageId, ctx.media)) continue;
        entries.push({
            evt: evt as EventWrapper<Message<MediaContent>>,
            item: {
                ...viewerMedia(content, ctx.media.url),
                sender: msg.sender === ctx.me ? ctx.you : ctx.userName(msg.sender),
                senderColor: senderColor(msg.sender),
                senderAvatar: ctx.avatar(msg.sender),
                when: ctx.dayAndTime(evt.timestamp),
                caption: captionMarkdown(content) ?? "",
                selected: msg.reactions.filter((r) => r.userIds.has(ctx.me)).map((r) => r.reaction),
            },
            download: downloadOf(content, msg.messageId, ctx.media.url),
        });
    }
    return entries;
}

// what the viewer shows: the tile's picture (a video's poster), and a video's or GIF's playable file
function viewerMedia(
    content: MediaContent,
    url: ConversationContext["media"]["url"],
): MediaViewerItem {
    const tile = mediaTile(content, false, url);
    const { src, w, h } = tile.items[0];
    switch (content.kind) {
        case "image_content":
            return { kind: "image", src, w, h, fallback: content.thumbnailData };
        case "meme_fighter_content":
            return { kind: "image", src, w, h };
        case "giphy_content":
            // the desktop rendition is a video, as the old viewers play it
            return { kind: "gif", src, w, h, video: content.desktop.url };
        case "video_content":
            return { kind: "video", src, w, h, video: url(content.videoData.blobUrl) };
    }
}

function downloadOf(
    content: MediaContent,
    messageId: bigint,
    url: ConversationContext["media"]["url"],
): GalleryEntry["download"] {
    const file = (href: string | undefined, kind: string, mimeType: string) =>
        href === undefined
            ? undefined
            : {
                  url: href,
                  name: `${kind}-${messageId}.${mimeType.split("/")[1] ?? "bin"}`,
                  mimeType,
              };
    switch (content.kind) {
        case "image_content":
            return file(url(content.blobUrl), "image", content.mimeType);
        case "video_content":
            return file(url(content.videoData.blobUrl), "video", content.mimeType);
        case "giphy_content":
            return file(content.mobile.url, "gif", content.mobile.mimeType);
        case "meme_fighter_content":
            return file(content.url || undefined, "meme", "image/png");
    }
}
