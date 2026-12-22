// The notice a browser tab shows when the website has been released since the tab loaded (#11197):
// it asks the server for its version every minute, and once that is higher than this build's it
// counts down and reloads, or reloads at once when the user says so. Every tree shows it, each with
// its own look. The native apps never check: they take new web code over the air (#11198).

import { Poller, Version, type OpenChat, type ResourceKey } from "@client";
import { i18nKey } from "@src/i18n/i18n";
import { activeVideoCall, incomingVideoCall } from "@stores/video";
import { productionBuild, websiteVersion } from "@utils/openchatClient";
import { getContext, onMount } from "svelte";

export const VERSION_CHECK_INTERVAL_MS = 60 * 1000;
export const RELOAD_COUNTDOWN_SECONDS = 30;
// One failed check is network weather. Only this many in a row is worth a report, once a streak.
export const FAILED_CHECKS_TO_REPORT = 10;

export type NewVersionConfig = {
    /** This build's version. */
    current: Version;
    /** Only a production build checks. */
    production: boolean;
    /** The native apps never check. */
    nativeApp: boolean;
    /** Whether a call is ringing or the user is in one now, which nothing may reload the page under. */
    inCall: () => boolean;
    fetch: (url: string, init: RequestInit) => Promise<Response>;
    reload: () => void;
    log: Pick<OpenChat, "logMessage" | "logError">;
};

/**
 * The newer version on the server, the seconds left before the page reloads for it, and what the
 * notice says. Its action is `updateNow`.
 */
export type NewVersionOffer = { available: Version; countdown: number; message: ResourceKey };

/**
 * The notice for a component that shows it, checking while the component is mounted. The component
 * only renders it. Call it while the component initialises.
 */
export function useNewVersionNotice(): NewVersionNotice {
    const client = getContext<OpenChat>("client");
    const notice = new NewVersionNotice(newVersionConfig(client));
    onMount(() => {
        notice.start();
        return () => notice.stop();
    });
    return notice;
}

/** What the notice runs on in the app. */
export function newVersionConfig(
    client: Pick<OpenChat, "isNativeApp" | "lookupChatSummary" | "logMessage" | "logError">,
): NewVersionConfig {
    return {
        current: Version.parse(websiteVersion),
        production: productionBuild,
        nativeApp: client.isNativeApp(),
        inCall: () => {
            // every tree's call, the new trees' too (logic/video/callSession), is in this store
            // from the moment it starts to join until it ends
            if (activeVideoCall.current() !== undefined) return true;
            // a call still ringing when its chat goes away stays in its store, but shows nowhere
            const ringing = incomingVideoCall.current();
            return ringing !== undefined && client.lookupChatSummary(ringing.chatId) !== undefined;
        },
        fetch: (url, init) => fetch(url, init),
        reload: () => window.location.reload(),
        log: client,
    };
}

export class NewVersionNotice {
    #config: NewVersionConfig;
    #available = $state<Version>();
    #countdown = $state(RELOAD_COUNTDOWN_SECONDS);
    // in a call as of the last tick of the countdown
    #inCall = $state(false);
    #failures = 0;
    #poller: Poller | undefined;
    #ticker: number | undefined;
    #stopped = false;

    constructor(config: NewVersionConfig) {
        this.#config = config;
    }

    get current(): Version {
        return this.#config.current;
    }

    /** What to show: nothing until the server has a newer version, and nothing during a call. */
    get offer(): NewVersionOffer | undefined {
        if (this.#available === undefined || this.#inCall) return undefined;
        return {
            available: this.#available,
            countdown: this.#countdown,
            message: i18nKey("updateRequired", { countdown: this.#countdown }),
        };
    }

    /** Starts checking, where this build checks at all. */
    start(): void {
        if (!this.#config.production || this.#config.nativeApp || this.#poller !== undefined) {
            return;
        }
        this.#poller = new Poller(() => this.check(), VERSION_CHECK_INTERVAL_MS);
    }

    /** Stops for good: a check still waiting on the server then starts no countdown (#11279). */
    stop(): void {
        this.#stopped = true;
        this.#poller?.stop();
        window.clearInterval(this.#ticker);
    }

    /** The user's own reload, without waiting for the countdown. */
    reloadNow(): void {
        this.#config.reload();
    }

    /** One check of the server's version. None during a call. */
    async check(): Promise<void> {
        if (this.#config.inCall()) return;
        const server = await this.#serverVersion();
        if (this.#stopped) return;
        if (server === undefined || !server.isGreaterThan(this.#config.current)) return;
        this.#poller?.stop();
        this.#available = server;
        this.#countdown = RELOAD_COUNTDOWN_SECONDS;
        window.clearInterval(this.#ticker);
        this.#ticker = window.setInterval(() => this.#tick(), 1000);
    }

    // A call that starts once the countdown is running stops it: the notice goes, and the
    // countdown starts again from the top when the call ends.
    #tick(): void {
        this.#inCall = this.#config.inCall();
        if (this.#inCall) {
            this.#countdown = RELOAD_COUNTDOWN_SECONDS;
            return;
        }
        this.#countdown -= 1;
        if (this.#countdown <= 0) {
            window.clearInterval(this.#ticker);
            this.#config.reload();
        }
    }

    async #serverVersion(): Promise<Version | undefined> {
        try {
            const res = await this.#config.fetch("/version", {
                method: "get",
                headers: { "Content-Type": "application/json" },
            });
            const body: { version: string } = await res.json();
            this.#config.log.logMessage("Server version: ", body);
            this.#failures = 0;
            return Version.parse(body.version);
        } catch (err) {
            this.#failures += 1;
            const message = `Unable to load server version ${this.#failures} times`;
            if (this.#failures === FAILED_CHECKS_TO_REPORT) {
                this.#config.log.logError(message, err);
            } else {
                this.#config.log.logMessage(message, err);
            }
            return undefined;
        }
    }
}
