import { OPENCHAT_BOT_AVATAR_URL, OPENCHAT_BOT_USER_ID } from "@client";
import { describe, expect, test } from "vitest";
import { profileAvatarUrl } from "./profileAvatar";

describe("someone's own picture from their profile", () => {
    const pattern = "https://{canisterId}.raw.icp0.io/{blobType}";

    test("is their avatar", () => {
        expect(profileAvatarUrl(pattern, "rturd-qaaaa-aaaaf-aabaq-cai", 7n)).toBe(
            "https://rturd-qaaaa-aaaaf-aabaq-cai.raw.icp0.io/avatar/7",
        );
    });

    /**
     * Invariant: a person without a picture never shows an identicon on v3 mobile (or desktop):
     * no picture, so the view shows their swatch.
     */
    test("is none without one (their swatch), not a generated identicon", () => {
        expect(profileAvatarUrl(pattern, "rturd-qaaaa-aaaaf-aabaq-cai", undefined)).toBeUndefined();
    });

    test("is a system user's fixed picture", () => {
        expect(profileAvatarUrl(pattern, OPENCHAT_BOT_USER_ID, undefined)).toBe(
            OPENCHAT_BOT_AVATAR_URL,
        );
    });
});
