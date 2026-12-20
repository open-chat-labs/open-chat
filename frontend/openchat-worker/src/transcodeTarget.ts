const TARGET_SHORT_SIDE = 720;
const TARGET_LONG_SIDE = 1280;

// H.264 encoders refuse a frame with an odd side, so each is taken to the nearest even number
const even = (n: number): number => Math.round(n / 2) * 2;

/**
 * The size a clip is transcoded to: scaled down to fit 720p and never scaled up, both sides even
 * (so an odd side already inside 720p moves by a pixel).
 */
export function fitTo(width: number, height: number): { width: number; height: number } {
    const landscape = width >= height;
    const maxW = landscape ? TARGET_LONG_SIDE : TARGET_SHORT_SIDE;
    const maxH = landscape ? TARGET_SHORT_SIDE : TARGET_LONG_SIDE;
    const scale = Math.min(1, maxW / width, maxH / height);
    return { width: even(width * scale), height: even(height * scale) };
}
