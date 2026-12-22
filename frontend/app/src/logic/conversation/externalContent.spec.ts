import type { ChatSummary } from "@client";
import { afterEach, describe, expect, test, vi } from "vitest";
import { EXTERNAL_CONTENT_SANDBOX } from "@src/utils/externalContent";
import { externalContentHost, externalContentView } from "./externalContent";

const URL_ = "https://dapp.example.com/app?x=1";
const ORIGIN = "https://dapp.example.com";

function channel(externalUrl: string | undefined): ChatSummary {
    return { kind: "channel", externalUrl } as ChatSummary;
}

describe("externalContentView", () => {
    test("a channel with an https external URL frames it, sandboxed, in place of its messages", () => {
        expect(externalContentView(channel(URL_), false)).toEqual({
            kind: "frame",
            frame: {
                src: URL_,
                "aria-label": "External Content",
                sandbox: EXTERNAL_CONTENT_SANDBOX,
                referrerpolicy: "no-referrer",
            },
            origin: ORIGIN,
            host: "dapp.example.com",
        });
    });

    // #11248: the address over the frame is the site it opens, whatever the URL dresses it up as
    test("the host shown is the framed site's own", () => {
        const url = "https://openchat.com@evil.example.org/openchat.com?at=openchat.com";
        const view = externalContentView(
            { ...channel(url), name: "openchat.com" } as ChatSummary,
            false,
        );
        expect(view).toMatchObject({ kind: "frame", host: "evil.example.org" });
    });

    // #11236: a frame would resolve this against the page's own site
    test("a URL missing a slash frames the site it names", () => {
        expect(externalContentView(channel("https:/evil.example.org/x"), false)).toMatchObject({
            host: "evil.example.org",
            frame: { src: "https://evil.example.org/x" },
        });
    });

    test("chats without an external URL show their messages", () => {
        expect(externalContentView(channel(undefined), false)).toBeUndefined();
        expect(externalContentView({ kind: "group_chat" } as ChatSummary, false)).toBeUndefined();
    });

    test("an external URL that isn't https is never framed", () => {
        expect(externalContentView(channel("http://dapp.example.com"), false)).toEqual({
            kind: "invalid",
        });
    });

    test("a frozen channel frames nothing", () => {
        expect(externalContentView(channel(URL_), true)).toEqual({ kind: "frozen" });
    });
});

describe("externalContentHost", () => {
    let frame: HTMLIFrameElement;
    let destroy: (() => void) | undefined;

    function host(params = { origin: ORIGIN, src: URL_, username: "alice", theme: "dark" }) {
        frame = document.createElement("iframe");
        document.body.appendChild(frame);
        const post = vi.spyOn(frame.contentWindow!, "postMessage").mockImplementation(() => {});
        const action = externalContentHost(frame, params)!;
        destroy = action.destroy;
        return { post, update: action.update! };
    }

    function ready(origin = ORIGIN) {
        window.dispatchEvent(
            new MessageEvent("message", { origin, data: { kind: "external_content_ready" } }),
        );
    }

    afterEach(() => {
        destroy?.();
        frame.remove();
    });

    test("the frame gets only the username and theme, and only once it says it's ready", () => {
        const { post, update } = host();
        update({ origin: ORIGIN, src: URL_, username: "alice", theme: "dark-2" });
        expect(post).not.toHaveBeenCalled();

        ready();
        expect(post).toHaveBeenCalledExactlyOnceWith(
            { kind: "initialise_external_content", theme: "dark-2", username: "alice" },
            ORIGIN,
        );
    });

    test("a ready message from another origin gets nothing", () => {
        const { post } = host();
        ready("https://evil.example.com");
        expect(post).not.toHaveBeenCalled();
    });

    test("a connected frame is told when the theme changes; a reloaded one waits to be ready", () => {
        const { post, update } = host();
        ready();
        update({ origin: ORIGIN, src: URL_, username: "alice", theme: "light" });
        expect(post).toHaveBeenLastCalledWith({ kind: "set_theme", theme: "light" }, ORIGIN);

        post.mockClear();
        update({ origin: ORIGIN, src: `${URL_}&y=2`, username: "alice", theme: "dark" });
        expect(post).not.toHaveBeenCalled();
    });
});
