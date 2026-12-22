import type { ChatEvent, EventWrapper, Message } from "@client";
import { actionsAt, mediaGallery } from "./mediaGallery";

const image = {
    kind: "image_content",
    width: 400,
    height: 300,
    thumbnailData: "data:image/jpeg;base64,THUMB",
    blobUrl: "https://blob/full.jpg",
    mimeType: "image/jpeg",
} as const;
const gif = {
    kind: "giphy_content",
    title: "cat",
    desktop: { url: "https://g/full.mp4", width: 480, height: 270, mimeType: "video/mp4" },
    mobile: { url: "https://g/full.gif", width: 240, height: 135, mimeType: "image/gif" },
} as const;

function message(messageId: bigint, sender: string, content: unknown): EventWrapper<ChatEvent> {
    return {
        index: Number(messageId),
        timestamp: messageId,
        event: {
            kind: "message",
            messageId,
            messageIndex: Number(messageId),
            sender,
            content,
            reactions: [{ reaction: "👍", userIds: new Set(["me"]) }],
        },
    } as unknown as EventWrapper<Message>;
}

const events = [
    message(1n, "alice", image),
    message(2n, "me", { kind: "text_content", text: "hi" }),
    message(3n, "me", gif),
];

function ctx(lowBandwidth: boolean, revealed: bigint[] = []) {
    return {
        me: "me",
        you: "You",
        userName: (id: string) => (id === "alice" ? "Alice" : id),
        avatar: () => undefined,
        dayAndTime: (timestamp: bigint) => `D${timestamp}`,
        media: {
            lowBandwidth,
            revealed: (id: bigint) => revealed.includes(id),
            url: (u: string | undefined) => u,
        },
    };
}

describe("the media viewer's gallery", () => {
    test("pages through the loaded media in order, each with its message's sender, time and the reader's reactions", () => {
        const gallery = mediaGallery(events, ctx(false));
        expect(gallery.map((e) => e.evt.event.messageId)).toEqual([1n, 3n]);
        expect(gallery[0].item).toMatchObject({
            src: "https://blob/full.jpg",
            sender: "Alice",
            when: "D1",
            selected: ["👍"],
        });
        expect(gallery[1].item).toMatchObject({ kind: "gif", sender: "You" });
    });

    // #10804 invariant 2: Reply, Forward and reactions from the viewer act on the message shown,
    // not the one opened
    test("acts on the message at the index shown", () => {
        const gallery = mediaGallery(events, ctx(false));
        const acted: string[] = [];
        const actions = (evt: EventWrapper<Message>) => ({
            reply: () => acted.push(`reply ${evt.event.messageId}`),
            forward: () => acted.push(`forward ${evt.event.messageId}`),
            react: (emoji: string) => acted.push(`${emoji} ${evt.event.messageId}`),
        });
        actionsAt(gallery, 1, actions).reply?.();
        actionsAt(gallery, 1, actions).forward?.();
        actionsAt(gallery, 1, actions).react?.("👍");
        expect(acted).toEqual(["reply 3", "forward 3", "👍 3"]);
        expect(actionsAt(gallery, 5, actions)).toEqual({});
    });

    // 5a invariant 1: in low bandwidth a full-size image or GIF isn't loaded until the reader asks
    // for it on its own tile, so paging the viewer never reaches a held one
    test("leaves out a held image or GIF until it's revealed", () => {
        expect(mediaGallery(events, ctx(true))).toEqual([]);
        expect(mediaGallery(events, ctx(true, [3n])).map((e) => e.evt.event.messageId)).toEqual([
            3n,
        ]);
    });
});
