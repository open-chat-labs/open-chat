import {
    AuthProvider,
    type DiamondMembershipStatus,
    type LinkedAuthenticationPrincipal,
} from "@client";
import en from "@src/i18n/en.json";
import { describe, expect, test, vi } from "vitest";
import {
    DIAMOND_PERKS,
    diamondPerks,
    diamondAction,
    diamondLinkLabel,
    displayNameNote,
    isDiamond,
    profileUsernameNote,
    signInMethodRows,
    storageFraction,
    youLists,
    type YouListInputs,
} from "./you.adapter";

const t = (key: string) => key;

function inputs(extra: Partial<YouListInputs> = {}): YouListInputs {
    return {
        diamond: { kind: "inactive" },
        chitOn: true,
        theme: "system",
        accent: "pink",
        notifications: { kind: "switch", on: true },
        storage: { bytesUsed: 0, byteLimit: 0 },
        bridges: true,
        version: "2.0.1",
        ...extra,
    };
}

function value(lists: ReturnType<typeof youLists>, id: string): string | undefined {
    return [...lists.account, ...lists.settings].find((r) => r.id === id)?.value;
}

describe("the You tab's lists", () => {
    test("are Edit profile and Diamond, then the settings pages in the design's order", () => {
        const lists = youLists(inputs(), t);
        expect(lists.account.map((r) => r.id)).toEqual(["edit_profile", "diamond", "stats"]);
        expect(lists.settings.map((r) => r.id)).toEqual([
            "chit",
            "chats",
            "communities",
            "appearance",
            "notifications",
            "storage",
            "bots",
            "linked_accounts",
            "account",
            "about",
        ]);
    });

    test("offer linked accounts only where the build has a bridge, and show the version", () => {
        const lists = youLists(inputs({ bridges: false }), t);
        expect(lists.settings.some((r) => r.id === "linked_accounts")).toBe(false);
        expect(value(lists, "about")).toBe("v2.0.1");
    });

    test("say what's off: CHIT, and notifications that aren't on", () => {
        const on = youLists(inputs(), t);
        expect(value(on, "chit")).toBe("");
        expect(value(on, "notifications")).toBe("");
        const off = youLists(
            inputs({ chitOn: false, notifications: { kind: "switch", on: false } }),
            t,
        );
        expect(value(off, "chit")).toBe("native.you.off");
        expect(value(off, "notifications")).toBe("native.you.off");
        const blocked = youLists(inputs({ notifications: { kind: "blocked" } }), t);
        expect(value(blocked, "notifications")).toBe("native.you.off");
    });

    test("say nothing about notifications where there's no push to switch", () => {
        const none = youLists(inputs({ notifications: { kind: "unsupported" } }), t);
        expect(value(none, "notifications")).toBe("");
    });

    test("show the theme and accent, Diamond's kind, and the storage used", () => {
        const lists = youLists(
            inputs({
                theme: "dark",
                accent: "blue",
                diamond: { kind: "lifetime" },
                storage: { bytesUsed: 1536, byteLimit: 0 },
            }),
            t,
        );
        expect(value(lists, "appearance")).toBe(
            "native.start.appearance.dark · native.start.appearance.accents.blue",
        );
        expect(value(lists, "diamond")).toBe("native.you.diamond.lifetime");
        expect(value(lists, "storage")).toBe("1.5 KB");
    });

    // the rows showed nothing without Diamond or anything stored
    test("say there's no Diamond, and show the storage used, of the allowance when there's one", () => {
        expect(value(youLists(inputs(), t), "diamond")).toBe("native.you.diamond.none");
        expect(value(youLists(inputs(), t), "storage")).toBe("0 Bytes");
        const allowance = youLists(
            inputs({ storage: { bytesUsed: 3 * 1024 * 1024, byteLimit: 1024 * 1024 * 1024 } }),
            (key, values) => `${key} ${JSON.stringify(values ?? {})}`,
        );
        expect(value(allowance, "storage")).toBe(
            'native.you.storage.ofLimit {"used":"3.0 MB","limit":"1.0 GB"}',
        );
    });
});

// #11218: translating a message asks for Diamond (logic/conversation/translateMessage)
test("the Diamond screen lists translating messages", () => {
    expect(DIAMOND_PERKS.map((p) => p.label)).toContain(
        "native.conversation.message.translateTitle",
    );
});

// #11218: an app store build makes no swap offers, so it can't say Diamond gives them
test("the Diamond screen lists swap offers, but not in an app store build", () => {
    const swaps = "ui.diamondDialog.feature.p2pSwaps";
    expect(diamondPerks(false).map((p) => p.label)).toContain(swaps);
    expect(diamondPerks(true).map((p) => p.label)).not.toContain(swaps);
});

