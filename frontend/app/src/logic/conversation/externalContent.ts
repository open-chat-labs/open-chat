import type { ChatSummary } from "@client";
import type { Action } from "svelte/action";
import {
    EXTERNAL_CONTENT_SANDBOX,
    externalContentOrigin,
    isExternalContentReady,
    type ExternalContentHostMessage,
} from "@src/utils/externalContent";

// A channel with an external URL shows that site, framed, in place of its messages, in both
// trees. Its composer is blocked with a disclaimer (logic/composer, "external").

/** The framed site's iframe attributes. Both trees spread these, so neither can drop the sandbox. */
export type ExternalContentFrame = {
    src: string;
    "aria-label": string;
    sandbox: string;
    referrerpolicy: "no-referrer";
};

/** What a chat shows in place of its messages, or undefined when it shows its messages. */
export type ExternalContentView =
    // `host`: the site the frame opens, from its URL, to show above it. The channel's owner names
    // the channel, so only this says whose page it is
    | { kind: "frame"; frame: ExternalContentFrame; origin: string; host: string }
    // a platform moderator froze the channel or its community: the site isn't shown
    | { kind: "frozen" }
    // not an https URL: never framed
    | { kind: "invalid" };

export function externalContentView(
    chat: ChatSummary,
    frozen: boolean,
): ExternalContentView | undefined {
    if (chat.kind !== "channel" || chat.externalUrl === undefined) return undefined;
    if (frozen) return { kind: "frozen" };
    const origin = externalContentOrigin(chat.externalUrl);
    if (origin === undefined) return { kind: "invalid" };
    return {
        kind: "frame",
        frame: {
            // as parsed: a frame resolves "https:/site.com" against the page it's on, so it would
            // open a path on this site under the other's name
            src: new URL(chat.externalUrl).href,
            "aria-label": "External Content",
            sandbox: EXTERNAL_CONTENT_SANDBOX,
            referrerpolicy: "no-referrer",
        },
        origin,
        host: new URL(origin).host,
    };
}

export type ExternalContentHostParams = {
    origin: string;
    src: string;
    username: string;
    theme: unknown;
};

/**
 * The host's side of the framed site's handshake, on its iframe. The site posts
 * `external_content_ready` from its own origin; only then does it get the username (public on
 * OpenChat anyway) and the theme, and the theme again whenever it changes. Nothing else of the
 * user's is ever posted to it.
 */
export const externalContentHost: Action<HTMLIFrameElement, ExternalContentHostParams> = (
    frame,
    initial,
) => {
    let params = initial;
    let connected = false;

    function send(msg: ExternalContentHostMessage) {
        try {
            frame.contentWindow?.postMessage(msg, params.origin);
        } catch (err) {
            console.log("Error sending message to iframe", err);
        }
    }

    function onMessage(ev: MessageEvent) {
        if (!isExternalContentReady(ev, params.origin)) return;
        send({
            kind: "initialise_external_content",
            theme: params.theme,
            username: params.username,
        });
        connected = true;
    }

    window.addEventListener("message", onMessage);

    return {
        update(next) {
            const reloaded = next.src !== params.src || next.origin !== params.origin;
            const themeChanged = next.theme !== params.theme;
            params = next;
            // a new page has to say it's ready again before it gets anything
            if (reloaded) connected = false;
            else if (connected && themeChanged) send({ kind: "set_theme", theme: next.theme });
        },
        destroy() {
            window.removeEventListener("message", onMessage);
        },
    };
};
