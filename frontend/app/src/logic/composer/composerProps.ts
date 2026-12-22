import {
    formatFileSize,
    i18nKey,
    mentionCandidateKey,
    mentionName,
    messageContextsEqual,
    type AttachmentContent,
    type DraftRestored,
    type EnhancedReplyContext,
    type EventWrapper,
    type KlipyObject,
    type Message,
    type MessageContext,
    type UserOrUserGroup,
    type UserSummary,
} from "@client";
import type {
    ComposerAttachment,
    ComposerContext,
    ComposerGif,
    ComposerGifs,
    ComposerMention,
} from "@openchat/ui/src/lib/types";
import { cssUrl } from "@openchat/ui/src/lib/cssUrl";
import type { GifFeed } from "@src/logic/composer/gifFeed.svelte";
import { gifCredit } from "@src/logic/composer/gifs";
import { gameNameKey, tierKey } from "@src/logic/dailyPuzzle/dailyPuzzle.svelte";
import {
    isMedia,
    mediaHeld,
    mediaTile,
    quoteAuthor,
    quoteText,
    type ConversationContext,
} from "@src/logic/conversation/messageRow";

// The composer's props as every tree's composer (MessageComposer) takes them: the text it starts
// from, the reply or edit strip, the staged attachment and who it offers to mention.

/**
 * The text the composer starts from when it mounts (`MessageComposer`'s `text`): the chat's draft,
 * or nothing mid-edit (the edited message's text comes in the strip, and the composer is empty
 * once the edit ends).
 */
export function composerStartText(
    draft: { editingEvent?: EventWrapper<Message>; textContent?: string } | undefined,
): string {
    if (draft?.editingEvent !== undefined) return "";
    return draft?.textContent ?? "";
}

/**
 * The text the composer open in `context` puts back in its box (`MessageComposer`'s `restore`):
 * a message refused for the rules, which the user then turned down, gone back into this chat's (or
 * thread's) draft (the client's `draftRestoredStore`, #10900). The composer takes it as it is,
 * mounted, rather than starting again from the draft, so what it holds outside the draft (photos
 * and videos picked, a voice take) stays. None if it went back somewhere else.
 */
export function composerRestore(
    restored: DraftRestored | undefined,
    context: MessageContext,
): { key: number; text: string } | undefined {
    if (restored === undefined || !messageContextsEqual(restored.context, context)) {
        return undefined;
    }
    return { key: restored.key, text: restored.text };
}

/**
 * The composer's strip for the chat's draft: the message being edited (with `editText`, the text
 * it starts from: logic/composer's `editStartText`), else the one being replied to, with who
 * wrote it (as the sent reply's quote names them, `quoteAuthor`), and its picture when it's a photo, video, GIF or meme (`replyThumb`). The quoted text
 * shows its mentions as the @names typed (`quoteText`).
 */
export function composerContext(
    draft:
        | {
              editingEvent?: EventWrapper<Message>;
              replyingTo?: EnhancedReplyContext;
          }
        | undefined,
    ctx: Pick<
        ConversationContext,
        "me" | "you" | "userName" | "relayed" | "contentText" | "mentionsAsTyped" | "media"
    >,
    editText: string | undefined,
): ComposerContext | null {
    const editing = draft?.editingEvent;
    if (editing !== undefined) {
        return {
            key: `edit:${editing.event.messageId}`,
            mode: "edit",
            quote: quoteText(editing.event.content, ctx),
            text: editText ?? "",
        };
    }
    const reply = draft?.replyingTo;
    if (reply === undefined) return null;
    return {
        key: `reply:${reply.messageId}`,
        mode: "reply",
        name: quoteAuthor(reply.senderId, reply.senderContext, ctx),
        quote: quoteText(reply.content, ctx),
        ...replyThumb(reply.content, reply.messageId, ctx),
    };
}

/**
 * The picture beside a reply to a photo, video, GIF or meme, as the old trees' reply strips show
 * it: the picture the message shows (a video's first frame, with a play glyph). In low bandwidth,
 * one the reader hasn't revealed shows its thumbnail (a GIF none), as its tile does (`mediaHeld`).
 * A photo with no full-size picture (a reply whose blob reference is missing) shows its
 * thumbnail, as a video's frame falls back to its own.
 */
