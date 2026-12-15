import { followFontScale } from "./fontScale";

let current: () => Promise<number | undefined> = async () => 1;
let changed: ((payload: { scale?: number }) => void) | undefined;

vi.mock("tauri-plugin-oc-api", () => ({ getFontScale: () => current() }));
vi.mock("@tauri-apps/api/core", () => ({
    addPluginListener: async (
        _plugin: string,
        _event: string,
        handler: (payload: { scale?: number }) => void,
    ) => {
        changed = handler;
        return { unregister: async () => {} };
    },
}));

async function follow(app: boolean): Promise<{ scales: number[]; stop: () => void }> {
    changed = undefined;
    const scales: number[] = [];
    const stop = followFontScale(app, (scale) => scales.push(scale));
    await new Promise((resolve) => setTimeout(resolve));
    return { scales, stop };
}

describe("the phone's font scale", () => {
    test("the app's reported scale is taken, then each change it sends", async () => {
        current = async () => 1.3;
        const { scales } = await follow(true);
        changed!({ scale: 1.5 });
        expect(scales).toEqual([1.3, 1.5]);
    });

    test("a shell older than the command reports nothing: the scale stays as it is", async () => {
        current = async () => {
            throw new Error("not found");
        };
        const { scales } = await follow(true);
        expect(scales).toEqual([]);
    });

    test("a scale that isn't a positive number is never taken", async () => {
        current = async () => undefined;
        const { scales } = await follow(true);
        changed!({ scale: 0 });
        changed!({ scale: Number.NaN });
        changed!({});
        expect(scales).toEqual([]);
    });

    test("a browser asks nothing", async () => {
        current = async () => 1.3;
        const { scales } = await follow(false);
        expect(changed).toBeUndefined();
        expect(scales).toEqual([]);
    });

    test("nothing is taken after the teardown", async () => {
        current = async () => 1.3;
        const { scales, stop } = await follow(true);
        stop();
        changed!({ scale: 2 });
        expect(scales).toEqual([1.3]);
    });
});
