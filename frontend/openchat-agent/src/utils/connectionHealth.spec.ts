import { vi } from "vitest";
import {
    ConnectionHealth,
    HIDDEN_PROBE_EVERY_MS,
    PROBE_EVERY_MS,
    PROBES_TO_UNUSABLE,
    UNUSABLE_AFTER_MS,
} from "./connectionHealth";

type Probe = () => Promise<boolean>;

const fails: Probe = async () => false;
const hangs: Probe = () => new Promise(() => {});

// Answers from the `n`th probe on, counting from 1
function answersFrom(n: number): Probe {
    let sent = 0;
    return async () => ++sent >= n;
}

function setup(probeWith: Probe, online = true) {
    const probe = vi.fn(probeWith);
    const changes: boolean[] = [];
    const isOnline = vi.fn(() => online);
    const health = new ConnectionHealth(probe, (unusable) => changes.push(unusable), isOnline);
    return { health, probe, changes, isOnline };
}

// When the last of the probes it takes to make the connection unusable goes out
const LAST_PROBE_MS = (PROBES_TO_UNUSABLE - 1) * PROBE_EVERY_MS;

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("ConnectionHealth", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test("a bad query probes at once, and an answer ends it", async () => {
        const { health, probe, changes } = setup(answersFrom(1));
        health.bad();
        expect(probe).toHaveBeenCalledTimes(1);
        await wait(10 * PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(1);
        expect(changes).toEqual([]);
    });

    test("enough failed probes make it unusable, once, and the probing goes on", async () => {
        const { health, probe, changes } = setup(fails);
        health.bad();
        await wait(LAST_PROBE_MS - 1);
        expect(changes).toEqual([]);
        await wait(1);
        expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE);
        expect(changes).toEqual([true]);

        await wait(2 * PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE + 2);
        expect(changes).toEqual([true]);
    });

    test("probes that are never answered don't hold the verdict back", async () => {
        const { health, probe, changes } = setup(hangs);
        health.bad();
        await wait(UNUSABLE_AFTER_MS - 1);
        expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE);
        expect(changes).toEqual([]);
        await wait(1);
        expect(changes).toEqual([true]);
    });

    test("more bad queries send no more probes", async () => {
        const { health, probe } = setup(fails);
        for (let i = 0; i < 10; i++) health.bad();
        await wait(0);
        expect(probe).toHaveBeenCalledTimes(1);
    });

    test("a good query between probes ends the run, and the next counts its own failures", async () => {
        const { health, probe, changes } = setup(fails);
        health.bad();
        await wait(PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(2);
        health.good();
        await wait(10 * PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(2);

        health.bad();
        await wait(LAST_PROBE_MS - 1);
        expect(changes).toEqual([]);
        await wait(1);
        expect(changes).toEqual([true]);
    });

    test("a probe failing after its run ended isn't counted", async () => {
        const answers: ((ok: boolean) => void)[] = [];
        const { health, changes } = setup(() => new Promise((resolve) => answers.push(resolve)));
        for (let i = 0; i < PROBES_TO_UNUSABLE; i++) {
            health.bad();
            health.good();
        }
        health.bad();
        answers.forEach((answer) => answer(false));
        await wait(0);
        expect(changes).toEqual([]);
    });

    // A working connection always clears it, however long it has been unusable
    test("an unusable connection is probed until a probe is answered", async () => {
        const { health, probe, changes } = setup(answersFrom(50));
        health.bad();
        await wait(48 * PROBE_EVERY_MS);
        expect(changes).toEqual([true]);
        await wait(PROBE_EVERY_MS);
        expect(changes).toEqual([true, false]);
        expect(health.unusable).toBe(false);

        await wait(10 * PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(50);
    });

    test("a good query makes an unusable connection usable", async () => {
        const { health, probe, changes } = setup(fails);
        health.bad();
        await wait(LAST_PROBE_MS);
        health.good();
        expect(changes).toEqual([true, false]);
        await wait(10 * PROBE_EVERY_MS);
        expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE);
    });

    test("a healthy connection is never probed", async () => {
        const { health, probe } = setup(fails);
        health.good();
        health.connectionMayHaveChanged();
        health.setHidden(true);
        health.setHidden(false);
        await wait(HIDDEN_PROBE_EVERY_MS);
        expect(probe).not.toHaveBeenCalled();
    });

    test("a possible connection change probes at once while queries are failing", async () => {
        const { health, probe, changes } = setup(answersFrom(PROBES_TO_UNUSABLE + 1));
        health.bad();
        await wait(LAST_PROBE_MS);
        expect(changes).toEqual([true]);
        health.connectionMayHaveChanged();
        await wait(0);
        expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE + 1);
        expect(changes).toEqual([true, false]);
    });

    // Changing network, or resuming, can bring several signs at once, each of them probing while
    // the new connection isn't up yet
    test("a burst of possible connection changes doesn't use up the failures allowed", async () => {
        const { health, probe, changes } = setup(fails);
        health.bad();
        for (let i = 0; i < 2 * PROBES_TO_UNUSABLE; i++) health.connectionMayHaveChanged();
        await wait(LAST_PROBE_MS - 1);
        expect(probe.mock.calls.length).toBeGreaterThan(PROBES_TO_UNUSABLE);
        expect(changes).toEqual([]);
        await wait(1);
        expect(changes).toEqual([true]);
    });

    describe("with the browser reporting no network", () => {
        // Chrome was seen stuck on `navigator.onLine === false` with a working connection, which
        // left the app offline until the browser was restarted
        test("a connection that answers stays usable", async () => {
            const { health, probe, changes } = setup(answersFrom(1), false);
            health.connectionMayHaveChanged();
            expect(probe).toHaveBeenCalledTimes(1);
            await wait(10 * PROBE_EVERY_MS);
            expect(probe).toHaveBeenCalledTimes(1);
            expect(changes).toEqual([]);
        });

        test("one failed probe is enough, and it recovers without the browser saying so", async () => {
            const { health, changes } = setup(answersFrom(2), false);
            health.connectionMayHaveChanged();
            await wait(0);
            expect(changes).toEqual([true]);
            await wait(PROBE_EVERY_MS);
            expect(changes).toEqual([true, false]);
        });
    });

    describe("while the app is hidden", () => {
        test("nothing is probed, and coming back probes at once", async () => {
            const { health, probe, changes } = setup(fails);
            health.setHidden(true);
            health.bad();
            await wait(10 * HIDDEN_PROBE_EVERY_MS);
            expect(probe).not.toHaveBeenCalled();
            expect(changes).toEqual([]);

            health.setHidden(false);
            expect(probe).toHaveBeenCalledTimes(1);
            await wait(LAST_PROBE_MS);
            expect(changes).toEqual([true]);
        });

        // or the app would go on querying, and retrying, in the background
        test("with the browser reporting no network, a failed probe makes it unusable", async () => {
            const { health, changes, isOnline } = setup(answersFrom(2));
            health.setHidden(true);
            isOnline.mockReturnValue(false);
            health.connectionMayHaveChanged();
            await wait(0);
            expect(changes).toEqual([true]);

            health.setHidden(false);
            await wait(0);
            expect(changes).toEqual([true, false]);
        });

        test("coming back starts the count afresh", async () => {
            const { health, changes } = setup(fails);
            health.bad();
            await wait(PROBE_EVERY_MS);
            health.setHidden(true);
            await wait(10 * PROBE_EVERY_MS);
            health.setHidden(false);
            await wait(LAST_PROBE_MS - 1);
            expect(changes).toEqual([]);
            await wait(1);
            expect(changes).toEqual([true]);
        });

        test("a connection already unusable is still probed, less often", async () => {
            const { health, probe, changes } = setup(answersFrom(PROBES_TO_UNUSABLE + 2));
            health.bad();
            await wait(LAST_PROBE_MS);
            health.setHidden(true);
            await wait(HIDDEN_PROBE_EVERY_MS - 1);
            expect(probe).toHaveBeenCalledTimes(PROBES_TO_UNUSABLE + 1);
            expect(changes).toEqual([true]);
            await wait(1);
            expect(changes).toEqual([true, false]);
        });
    });
});

describe("monitorConnection", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    // A query's retry waits on this, for up to a minute if it isn't told
    test("with the browser reporting no network it probes at once, and recovering releases the queries waiting to retry", async () => {
        vi.useFakeTimers();
        vi.resetModules();
        const { monitorConnection } = await import("./connectionHealth");
        const { waitForOnline } = await import("./waitForOnline");
        const fetchStatus = vi
            .fn<() => Promise<Response>>()
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockResolvedValue(new Response("ok"));
        vi.stubGlobal("fetch", fetchStatus);
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        const changes: boolean[] = [];

        monitorConnection("https://icp-api.io", (unusable) => changes.push(unusable));
        await wait(0);
        expect(changes).toEqual([true]);

        const released = vi.fn();
        void waitForOnline().then(released);
        await wait(PROBE_EVERY_MS - 1);
        expect(released).not.toHaveBeenCalled();
        await wait(1);
        expect(changes).toEqual([true, false]);
        expect(released).toHaveBeenCalledWith(true);
    });
});
