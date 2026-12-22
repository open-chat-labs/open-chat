// A bot's ephemeral reply to a command (`ephemeralMessage`), which only the one who ran it sees:
// shown over the composer of the chat or thread it was run in, as the old trees' EphemeralMessage
// shows it, in the composer's banner.

import {
    messageContextsEqual,
    subscribe,
    type EphemeralMessageEvent,
    type MessageContent,
    type MessageContext,
} from "@client";

// Long enough to read and act on a reply with several steps or a link, eg. a bridge bot's
// instructions. It can be closed sooner.
export const EPHEMERAL_REPLY_MS = 60_000;

/** What the banner shows of a reply: "{bot} /{command}" over its text, as markdown. */
export type EphemeralReplyView = {
    title: string;
    text: string;
    /** The text's markdown is inline (the reply's `blockLevelMarkdown` off). */
    inline: boolean;
};

/**
 * A reply as the banner shows it: a text reply's own markdown, any other kind's words
 * (`contentText`). None for a bot that isn't loaded, as the old trees.
 */
export function ephemeralReplyView(
    event: EphemeralMessageEvent,
    botName: string | undefined,
    contentText: (content: MessageContent) => string,
): EphemeralReplyView | undefined {
    if (botName === undefined) return undefined;
    const content = event.message.messageContent;
    return {
        title: `${botName} /${event.commandName}`,
        text: content.kind === "text_content" ? content.text : contentText(content),
        inline: !event.message.blockLevelMarkdown,
    };
}

/**
 * The reply shown over one composer: the latest for its chat or thread, for a minute or until it's
 * closed. The minute is paused while the app is hidden (someone following a link in the reply
 * elsewhere), so it's still there when they come back.
 */
export class EphemeralReply {
    #event = $state<EphemeralMessageEvent | undefined>();
    #left = 0;
    #since = 0;
    #timer: ReturnType<typeof setTimeout> | undefined;

    get event(): EphemeralMessageEvent | undefined {
        return this.#event;
    }

    /** A reply arrived: shown in place of any before it, if it's for `at`. */
    received(event: EphemeralMessageEvent, at: MessageContext, hidden: boolean): void {
        if (event.scope.kind !== "chat_scope" || !messageContextsEqual(at, event.scope)) return;
        this.#event = event;
        this.#left = EPHEMERAL_REPLY_MS;
        this.#stop();
        if (!hidden) this.#start();
    }

    close(): void {
        this.#stop();
        this.#event = undefined;
    }

    /** The app hidden or shown again: the minute pauses or carries on. */
    visibilityChanged(hidden: boolean): void {
        if (this.#event === undefined) return;
        if (hidden) {
            if (this.#timer === undefined) return;
            this.#left -= Date.now() - this.#since;
            this.#stop();
        } else if (this.#timer === undefined) {
            this.#start();
        }
    }

    /**
     * Shows the replies to commands run at `at` until the returned function is called, which closes
     * the one shown.
     */
    listen(at: MessageContext): () => void {
        const unsubscribe = subscribe("ephemeralMessage", (event) =>
            this.received(event, at, document.hidden),
        );
        const visibility = () => this.visibilityChanged(document.hidden);
        document.addEventListener("visibilitychange", visibility);
        return () => {
            unsubscribe();
            document.removeEventListener("visibilitychange", visibility);
            this.close();
        };
    }

    #start() {
        this.#since = Date.now();
        this.#timer = setTimeout(() => this.close(), Math.max(this.#left, 0));
    }

    #stop() {
        clearTimeout(this.#timer);
        this.#timer = undefined;
    }
}
