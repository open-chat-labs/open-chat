import {
    attachFailureMessage,
    audioRecordingMimeType,
    DIAMOND_MAX_SIZES,
    filePermission,
    FREE_MAX_SIZES,
    maxMediaSizes,
    messageContentFromFile,
    scaleToFit,
} from "./media";

describe("the permission a file needs", () => {
    test("is the kind its type makes it", () => {
        expect(filePermission("image/jpeg")).toBe("image");
        expect(filePermission("image/gif")).toBe("image");
        expect(filePermission("image/svg+xml")).toBe("image");
        expect(filePermission("video/mp4")).toBe("video");
        expect(filePermission("audio/mpeg")).toBe("audio");
        expect(filePermission("application/pdf")).toBe("file");
        expect(filePermission("")).toBe("file");
    });
});

describe("audioRecordingMimeType", () => {
    // Rollbar #32176: a browser without MediaRecorder crashed the chat footer
    test("is undefined, not a throw, where MediaRecorder doesn't exist", () => {
        vi.stubGlobal("MediaRecorder", undefined);
        try {
            expect(audioRecordingMimeType()).toBeUndefined();
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe("the media size limits", () => {
    test("are a Diamond member's or everyone else's", () => {
        expect(maxMediaSizes(true)).toBe(DIAMOND_MAX_SIZES);
        expect(maxMediaSizes(false)).toBe(FREE_MAX_SIZES);
    });

    // an image isn't refused: it's made smaller instead
    test.each([
        ["video/mp4", FREE_MAX_SIZES.video, "maxVideoSize"],
        ["audio/mpeg", FREE_MAX_SIZES.audio, "maxAudioSize"],
        ["application/pdf", FREE_MAX_SIZES.file, "maxFileSize"],
    ])("refuse a %s over the free limit without Diamond", async (type, limit, refusal) => {
        const file = new File([new Uint8Array(limit + 1)], "big", { type });
        await expect(messageContentFromFile(file, false)).rejects.toBe(refusal);
    });

    test("let a Diamond member attach a file over the free limit, up to their own", async () => {
        const file = (size: number) => {
            const bytes = new Uint8Array(size);
            // jsdom's File can't be read
            return Object.assign(new File([bytes], "big.pdf", { type: "application/pdf" }), {
                arrayBuffer: async () => bytes.buffer,
            });
        };
        const over = file(FREE_MAX_SIZES.file + 1);
        await expect(messageContentFromFile(over, true)).resolves.toMatchObject({
            kind: "file_content",
            fileSize: over.size,
        });
        const tooBig = file(DIAMOND_MAX_SIZES.file + 1);
        await expect(messageContentFromFile(tooBig, true)).rejects.toBe("maxFileSize");
    });
});

describe("attachFailureMessage", () => {
    test("names the size limit a file is over", () => {
        expect(attachFailureMessage("maxVideoSize").key).toBe("maxVideoSize");
        expect(attachFailureMessage("maxAudioSize").key).toBe("maxAudioSize");
        expect(attachFailureMessage("maxFileSize").key).toBe("maxFileSize");
    });

    test("anything else is a file that couldn't be attached", () => {
        expect(attachFailureMessage(new Error("failed to load video")).key).toBe(
            "attachFileFailed",
        );
        expect(attachFailureMessage("something else").key).toBe("attachFileFailed");
        expect(attachFailureMessage(undefined).key).toBe("attachFileFailed");
    });
});

describe("scaleToFit", () => {
    test("returns the original dimensions when already within bounds", () => {
        expect(scaleToFit({ width: 640, height: 480 }, { width: 1500, height: 1500 })).toEqual({
            width: 640,
            height: 480,
        });
    });

    test("scales landscape dimensions to the max width", () => {
        expect(scaleToFit({ width: 2000, height: 1000 }, { width: 1500, height: 1500 })).toEqual({
            width: 1500,
            height: 750,
        });
    });

    test("scales portrait dimensions to the max height", () => {
        expect(scaleToFit({ width: 1000, height: 2000 }, { width: 1500, height: 1500 })).toEqual({
            width: 750,
            height: 1500,
        });
    });

    test("floors the scaled dimensions", () => {
        expect(scaleToFit({ width: 1000, height: 333 }, { width: 100, height: 100 })).toEqual({
            width: 100,
            height: 33,
        });
    });
});
