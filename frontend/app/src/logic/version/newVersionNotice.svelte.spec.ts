import { Version, type ChatSummary } from "@client";
import { activeVideoCall, incomingVideoCall } from "@stores/video";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
    FAILED_CHECKS_TO_REPORT,
    newVersionConfig,
    NewVersionNotice,
    RELOAD_COUNTDOWN_SECONDS,
    VERSION_CHECK_INTERVAL_MS,
    type NewVersionConfig,
} from "./newVersionNotice.svelte";

// a test run has no version of its own
vi.mock("@utils/openchatClient", () => ({ productionBuild: true, websiteVersion: "2.0.100" }));

const BUILD = "2.0.100";
const RELEASED = "2.0.101";

// a production build of BUILD open in a browser tab, with the server on `server.version`
function openTab(overrides: Partial<NewVersionConfig> = {}) {
    const server = { version: BUILD, down: false };
    const call = { active: false };
    const fetch = vi.fn(async () => {
        if (server.down) throw new Error("Failed to fetch");
        return new Response(JSON.stringify({ version: server.version }));
    });
    const reload = vi.fn();
    const log = { logMessage: vi.fn(), logError: vi.fn() };
    const notice = new NewVersionNotice({
        current: Version.parse(BUILD),
        production: true,
        nativeApp: false,
        inCall: () => call.active,
        fetch,
        reload,
        log,
        ...overrides,
    });
    notices.push(notice);
    notice.start();
    return { notice, server, call, fetch, reload, log };
}

// stopped after each test, so a failed assertion can't leave one checking into the next
const notices: NewVersionNotice[] = [];

const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * VERSION_CHECK_INTERVAL_MS);
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);

describe("the new version notice", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        notices.splice(0).forEach((n) => n.stop());
        vi.useRealTimers();
    });

    test("#11197 invariant 1: a tab left open across a release is told within minutes, counts down and reloads", async () => {
        const { notice, server, fetch, reload } = openTab();
        await minutes(2);
        expect(fetch).toHaveBeenCalledWith("/version", expect.anything());
        expect(notice.offer).toBeUndefined();

        server.version = RELEASED;
        await minutes(1);
        expect(notice.offer?.available.toText()).toBe(RELEASED);
        expect(notice.offer?.message).toEqual(
            expect.objectContaining({
                key: "updateRequired",
                params: { countdown: RELOAD_COUNTDOWN_SECONDS },
            }),
        );

        await seconds(RELOAD_COUNTDOWN_SECONDS - 1);
        expect(notice.offer?.countdown).toBe(1);
        expect(reload).not.toHaveBeenCalled();
        await seconds(1);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    test("#11197 invariant 1: the notice's reload doesn't wait for the countdown", async () => {
        const { notice, server, reload } = openTab();
        server.version = RELEASED;
        await minutes(1);
        notice.reloadNow();
        expect(reload).toHaveBeenCalledTimes(1);
    });

    test("#11197 invariant 2: nothing is checked, shown or reloaded during a call", async () => {
        const { notice, server, call, fetch, reload } = openTab();
        server.version = RELEASED;

        // in a call when the release lands: no check until it ends
        call.active = true;
        await minutes(3);
        expect(fetch).not.toHaveBeenCalled();
        call.active = false;
        await minutes(1);
        expect(notice.offer?.countdown).toBe(RELOAD_COUNTDOWN_SECONDS);

        // a call that starts while the countdown runs stops it, however long the call lasts
        await seconds(RELOAD_COUNTDOWN_SECONDS - 1);
        call.active = true;
        await minutes(5);
        expect(reload).not.toHaveBeenCalled();
        expect(notice.offer).toBeUndefined();

        // and the countdown starts again from the top once it ends
        call.active = false;
        await seconds(1);
        expect(notice.offer?.countdown).toBe(RELOAD_COUNTDOWN_SECONDS - 1);
        await seconds(RELOAD_COUNTDOWN_SECONDS - 1);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    test("#11197 invariant 3: the native apps never check, and nor does a build that isn't production", async () => {
        const app = openTab({ nativeApp: true });
        const dev = openTab({ production: false });
        app.server.version = RELEASED;
        dev.server.version = RELEASED;
        await minutes(5);
        expect(app.fetch).not.toHaveBeenCalled();
        expect(dev.fetch).not.toHaveBeenCalled();
        expect(app.notice.offer).toBeUndefined();
        expect(app.reload).not.toHaveBeenCalled();
    });

    test("#11279 invariant 1: stopped while a check is in flight, it never counts down or reloads", async () => {
        let answer: (res: Response) => void = () => {};
        const fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
        const { notice, reload } = openTab({ fetch });
        await minutes(1);
        expect(fetch).toHaveBeenCalledTimes(1);

        notice.stop();
        answer(new Response(JSON.stringify({ version: RELEASED })));
        await seconds(RELOAD_COUNTDOWN_SECONDS + 1);
        expect(notice.offer).toBeUndefined();
        expect(reload).not.toHaveBeenCalled();
    });

    test("#11279 invariant 1: stopped while it counts down, it never reloads", async () => {
        const { notice, server, reload } = openTab();
        server.version = RELEASED;
        await minutes(1);
        expect(notice.offer).toBeDefined();
        notice.stop();
        await seconds(RELOAD_COUNTDOWN_SECONDS + 1);
        expect(reload).not.toHaveBeenCalled();
    });

    test("#11279 invariant 2: a call holds it off while it rings, as long as its chat is there", () => {
        const chatId = { kind: "group_chat", groupId: "g1" } as const;
        let chat: ChatSummary | undefined = { id: chatId } as ChatSummary;
        const { inCall } = newVersionConfig({
            isNativeApp: () => false,
            lookupChatSummary: () => chat,
            logMessage: vi.fn(),
            logError: vi.fn(),
        });
        expect(inCall()).toBe(false);

        incomingVideoCall.set({ chatId, userId: "u1", messageId: 20n, callType: "default" });
        expect(inCall()).toBe(true);
        chat = undefined;
        expect(inCall()).toBe(false);
        incomingVideoCall.set(undefined);

        activeVideoCall.joining(chatId, "default");
        expect(inCall()).toBe(true);
        activeVideoCall.endCall();
        expect(inCall()).toBe(false);
    });

    test("failed checks are reported once, at the tenth in a row", async () => {
        const { server, log, reload } = openTab();
        server.down = true;
        await minutes(FAILED_CHECKS_TO_REPORT - 1);
        expect(log.logError).not.toHaveBeenCalled();
        await minutes(3);
        expect(log.logError).toHaveBeenCalledTimes(1);

        // a check that works starts the count again
        server.down = false;
        await minutes(1);
        server.down = true;
        await minutes(FAILED_CHECKS_TO_REPORT - 1);
        expect(log.logError).toHaveBeenCalledTimes(1);
        expect(reload).not.toHaveBeenCalled();
    });
});
