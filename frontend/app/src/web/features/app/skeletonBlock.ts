// A SkeletonBlock's size (#10705): what's left out comes from its shape. A line is a text line's
// bar across the width, a circle is as tall as it's wide (whichever one's given), a block is a
// card's height across the width.

export type SkeletonShape = "line" | "circle" | "block";

export interface SkeletonSize {
    width: string;
    height: string;
}

const LINE_HEIGHT = "11px";
const CIRCLE_SIZE = "40px";
const BLOCK_HEIGHT = "64px";

export function skeletonBlockSize(
    shape: SkeletonShape,
    width: string | undefined,
    height: string | undefined,
): SkeletonSize {
    if (shape === "circle") {
        const side = width ?? height ?? CIRCLE_SIZE;
        return { width: width ?? side, height: height ?? side };
    }
    return {
        width: width ?? "100%",
        height: height ?? (shape === "line" ? LINE_HEIGHT : BLOCK_HEIGHT),
    };
}
