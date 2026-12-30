import { Version } from "@client";
import { noticeVersion } from "@src/utils/shellUpdate";
import type { VersionState } from "@src/utils/version.svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BundleUpdate, SHOW_DOWNLOAD_AFTER_MS } from "./bundleUpdate.svelte";

const available = Version.parse("2.0.101");
const failed: VersionState = { kind: "failed_update", available, error: "no network" };

function downloading(downloadProgress: number): VersionState {
    return { kind: "out_of_date", available, downloadProgress };
}

// a check whose state the test sets, as VersionChecker's own goes from one to the next
function setup() {
    let versionState = $state<VersionState>({ kind: "unknown" });
    let downloaded = $state(false);
    const checker = {
        get versionState() {
            return versionState;
        },
        get downloaded() {
            return downloaded;
        },
        reload: vi.fn(),
        stop: vi.fn(),
    };
    const update = new BundleUpdate(checker);
    function go(state: VersionState) {
        const from = versionState.kind;
        versionState = state;
        if (state.kind !== from) update.stateChanged(state.kind);
    }
    // the shell has it on disk
    function done() {
        downloaded = true;
        go(downloading(100));
    }
    return { checker, update, go, done };
}

describe("BundleUpdate", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("#10566: shows a download's progress, then Reload, which stays", () => {
        const { update, go, done } = setup();
        go(downloading(0));
        vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS);
        expect(update.row).toEqual({ kind: "downloading", percent: 0 });
        go(downloading(41.6));
        expect(update.row).toEqual({ kind: "downloading", percent: 41 });
        // never 100% before it's all here
        go(downloading(99.8));
        expect(update.row).toEqual({ kind: "downloading", percent: 99 });
        done();
        expect(update.row).toEqual({ kind: "ready" });
        vi.advanceTimersByTime(60 * 60 * 1000);
        expect(update.row).toEqual({ kind: "ready" });
    });

    it("#10566: a quick download goes straight to Reload", () => {
        const { update, go, done } = setup();
        go(downloading(0));
        vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS - 1);
        expect(update.row).toBeUndefined();
        done();
        expect(update.row).toEqual({ kind: "ready" });
    });

    it("#10566: a failed download closes the row, and the tries after it stay quiet until one is all here", () => {
        const { update, go, done } = setup();
        go(downloading(0));
        vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS);
        go(failed);
        expect(update.row).toBeUndefined();
        for (let i = 0; i < 3; i++) {
            go(downloading(0));
            vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS * 5);
            expect(update.row).toBeUndefined();
            go(failed);
        }
        go(downloading(0));
        done();
        expect(update.row).toEqual({ kind: "ready" });
    });

    it("#11442: isn't ready while the shell unpacks what it downloaded, which can fail", () => {
        const { update, go, done } = setup();
        go(downloading(0));
        vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS);
        go(downloading(100));
        expect(update.row).toEqual({ kind: "downloading", percent: 99 });
        go(failed);
        expect(update.row).toBeUndefined();

        go(downloading(0));
        vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS);
        go(downloading(100));
        expect(update.row).toBeUndefined();
        done();
        expect(update.row).toEqual({ kind: "ready" });
    });

    it("#10566: shows nothing for an update that isn't over the air, nor for none", () => {
        const { update, go } = setup();
        const others: VersionState[] = [
            { kind: "up_to_date" },
            { kind: "incompatible", available },
            { kind: "store_update_available", available },
        ];
        for (const state of others) {
            go(state);
            vi.advanceTimersByTime(SHOW_DOWNLOAD_AFTER_MS);
            expect(update.row).toBeUndefined();
        }
    });

    describe("#11442: the notice of a newer build", () => {
        const newerShell = "2.0.2130";
        const notice = (update: BundleUpdate) =>
            noticeVersion(update.noticeState, undefined, newerShell);

        it("waits for a first download", () => {
            const { update, go } = setup();
            go(downloading(0));
            expect(notice(update)).toBeUndefined();
            go(downloading(100));
            expect(notice(update)).toBeUndefined();
            go(failed);
            expect(notice(update)).toBe(newerShell);
        });

        it("stays through the tries after a failed one, whose progress changes nothing", () => {
            const { update, go } = setup();
            go(downloading(0));
            go(failed);
            for (let i = 0; i < 3; i++) {
                const before = update.noticeState;
                go(downloading(0));
                expect(update.noticeState).toBe(before);
                go(downloading(60));
                expect(update.noticeState).toBe(before);
                // all downloaded, but it fails as the shell unpacks it
                go(downloading(100));
                expect(update.noticeState).toBe(before);
                expect(notice(update)).toBe(newerShell);
                go(failed);
                expect(notice(update)).toBe(newerShell);
            }
        });

        it("gives way to a try that's all here, and to an update that's required", () => {
            const { update, go, done } = setup();
            go(downloading(0));
            go(failed);
            go({ kind: "incompatible", available });
            expect(update.noticeState).toEqual({ kind: "incompatible", available });
            go(downloading(0));
            expect(notice(update)).toBe(newerShell);
            go(downloading(100));
            expect(notice(update)).toBe(newerShell);
            done();
            expect(notice(update)).toBeUndefined();
        });
    });

    it("reload and stop are the check's", () => {
        const { checker, update } = setup();
        update.reload();
        expect(checker.reload).toHaveBeenCalledOnce();
        update.stop();
        expect(checker.stop).toHaveBeenCalledOnce();
    });
});
