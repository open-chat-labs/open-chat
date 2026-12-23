import { Version } from "@client";
import { ANDROID_PLAY_STORE_URL, openChatFriendlyUrl } from "@src/utils/urls";
import type { VersionState } from "@src/utils/version.svelte";
import { describe, expect, it } from "vitest";
import { closable, requiredWayOut, updateView, type UpdateInputs } from "./appUpdate.adapter";

const available = Version.parse("2.0.101");

function view(state: VersionState, rest: Partial<UpdateInputs> = {}) {
    return updateView({
        state,
        notice: undefined,
        legacyInstall: false,
        ...rest,
    });
}

describe("updateView", () => {
    it("#11198 invariant 2: a version the shell can't run is the update required sheet, which nothing closes", () => {
        const required = view({ kind: "incompatible", available: Version.parse("3.0.0") });
        expect(required).toEqual({ kind: "required", version: "3.0.0" });
        expect(closable(required)).toBe(false);
        // the notices can wait
        expect(closable(view({ kind: "up_to_date" }, { notice: "2.0.101" }))).toBe(true);
    });

    it("#10566: an update over the air has no sheet, on its way, all here or failed", () => {
        const states: VersionState[] = [
            { kind: "out_of_date", available, downloadProgress: 41.6 },
            { kind: "out_of_date", available, downloadProgress: 100 },
            { kind: "failed_update", available, error: "no network" },
        ];
        for (const state of states) expect(view(state)).toEqual({ kind: "none" });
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
