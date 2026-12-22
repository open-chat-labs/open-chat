import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { handleNavigation } from "./document_navigation";

const request = new Request("https://oc.app/chats");
const cached = new Map<string, Response>();
const fetchMock = vi.fn<() => Promise<Response>>();
const put = vi.fn((key: string, response: Response) => {
    cached.set(key, response);
    return Promise.resolve();
});

const openCache = vi.fn(() =>
    Promise.resolve({
        match: (key: string) => Promise.resolve(cached.get(key)?.clone()),
        put,
        delete: (key: string) => Promise.resolve(cached.delete(key)),
    }),
);

const navigate = async () => (await handleNavigation({ request })).text();
const cachedText = () => cached.get("openchat_document")?.clone().text();

describe("handleNavigation", () => {
    beforeEach(() => {
        cached.clear();
        fetchMock.mockReset();
        put.mockClear();
        vi.stubGlobal("fetch", fetchMock);
        vi.stubGlobal("caches", { open: openCache });
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test("serves the network's document and keeps a copy", async () => {
        fetchMock.mockResolvedValue(new Response("new"));
        expect(await navigate()).toBe("new");
        expect(await cachedText()).toBe("new");
    });

    test("tries again after iOS's synthetic empty 200", async () => {
        fetchMock
            .mockResolvedValueOnce(new Response(""))
            .mockResolvedValueOnce(new Response("new"));
        expect(await navigate()).toBe("new");
        expect(await cachedText()).toBe("new");
    });

    test("gives up after two invalid responses, serving the cached document", async () => {
        cached.set("openchat_document", new Response("old"));
        fetchMock.mockImplementation(() => Promise.resolve(new Response("")));
        expect(await navigate()).toBe("old");
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    test("doesn't try again after an outright failure", async () => {
        cached.set("openchat_document", new Response("old"));
        fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
        expect(await navigate()).toBe("old");
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test("deletes an empty cached document and serves a page which reloads", async () => {
        cached.set("openchat_document", new Response(""));
        fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
        expect(await navigate()).toContain("location.reload()");
        expect(cached.size).toBe(0);
    });

    test("still serves the network's document when it can't be cached", async () => {
        put.mockRejectedValueOnce(new DOMException("disk full", "QuotaExceededError"));
        fetchMock.mockResolvedValue(new Response("new"));
        expect(await navigate()).toBe("new");
    });

    test("works without a cache when it can't be opened", async () => {
        const broken = () => Promise.reject(new DOMException("broken", "UnknownError"));
        openCache.mockImplementationOnce(broken);
        fetchMock.mockResolvedValueOnce(new Response("new"));
        expect(await navigate()).toBe("new");

        openCache.mockImplementationOnce(broken);
        fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        expect(await navigate()).toContain("location.reload()");
    });
});
