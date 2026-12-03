import type { PublicProfile } from "@client";
import { describe, expect, test } from "vitest";
import { senderColor } from "@src/logic/conversation/messageRow";
import { userDialogLoadingProps, userDialogProps, type UserDialogInput } from "./user.adapter";

const input: UserDialogInput = {
    name: "Alice",
    userId: "alice-id",
    profile: { username: "alice", bio: "hi", created: 0n } as PublicProfile,
    avatarUrl: "/a.png",
    coverUrl: undefined,
    online: false,
    suspended: false,
    lastSeen: "",
    joined: "1 Nov 2021",
    chit: { streak: 3, earned: 1000 },
    diamond: undefined,
    streak: undefined,
    chitBand: undefined,
    roles: [],
};

describe("userDialogProps", () => {
    // 4a invariant 4: the user adapter never marks a user verified, and shows no CHIT when it's off
    test("never marks the user verified, and leaves out CHIT earned when the viewer turned CHIT off", () => {
        expect(userDialogProps(input).verified).toBe(false);
        expect(userDialogProps(input).facts.map((f) => f.label)).toContain("ui.dmPanel.chitEarned");
        expect(
            userDialogProps({ ...input, chit: undefined }).facts.map((f) => f.label),
        ).not.toContain("ui.dmPanel.chitEarned");
    });

    test("says when their account is suspended", () => {
        expect(userDialogProps(input).suspended).toBe(false);
        expect(userDialogProps({ ...input, suspended: true }).suspended).toBe(true);
    });

    test("shows their own picture, else their swatch", () => {
        expect(userDialogProps(input).avatar).toBe('url("/a.png") center / cover no-repeat');
        const without = userDialogProps({ ...input, avatarUrl: undefined });
        expect(without.avatar).toBeUndefined();
        expect(without.color).toBe(senderColor("alice-id"));
    });
});

describe("the user card while the profile loads", () => {
    test("opens in its loading state, in their swatch, with the facts' labels", () => {
        expect(userDialogLoadingProps("alice-id", true)).toEqual({
            title: "",
            color: senderColor("alice-id"),
            cover: "",
            loading: true,
            facts: [
                { label: "ui.dmPanel.memberSince", value: "" },
                { label: "ui.dmPanel.chitEarned", value: "", highlight: true },
            ],
        });
    });

    test("laid out as the loaded card: CHIT earned beside Member since, unless CHIT is off", () => {
        const loaded = userDialogProps({
            ...input,
            chit: { earned: 1200 } as NonNullable<UserDialogInput["chit"]>,
        });
        expect(userDialogLoadingProps("alice-id", true).facts.map((f) => f.label)).toEqual(
            loaded.facts.map((f) => f.label),
        );
        expect(userDialogLoadingProps("alice-id", false).facts.map((f) => f.label)).toEqual([
            "ui.dmPanel.memberSince",
        ]);
    });
});
