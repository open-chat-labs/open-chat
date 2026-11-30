import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The constructor starts an auth client against IndexedDB; keep it inert
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: { create: () => new Promise(() => {}) },
}));

import type { WorkerRequest } from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { MAX_SEARCH_TERM_BYTES, searchTermToSend } from "./utils/searchTerm";
import { WorkerAgent } from "./workerAgent";

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

// #10713: the group index refuses a term over 20 bytes (TermTooLong), which the UIs showed as no
// matches. The client sends the start of a longer term instead.
describe("a search term", () => {
    // invariant 1: a long name typed in full still finds the group, by its start
    test("is cut to the backend's 20 bytes, never mid-character", () => {
        expect(MAX_SEARCH_TERM_BYTES).toBe(20);
        expect(searchTermToSend("Internet Computer Developers")).toBe("Internet Computer De");
        expect(searchTermToSend("short")).toBe("short");
        // 4 bytes each: 5 fit
        expect(searchTermToSend("😀".repeat(6))).toBe("😀".repeat(5));
        // 3 bytes each: 6 fit, in 18 bytes
        expect(searchTermToSend("投".repeat(7))).toBe("投".repeat(6));
    });

    // invariant 2: a refused search isn't shown as no matches, because no search is refused as
    // too long
    describe("as the client sends it", () => {
        let sent: WorkerRequest[];
        let client: OpenChat;

        beforeEach(() => {
            vi.stubGlobal("Worker", FakeWorker);
            sent = [];
            vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
                sent.push(req);
                return new Promise(() => {});
            }) as never);
            client = new OpenChat({
                mobileLayout: "v1",
                websiteVersion: "test",
                logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
            } as unknown as OpenChatConfig);
        });

        afterEach(() => {
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
        });

        test("is never over 20 bytes, for groups or communities", () => {
            const long = "The Internet Computer Developers Guild";
            void client.searchGroups(long);
            void client.exploreCommunities(long, 0, 20, 0, []);
            const terms = sent.flatMap((r) =>
                r.kind === "searchGroups" || r.kind === "exploreCommunities" ? [r.searchTerm] : [],
            );
            expect(terms).toEqual(["The Internet Compute", "The Internet Compute"]);
        });
    });
});
