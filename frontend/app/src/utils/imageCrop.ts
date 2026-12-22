// Cropping an image the user picked (an avatar, a banner, a profile background), in every tree: the
// file read, and the area they chose scaled to the size it's saved at.

import { dataUrlToArrayBuffer, type Dimensions } from "@client";

// in the source image's pixels
export type CropArea = { x: number; y: number; width: number; height: number };
export type CroppedImage = { url: string; data: Uint8Array };

export const AVATAR_SIZE: Dimensions = { width: 150, height: 150 };
export const BANNER_SIZE: Dimensions = { width: 600, height: 300 };
// the profile background, the same in every tree, so one tree's upload isn't cropped badly in
// another (#10824)
export const PROFILE_BACKGROUND_SIZE: Dimensions = { width: 600, height: 300 };

/** The picked file as a data URL, for the cropper to show. */
export function readImageFile(file: File): Promise<string> {
    return readAsDataUrl(file);
}

function readAsDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

/** The area of `source` (a data URL) scaled to `size`: its data URL and its bytes to upload. */
export async function cropImage(
    source: string,
    area: CropArea,
    size: Dimensions,
): Promise<CroppedImage | undefined> {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas
        .getContext("2d")
        ?.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height);
    // a PNG, as the old wrappers' "image/jpg" (not a type the canvas knows) made it. Encoded once
    // with toDataURL, the bytes taken from its URL: Android's WebView takes about 4s over each
    // toBlob, whatever the canvas's size (as changeDimensions in the client's media found)
    const url = canvas.toDataURL("image/png");
    // a canvas that couldn't be drawn (too big, out of memory) encodes as "data:,"
    if (!url.startsWith("data:image/png")) return undefined;
    return { url, data: new Uint8Array(dataUrlToArrayBuffer(url)) };
}

/**
 * A picked image cropped to the middle of it in `size`'s shape and scaled to `size`, for a picker
 * with no crop step (GroupSettingsDialog's avatar).
 */
export async function cropCentred(file: File, size: Dimensions): Promise<CroppedImage | undefined> {
    const source = await readImageFile(file);
    const image = new Image();
    image.src = source;
    await image.decode();
    const scale = Math.min(image.naturalWidth / size.width, image.naturalHeight / size.height);
    const width = size.width * scale;
    const height = size.height * scale;
    return cropImage(
        source,
        {
            x: (image.naturalWidth - width) / 2,
            y: (image.naturalHeight - height) / 2,
            width,
            height,
        },
        size,
    );
}