export function replyThumb(
    content: EnhancedReplyContext["content"],
    messageId: bigint,
    ctx: Pick<ConversationContext, "media">,
): Pick<ComposerContext, "thumb" | "thumbVideo"> {
    if (!isMedia(content)) return {};
    const tile = mediaTile(content, mediaHeld(content, messageId, ctx.media), ctx.media.url);
    const src =
        tile.items[0]?.src ??
        (content.kind === "image_content" ? content.thumbnailData : undefined);
    if (src === undefined || src === "") return {};
    return {
        thumb: `center/cover no-repeat ${cssUrl(src)}`,
        ...(tile.kind === "video" ? { thumbVideo: true } : {}),
    };
}

/**
 * The draft's attachment as the composer stages it: a photo, video or GIF in its media tray, a
 * file or audio clip as a chip, a daily puzzle result shared into the chat as a chip naming the
 * puzzle and its game (TODO(design): the design has no chip for one; the old trees showed the
 * card). None for what the composer doesn't show yet (5d's prize, transfer and swap offer, which
 * the screen stages itself), which isn't sent with the text either.
 */
export function composerAttachment(
    content: AttachmentContent | undefined,
    ctx: Pick<ConversationContext, "contentText" | "text">,
): ComposerAttachment | null {
    switch (content?.kind) {
        case "image_content":
            return {
                type: "media",
                items: [{ kind: "image", src: content.blobUrl ?? content.thumbnailData }],
            };
        case "giphy_content":
            // the desktop rendition is a video; the tray shows the GIF image
            return {
                type: "media",
                items: [{ kind: "image", src: content.mobile.url, credit: gifCredit(content) }],
            };
        case "video_content":
            // the tray shows the clip's first frame
            return { type: "media", items: [{ kind: "video", src: content.videoData.blobUrl }] };
        case "file_content":
            return { type: "file", title: content.name, summary: formatFileSize(content.fileSize) };
        case "audio_content":
            return {
                type: "file",
                title: ctx.contentText(content),
                summary: formatFileSize(content.blobData?.byteLength ?? 0),
            };
        case "daily_result": {
            const game = ctx.text(i18nKey(gameNameKey(content.gameId)));
            return {
                type: "file",
                title: ctx.text(i18nKey("dailyPuzzle.number", { number: content.number })),
                summary:
                    content.tier === undefined
                        ? game
                        : `${game} · ${ctx.text(i18nKey(tierKey(content.tier)))}`,
            };
        }
        // TODO(phase 5, 5d): the "+" builders' contents
        default:
            return null;
    }
}

/**
 * Someone (or a group, or everyone) the composer offers to mention: `mentionCandidates`' order,
 * picked as `@` and the name typed to mention them (`mentionName`), shown by their display name.
 */
export function composerMention(
    candidate: UserOrUserGroup,
    avatarUrl: (user: UserSummary) => string | undefined,
): ComposerMention {
    const handle = mentionName(candidate);
    switch (candidate.kind) {
        case "user_group":
        case "everyone":
            return { key: mentionCandidateKey(candidate), handle, name: handle, group: true };
        default:
            return {
                key: mentionCandidateKey(candidate),
                handle,
                name: candidate.displayName ?? candidate.username,
                avatar: avatarUrl(candidate),
            };
    }
}

/**
 * A GIF found as the composer's GIF tab shows it: its small animated rendition, shaped as it is,
 * named by its title or description, or `untitled` (a generic "GIF") when it has neither.
 */
export function composerGif(gif: KlipyObject, untitled: string): ComposerGif {
    const tiny = gif.media_formats.tinygif;
    return {
        key: gif.id,
        src: tiny.url,
        width: Number(tiny.dims[0] ?? 0),
        height: Number(tiny.dims[1] ?? 0),
        title: gif.title || gif.content_description || untitled,
    };
}

/**
 * The GIFs a feed holds (`GifFeed`, logic/composer) as the composer's GIF tab shows them: a page on
 * its way, or the last one failed; a search that found none with its related terms (none: the
 * trending GIFs follow). A GIF with no title or description is named `untitled`.
 */
export function composerGifs(
    feed: Pick<GifFeed, "gifs" | "loading" | "failed" | "notFound">,
    untitled: string,
): ComposerGifs {
    const notFound = feed.notFound;
    return {
        items: feed.gifs.map((gif) => composerGif(gif, untitled)),
        status: feed.loading ? "loading" : feed.failed ? "failed" : "idle",
        ...(notFound === undefined
            ? {}
            : {
                  notFound: {
                      query: notFound.query,
                      terms: notFound.kind === "suggestions" ? notFound.terms : [],
                  },
              }),
    };
}
