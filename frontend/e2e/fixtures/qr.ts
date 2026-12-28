import type { Locator } from "@playwright/test";
// from the frontend's node_modules: what the app scans with
import jsQR from "jsqr-es6";
import type { User } from "./users";

/** What the QR code in the image `qr` says. */
export async function readQr(qr: Locator): Promise<string | undefined> {
    const { data, width, height } = await qr.evaluate(async (el) => {
        const img = el as HTMLImageElement;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const context = canvas.getContext("2d")!;
        context.drawImage(img, 0, 0);
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
        return { data: [...data], width, height };
    });
    return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

/** The camera in `user`'s pages sees the QR code in the image `qr`, from their next load on. */
export async function pointCameraAt(user: User, qr: Locator): Promise<void> {
    const src = await qr.evaluate((el) => (el as HTMLImageElement).src);
    await user.context.addInitScript((src) => {
        navigator.mediaDevices.getUserMedia = async () => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = 640;
            canvas.height = 480;
            const context = canvas.getContext("2d")!;
            const draw = () => {
                context.fillStyle = "white";
                context.fillRect(0, 0, 640, 480);
                context.drawImage(img, 120, 40, 400, 400);
            };
            draw();
            // a frame is only sent when something's drawn
            setInterval(draw, 100);
            return canvas.captureStream();
        };
    }, src);
}