describe("the Diamond screen's button", () => {
    test("upgrades without Diamond, extends a membership that ends", () => {
        expect(diamondAction({ kind: "inactive" }, false)).toBe("upgrade");
        const active: DiamondMembershipStatus = {
            kind: "active",
            payInChat: false,
            subscription: "disabled",
            expiresAt: 1n,
        };
        expect(diamondAction(active, false)).toBe("extend");
    });

    test("isn't there for a lifetime member, or where Diamond can't be paid for", () => {
        expect(diamondAction({ kind: "lifetime" }, false)).toBeUndefined();
        expect(diamondAction({ kind: "inactive" }, true)).toBeUndefined();
    });
});

describe("a link to the Diamond screen", () => {
    test("says Get Diamond outside an app store build", () => {
        expect(diamondLinkLabel("native.groupSettings.gates.getDiamond")).toBe(
            "native.groupSettings.gates.getDiamond",
        );
    });

    /** #10846 invariant 1: a store build never shows a link that offers to buy Diamond */
    test("in an app store build, says Explore Diamond, never Get Diamond", async () => {
        vi.stubEnv("OC_APP_STORE", "true");
        vi.resetModules();
        try {
            const store = await import("./you.adapter");
            for (const get of [
                "native.groupSettings.gates.getDiamond",
                "native.conversation.message.getDiamond",
            ]) {
                expect(store.diamondLinkLabel(get)).toBe("native.you.diamond.explore");
            }
            expect(en.native.you.diamond.explore).toBe("Explore Diamond");
        } finally {
            vi.unstubAllEnvs();
            vi.resetModules();
        }
    });
});

describe("Diamond and storage", () => {
    test("a member is active or lifetime", () => {
        expect(isDiamond({ kind: "inactive" })).toBe(false);
        expect(isDiamond({ kind: "lifetime" })).toBe(true);
    });

    test("storage used is a fraction of the allowance, none without one", () => {
        expect(storageFraction(25, 100)).toBe(0.25);
        expect(storageFraction(200, 100)).toBe(1);
        expect(storageFraction(25, 0)).toBe(0);
    });
});

describe("Edit profile's notes", () => {
    test("the saved username says what it's for; a change is checked as at sign-up", () => {
        expect(profileUsernameNote("unchanged", "kai", undefined).key).toBe(
            "native.you.editProfile.usernameHint",
        );
        expect(profileUsernameNote("taken", "kai", undefined)).toMatchObject({
            key: "native.start.signUp.taken",
            tone: "warn",
        });
        expect(profileUsernameNote("available", "kai", undefined).tone).toBe("ok");
    });

    test("what the backend turned down shows instead", () => {
        expect(profileUsernameNote("available", "kai", "register.usernameTaken")).toEqual({
            key: "register.usernameTaken",
            tone: "warn",
        });
        expect(displayNameNote(true, "register.displayNameInvalid").tone).toBe("warn");
    });

    test("a display name that can't be saved says the rules", () => {
        expect(displayNameNote(true, undefined).tone).toBe("hint");
        expect(displayNameNote(false, undefined)).toEqual({
            key: "native.you.editProfile.nameRules",
            tone: "warn",
        });
    });
});

describe("the sign-in methods", () => {
    const principal = (
        provider: AuthProvider,
        extra: Partial<LinkedAuthenticationPrincipal> = {},
    ): LinkedAuthenticationPrincipal =>
        ({
            principal: `p-${provider}`,
            provider,
            isCurrentIdentity: false,
            ...extra,
        }) as LinkedAuthenticationPrincipal;

    test("name a passkey by its provider, and say which is this session's", () => {
        const rows = signInMethodRows(
            [
                principal(AuthProvider.PASSKEY, {
                    passkeyProvider: "iCloud Keychain",
                    isCurrentIdentity: true,
                }),
                principal(AuthProvider.II, { lastUsed: 5n }),
                principal(AuthProvider.EMAIL),
            ],
            t,
            (lastUsed) => `used ${lastUsed}`,
        );
        expect(rows.map((r) => [r.label, r.value])).toEqual([
            ["iCloud Keychain", "native.you.account.thisSession"],
            ["native.you.account.ii", "used 5"],
            ["native.you.account.email", ""],
        ]);
    });

    test("invariant 2 (#10834) offer Unlink for neither this session's method nor the account's last", () => {
        const used = () => "";
        const current = principal(AuthProvider.PASSKEY, { isCurrentIdentity: true });
        const rows = signInMethodRows([current, principal(AuthProvider.II)], t, used);
        expect(rows.map((r) => r.unlinkable)).toEqual([false, true]);
        expect(signInMethodRows([principal(AuthProvider.II)], t, used)[0].unlinkable).toBe(false);
    });
});
