import { Version } from "@client";
import { ANDROID_PLAY_STORE_URL, openChatFriendlyUrl } from "@src/utils/urls";
import type { VersionState } from "@src/utils/version.svelte";
import { describe, expect, it } from "vitest";
import {
    closable,
    failureStaysClosed,
    requiredWayOut,
    updateView,
    type UpdateInputs,
} from "./appUpdate.adapter";

const available = Version.parse("2.0.101");

function view(state: VersionState, rest: Partial<UpdateInputs> = {}) {
    return updateView({
        state,
        notice: undefined,
        legacyInstall: false,
        failureClosed: false,
        ...rest,
    });
}

describe("updateView", () => {
    it("#11198 invariant 1: shows the download with its progress, and Reload once it's all here", () => {
        expect(view({ kind: "out_of_date", available, downloadProgress: 41.6 })).toEqual({
            kind: "downloading",
            version: "2.0.101",
            percent: 42,
            ready: false,
        });
        expect(view({ kind: "out_of_date", available, downloadProgress: 100 })).toMatchObject({
            kind: "downloading",
            ready: true,
        });
    });

    it("#11198 invariant 2: a version the shell can't run is the update required sheet, which nothing closes", () => {
        const required = view({ kind: "incompatible", available: Version.parse("3.0.0") });
        expect(required).toEqual({ kind: "required", version: "3.0.0" });
        expect(closable(required)).toBe(false);
        // nor the download while it's on its way; the notices can wait
        expect(closable(view({ kind: "out_of_date", available, downloadProgress: 10 }))).toBe(
            false,
        );
        expect(closable(view({ kind: "up_to_date" }, { notice: "2.0.101" }))).toBe(true);
    });

    it("#11198 invariant 4: a failed download says so until its sheet is closed", () => {
        const failed: VersionState = { kind: "failed_update", available, error: "no network" };
        expect(view(failed)).toEqual({ kind: "failed" });
        expect(closable(view(failed))).toBe(true);
        expect(view(failed, { failureClosed: true })).toEqual({ kind: "none" });
    });

    it("#11198 invariant 4: a failure sheet, once closed, stays closed while the check retries and fails", () => {
        const failed: VersionState = { kind: "failed_update", available, error: "no zip" };
        const retrying: VersionState = { kind: "out_of_date", available, downloadProgress: 0 };
        // closed, then the check's own tries a minute apart, each failing
        let closed = true;
        for (const state of [failed, retrying, failed, retrying, failed]) {
            closed = failureStaysClosed(closed, state);
            if (state === failed) {
                expect(view(state, { failureClosed: closed })).toEqual({ kind: "none" });
            }
        }
        // a download that's all here ends it
        expect(
            failureStaysClosed(closed, { kind: "out_of_date", available, downloadProgress: 100 }),
        ).toBe(false);
    });

    it("#11198 invariant 6: a pre-rename install is told to reinstall while the app still runs", () => {
        expect(view({ kind: "up_to_date" }, { legacyInstall: true })).toEqual({
            kind: "reinstall",
        });
        // ahead of a notice that can wait, behind an update the app can't go on without
        expect(view({ kind: "up_to_date" }, { legacyInstall: true, notice: "2.0.101" }).kind).toBe(
            "reinstall",
        );
        expect(view({ kind: "incompatible", available }, { legacyInstall: true }).kind).toBe(
            "required",
        );
        expect(
            view({ kind: "out_of_date", available, downloadProgress: 10 }, { legacyInstall: true })
                .kind,
        ).toBe("downloading");
    });

    it("announces a newer build only when the notice has one, and shows nothing otherwise", () => {
        const storeUpdate: VersionState = { kind: "store_update_available", available };
        expect(view(storeUpdate, { notice: "2.0.101" })).toEqual({
            kind: "available",
            version: "2.0.101",
        });
        expect(view(storeUpdate)).toEqual({ kind: "none" });
        expect(view({ kind: "up_to_date" })).toEqual({ kind: "none" });
        expect(view({ kind: "unknown" })).toEqual({ kind: "none" });
    });
});

describe("requiredWayOut", () => {
    it("#11277: update required on iOS opens the website, never the Play Store", () => {
        expect(requiredWayOut(false, true).url).toBe(openChatFriendlyUrl);
    });

    it("#11277 invariant 2: update required in Android's store build opens the Play Store", () => {
        expect(requiredWayOut(true, true)).toEqual({
            url: ANDROID_PLAY_STORE_URL,
            label: "nativeUpdate.fromPlayStore",
        });
    });
});
