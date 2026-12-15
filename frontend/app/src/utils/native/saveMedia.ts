import { saveMediaToDevice } from "tauri-plugin-oc-api";
import { saveFile } from "../media";

// Saving a message's photo, video or file in the apps (tauri-plugin-oc's save_media): on Android to
// the public Pictures, Movies or Download folder, on iOS to Photos, or to Files where the user picks
// the folder. The web's saveFile does none of that in the apps' WebViews.

/** A message's file: where it's fetched from, the name it's saved under and its type. */
export type SavableFile = { url: string; name: string; mimeType: string };

export type SaveOutcome = "saved" | "cancelled" | "failed";

/** Where save_media puts it: a photo, a video, or any other file. */
export function saveKind(mimeType: string): "image" | "video" | "file" {
    if (mimeType.startsWith("image/")) return "image";
    if (mimeType.startsWith("video/")) return "video";
    return "file";
}

/** A save_media rejection: the user backing out of Files (iOS's "CANCELLED") isn't a failure. */
export function saveFailure(err: unknown): Exclude<SaveOutcome, "saved"> {
    return String(err).includes("CANCELLED") ? "cancelled" : "failed";
}

/** Fetches the file and saves it on the phone. */
export async function saveToDevice(file: SavableFile): Promise<SaveOutcome> {
    try {
        const resp = await fetch(file.url);
        if (!resp.ok) throw new Error(`status ${resp.status}`);
        await saveMediaToDevice({
            kind: saveKind(file.mimeType),
            filename: file.name,
            data: new Uint8Array(await resp.arrayBuffer()),
            mimeType: file.mimeType,
        });
        return "saved";
    } catch (err) {
        const outcome = saveFailure(err);
        if (outcome === "failed") console.warn("Couldn't save a file to the phone", err);
        return outcome;
    }
}

/**
 * Saves a message's file: in the apps on the phone (saveToDevice), elsewhere the browser's download
 * (saveFile), which reports nothing back.
 */
export async function saveMessageFile(file: SavableFile, native: boolean): Promise<SaveOutcome> {
    if (native) return await saveToDevice(file);
    await saveFile(file.url, file.name);
    return "saved";
}
