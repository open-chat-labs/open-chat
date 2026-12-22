<!-- A message's image, GIF, meme or video full screen, in the library's MediaViewer (#10804), for the
     web and native conversations: the sender and time, Download (saveFile, or onSave), Reply, Forward and
     the quick reactions where the message offers them, and previous / next through the loaded
     events' media (mediaGallery: a held image or GIF isn't among them). Reply and Forward close
     it, as does what a caption opens in the app (a mention, a cashtag, a link to a chat), whose card
     would be under it. Media opened from outside the loaded events (a thread's root) shows on its own, as it was
     opened. It closes once a message paged to has left the loaded events. -->
<script lang="ts">
    import MediaViewer from "@openchat/ui/src/lib/components/MediaViewer.svelte";
    import type { ChatEvent, EventWrapper, Message } from "@client";
    import { quickReactions } from "@src/stores/quickReactions";
    import { saveFile, setPlayingMedia } from "@src/utils/media";
    import {
        actionsAt,
        mediaGallery,
        type GalleryActions,
    } from "@src/logic/conversation/mediaGallery";
    import type { ConversationContext } from "@src/logic/conversation/messageRow";
    import type { SavableFile } from "@src/utils/native/saveMedia";
    import { untrack } from "svelte";
    import { captionMarkdown } from "@src/logic/conversation/messageHandlers";
    import Markdown from "./Markdown.svelte";

    interface Props {
        /** The loaded events: the chat's, or a thread's replies. */
        events: EventWrapper<ChatEvent>[];
        ctx: ConversationContext;
        /** The message whose media was opened. */
        opened: EventWrapper<Message>;
        actions: (evt: EventWrapper<Message>) => GalleryActions;
        onClose: () => void;
        /** Native: swipe between items, a tap shows or hides the chrome. */
        touch?: boolean;
        /** Room for the status bar (native). */
        topInset?: string;
        /** How Download saves it (native: on the phone); the browser's download otherwise. */
        onSave?: (file: SavableFile) => void;
    }

    let {
        events,
        ctx,
        opened,
        actions,
        onClose,
        touch = false,
        topInset,
        onSave = (file) => void saveFile(file.url, file.name),
    }: Props = $props();

    // the message shown: the one opened, then wherever the reader pages to
    let showing = $state(untrack(() => opened.event.messageId));
    const entries = $derived.by(() => {
        const gallery = mediaGallery(events, ctx);
        const id = opened.event.messageId;
        return gallery.some((e) => e.evt.event.messageId === id)
            ? gallery
            : mediaGallery([opened], ctx);
    });
    const items = $derived(entries.map((e) => e.item));
    const index = $derived(entries.findIndex((e) => e.evt.event.messageId === showing));
    // what the message shown offers: whether each button shows
    const offered = $derived(actionsAt(entries, index, actions));

    $effect(() => {
        if (index < 0) untrack(onClose);
    });

    // Reply or Forward on the message at the index the viewer reports, then close
    function closing(kind: "reply" | "forward") {
        return offered[kind] === undefined
            ? undefined
            : (i: number) => {
                  actionsAt(entries, i, actions)[kind]?.();
                  onClose();
              };
    }

    // what a caption opens: a link to another site opens in a tab of its own, and the viewer stays
    function closeOnOpening(caption: HTMLElement) {
        const close = () => onClose();
        const clicked = (e: MouseEvent) => {
            const link = e.target instanceof Element ? e.target.closest("a") : null;
            if (link !== null && link.target !== "_blank") close();
        };
        caption.addEventListener("click", clicked);
        caption.addEventListener("profile-clicked", close);
        caption.addEventListener("cashtag-clicked", close);
        return () => {
            caption.removeEventListener("click", clicked);
            caption.removeEventListener("profile-clicked", close);
            caption.removeEventListener("cashtag-clicked", close);
        };
    }

    function download(i: number) {
        const file = entries[i]?.download;
        if (file !== undefined) onSave(file);
    }
</script>

{#snippet captionBody(i: number)}
    {@const msg = entries[i]?.evt.event}
    {#if msg !== undefined}
        <div {@attach closeOnOpening}>
            <Markdown text={captionMarkdown(msg.content) ?? ""} inline={!msg.blockLevelMarkdown} />
        </div>
    {/if}
{/snippet}

{#if index >= 0}
    <MediaViewer
        {items}
        {captionBody}
        bind:index={() => index, (i) => (showing = entries[i]?.evt.event.messageId ?? showing)}
        recent={$quickReactions}
        onReact={offered.react === undefined
            ? undefined
            : (emoji, i) => actionsAt(entries, i, actions).react?.(emoji)}
        onReply={closing("reply")}
        onForward={closing("forward")}
        onDownload={entries[index].download === undefined ? undefined : download}
        onPlay={setPlayingMedia}
        {onClose}
        {touch}
        {topInset}
    />
{/if}
