import { vi } from "vitest";

const mocks = vi.hoisted(() => ({
    saveMediaToDevice: vi.fn<(payload: { kind: string; filename: string }) => Promise<void>>(
        async () => {},
    ),
    saveFile: vi.fn<(url: string, name: string) => Promise<void>>(async () => {}),
}));

vi.mock("tauri-plugin-oc-api", () => ({ saveMediaToDevice: mocks.saveMediaToDevice }));
vi.mock("../media", () => ({ saveFile: mocks.saveFile }));

const { saveMessageFile } = await import("./saveMedia");

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
    mocks.saveMediaToDevice.mockReset().mockResolvedValue(undefined);
    mocks.saveFile.mockReset().mockResolvedValue(undefined);
    fetchMock.mockReset().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const file = (mimeType: string) => ({ url: "https://blob/1", name: "a.bin", mimeType });

describe("saveMessageFile", () => {
    /** #10840 invariant 1: in the apps a message's media is saved through save_media, which puts it on the phone. */
    test("in the apps it's saved with save_media, not the browser's download", async () => {
        expect(await saveMessageFile(file("image/jpeg"), true)).toBe("saved");
        expect(mocks.saveMediaToDevice).toHaveBeenCalledOnce();
        expect(mocks.saveFile).not.toHaveBeenCalled();
    });

    test("outside the apps it's the browser's download", async () => {
        await saveMessageFile(file("image/jpeg"), false);
        expect(mocks.saveFile).toHaveBeenCalledWith("https://blob/1", "a.bin");
        expect(mocks.saveMediaToDevice).not.toHaveBeenCalled();
    });

    /** #10840 invariant 2: a photo or video is saved as one (Photos on iOS), anything else as a file (Files). */
    test.each([
        ["image/png", "image"],
        ["image/gif", "image"],
        ["video/mp4", "video"],
        ["application/pdf", "file"],
    ])("a %s is saved as %s", async (mimeType, kind) => {
        await saveMessageFile(file(mimeType), true);
        expect(mocks.saveMediaToDevice.mock.calls[0][0].kind).toBe(kind);
    });

    /** #10840 invariant 3: backing out of Files isn't reported as a failure. */
    test("backing out of Files is cancelled, any other rejection failed", async () => {
        mocks.saveMediaToDevice.mockRejectedValueOnce("CANCELLED");
        expect(await saveMessageFile(file("application/pdf"), true)).toBe("cancelled");
        mocks.saveMediaToDevice.mockRejectedValueOnce("PHOTOS_DENIED");
        expect(await saveMessageFile(file("image/png"), true)).toBe("failed");
    });

    test("a fetch that fails is a failure, and nothing is saved", async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
        expect(await saveMessageFile(file("image/png"), true)).toBe("failed");
        expect(mocks.saveMediaToDevice).not.toHaveBeenCalled();
    });
});
