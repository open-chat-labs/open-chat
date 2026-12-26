import {
    defaultChatPermissions,
    defaultChatRules,
    communityChanges,
    groupChanges,
    ROLE_ADMIN,
    ROLE_MODERATOR,
    ROLE_OWNER,
    ROLE_MEMBER,
    ROLE_NONE,
    type CandidateGroupChat,
    type CommunityAndRules,
    type CommunitySummary,
    type DataContent,
} from "@client";
import { durationMs } from "@openchat/ui/src/features/components/GroupSettingsDialog.svelte";
import {
    changedPermissions,
    GENERAL_PERMISSIONS,
    MESSAGE_TYPES,
    startingPermissions,
} from "@openchat/ui/src/lib/groupPermissions";
import type { CreateGroupResult, GroupSettings } from "@openchat/ui/src/lib/types";
import { DISAPPEARING_START } from "@src/logic/chats/disappearingMessages";
import { newChatPermissions } from "@src/logic/groupOrCommunity/newChatPermissions";
import { describe, expect, test } from "vitest";
import type { GateLookups } from "../access/gates.adapter";
import { newCommunity } from "@src/logic/groupOrCommunity/community.svelte";
import {
    candidateCommunityFromCreate,
    communityPermissionsValue,
    candidateCommunityFromSettings,
    candidateFromCreate,
    candidateFromSettings,
    communitySettings,
    defaultPermissionsValue,
    groupSettings,
} from "./settings.adapter";

const lookups: GateLookups = { tokens: new Map(), nervousSystems: new Map() };

function group(overrides: Partial<CandidateGroupChat> = {}): CandidateGroupChat {
    return {
        id: { kind: "group_chat", groupId: "g" },
        kind: "candidate_group_chat",
        name: "Hikers",
        description: "Walks at the weekend",
        historyVisible: true,
        public: false,
        frozen: false,
        members: [],
        permissions: {
            ...defaultChatPermissions(),
            tipMessages: ROLE_MODERATOR,
            messagePermissions: { default: ROLE_MODERATOR, poll: ROLE_ADMIN },
            threadPermissions: { default: ROLE_OWNER, memeFighter: ROLE_ADMIN },
        },
        rules: { enabled: true, text: "Be kind", version: 2, newVersion: false },
        avatar: { blobUrl: "blob:avatar", blobReference: undefined, blobData: undefined },
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        level: "group",
        membership: { role: ROLE_OWNER },
        // set by the old editors, and none of the dialog's durations
        eventsTTL: 7_200_000n,
        messagesVisibleToNonMembers: false,
        verified: false,
        ...overrides,
    } as CandidateGroupChat;
}

// What GroupSettingsDialog's Save hands back for a value it was opened with and not changed: it
// works out `afterMs` from the duration label, and only offers a new rules version for new rules
function savedUnchanged(value: GroupSettings): GroupSettings {
    const { settings } = value;
    return {
        ...value,
        settings: {
            ...settings,
            afterMs: settings.disappearOn ? durationMs(settings.after) : null,
        },
        // rules switched off are saved without their text, and switched on, trimmed
        rules: value.rules && {
            enabled: value.rules.enabled,
            text: value.rules.enabled ? value.rules.text.trim() : "",
            newVersion: false,
        },
    };
}

describe("group settings adapter", () => {
    // 4b invariant 6: opening Manage and saving without changes sends nothing
    test("a group opened in the dialog and saved unchanged has no changes", () => {
        for (const original of [
            group(),
            group({ eventsTTL: undefined, permissions: defaultChatPermissions() }),
            group({ avatar: undefined, public: true }),
            // the default rules come switched off with their text
            group({ rules: { ...defaultChatRules("group"), newVersion: false } }),
            group({ rules: { enabled: true, text: "Be kind\n", newVersion: false } }),
            group({ externalUrl: "https://dapp.example.com" }),
        ]) {
            const saved = savedUnchanged(groupSettings(original, lookups));
            const candidate = candidateFromSettings(saved, original, lookups);
            expect(groupChanges(original, candidate)).toEqual({});
        }
    });

    test("an edit in the dialog is the only change sent", () => {
        const original = group();
        const saved = savedUnchanged(groupSettings(original, lookups));
        saved.info.name = "Ramblers";
        saved.permissions.general.pin = "member";

        const changes = groupChanges(original, candidateFromSettings(saved, original, lookups));

        expect(changes.name).toBe("Ramblers");
        expect(changes.permissions?.pinMessages).toBe(1);
        expect(Object.keys(changes).sort()).toEqual(["name", "permissions"]);
    });

    // #11094 invariant 1: the dialog hands back null for rules that hadn't loaded, and the group as
    // it was then holds the default rules in their place, which mustn't be sent
    test("rules that hadn't loaded aren't sent with other edits", () => {
        const original = group({ rules: { ...defaultChatRules("group"), newVersion: false } });
        const saved = savedUnchanged({ ...groupSettings(original, lookups), rules: null });
        saved.info.name = "Ramblers";

        const changes = groupChanges(original, candidateFromSettings(saved, original, lookups));

        expect(changes).toEqual({ name: "Ramblers" });
    });

    // an embedded channel's page can be changed in Manage, as in the old editors
    test("an embedded channel's URL edited in the dialog is sent", () => {
        const original = group({ externalUrl: "https://dapp.example.com" });
        const saved = savedUnchanged(groupSettings(original, lookups));
        expect(saved.info.url).toBe("https://dapp.example.com");
        saved.info.url = "https://other.example.com/app";

        const changes = groupChanges(original, candidateFromSettings(saved, original, lookups));

        expect(changes).toEqual({ externalUrl: "https://other.example.com/app" });
    });

    // #10817 invariant 5: adding a gate to a public group stops non-members seeing its messages,
    // as the old editors did; saving without touching the gates leaves it on
    test("adding a gate turns off non-members seeing messages", () => {
        const original = group({ public: true, messagesVisibleToNonMembers: true });
        const unchanged = savedUnchanged(groupSettings(original, lookups));
        expect(groupChanges(original, candidateFromSettings(unchanged, original, lookups))).toEqual(
            {},
        );

        const gated = savedUnchanged(groupSettings(original, lookups));
        gated.gates = {
            ...gated.gates!,
            count: 1,
            rules: [{ id: "n", type: "diamond", asset: "", a: "", b: "" }],
        };
        const candidate = candidateFromSettings(gated, original, lookups);
        expect(candidate.gateConfig.gate).toEqual({ kind: "diamond_gate" });
        expect(candidate.messagesVisibleToNonMembers).toBe(false);
    });

    // #10817 invariant 7: a save that doesn't touch the gates never changes previews or resends
    // the gate, whatever order the composite's keys and gates came in
    test("renaming a group with several gates changes only its name", () => {
        const composites: CandidateGroupChat["gateConfig"]["gate"][] = [
            // as the agent maps it: kind, operator, gates
            {
                kind: "composite_gate",
                operator: "or",
                gates: [{ kind: "diamond_gate" }, { kind: "chit_earned_gate", minEarned: 100 }],
            },
            // a dormant unique-person gate first, which writing back moves to the end
            {
                kind: "composite_gate",
                operator: "and",
                gates: [
                    { kind: "unique_person_gate" },
                    { kind: "diamond_gate" },
                    { kind: "locked_gate" },
                ],
            },
        ];
        for (const gate of composites) {
            const original = group({
                public: true,
                messagesVisibleToNonMembers: true,
                gateConfig: { gate, expiry: undefined },
            });
            const saved = savedUnchanged(groupSettings(original, lookups));
            saved.info.name = "Ramblers";
            const changes = groupChanges(original, candidateFromSettings(saved, original, lookups));
            expect(changes).toEqual({ name: "Ramblers" });
        }

        // and a changed gate in the composite is still a change
        const original = group({
            gateConfig: {
                gate: {
                    kind: "composite_gate",
                    operator: "or",
                    gates: [{ kind: "diamond_gate" }, { kind: "chit_earned_gate", minEarned: 100 }],
                },
                expiry: undefined,
            },
        });
        const saved = savedUnchanged(groupSettings(original, lookups));
        saved.gates = {
            ...saved.gates!,
            rules: saved.gates!.rules.map((r) => (r.type === "chit" ? { ...r, a: "200" } : r)),
        };
        expect(
            Object.keys(groupChanges(original, candidateFromSettings(saved, original, lookups))),
        ).toEqual(["gateConfig"]);
    });

    // #10819 invariant 1: removing the photo sends a removal, not nothing
    test("removing a group's avatar sends a removal; a new one sends its bytes", () => {
        const original = group();
        const removed = savedUnchanged(groupSettings(original, lookups));
        removed.info.avatar = "";
        expect(groupChanges(original, candidateFromSettings(removed, original, lookups))).toEqual({
            avatar: "set_to_none",
        });

        const data = new Uint8Array([1, 2, 3]);
        const picked = savedUnchanged(groupSettings(original, lookups));
        picked.info.avatar = "";
        const candidate = candidateFromSettings(picked, original, lookups, {
            blobUrl: "data:image/png;base64,AQID",
            blobData: data,
            blobReference: undefined,
        });
        expect(groupChanges(original, candidate)).toEqual({ avatar: { value: data } });
    });

    // #10819 invariant 1: only an image that's gone is a removal. One that isn't the one it's
    // compared with, and wasn't picked here (no bytes), is left alone
    test("an avatar whose URL differs but wasn't picked isn't removed", () => {
        const original = group();
        const candidate = { ...original, avatar: { blobUrl: "https://example.com/newer.png" } };
        expect(groupChanges(original, candidate)).toEqual({});
    });

    // as the DM panel and native start them (#10819)
    test("disappearing messages start at the app's length when off", () => {
        const settings = groupSettings(group({ eventsTTL: undefined }), lookups).settings;
        expect(settings).toMatchObject({ disappearOn: false, after: DISAPPEARING_START });
    });

    // #10819 invariant 3: a group that starts as v3 starts one shows nothing changed
    test("a group whose permissions are the defaults shows none as changed", () => {
        const { permissions } = groupSettings(
            group({ permissions: newChatPermissions() }),
            lookups,
        );
        const defaults = defaultPermissionsValue("group");
        const keys = GENERAL_PERMISSIONS.filter((r) => r.only !== "community").map((r) => r.key);
        expect(changedPermissions(permissions, defaults, keys)).toEqual({
            general: 0,
            messages: 0,
            threads: 0,
        });
        // and a channel's are the same
        expect(defaultPermissionsValue("channel")).toEqual(defaults);
    });

    test("a group that isn't embedded has no URL to edit", () => {
        expect(groupSettings(group(), lookups).info.url).toBeUndefined();
    });

    // #10823 invariant 1: saving permissions stores the tip-messages and add-members roles chosen
    // on their rows
    test("the tip-messages and add-members roles chosen are the ones saved", () => {
        const original = group({
            permissions: { ...defaultChatPermissions(), tipMessages: ROLE_MODERATOR },
        });
        const saved = savedUnchanged(groupSettings(original, lookups));
        expect(saved.permissions.general.tip).toBe("moderator");
        expect(saved.permissions.general.addMembers).toBe("admin");
        saved.permissions.general.tip = "nobody";
        saved.permissions.general.addMembers = "member";

        const changes = groupChanges(original, candidateFromSettings(saved, original, lookups));

        expect(changes.permissions?.tipMessages).toBe(ROLE_NONE);
        expect(changes.permissions?.addMembers).toBe(ROLE_MEMBER);
    });

    // #10823 invariant 1: a row the dialog shows whose key the adapter doesn't read would be
    // dropped on save
    test("every group permission row in the dialog is saved", () => {
        const original = group();
        const saved = savedUnchanged(groupSettings(original, lookups));
        for (const row of GENERAL_PERMISSIONS.filter((r) => r.only !== "community")) {
            saved.permissions.general[row.key] = "nobody";
        }

        const permissions = candidateFromSettings(saved, original, lookups).permissions;

        const general = Object.entries(permissions).filter(
            ([key]) => key !== "messagePermissions" && key !== "threadPermissions",
        );
        expect(general.filter(([, role]) => role !== ROLE_NONE)).toEqual([]);
    });
});

function community(
    overrides: Partial<CommunitySummary> = {},
    rules = { ...defaultChatRules("community"), newVersion: false },
): CommunityAndRules {
    return {
        community: {
            kind: "community",
            id: { kind: "community", communityId: "c" },
            name: "Walkers",
            description: "All the walking groups",
            public: true,
            verified: false,
            frozen: false,
            avatar: { blobUrl: "blob:avatar" },
            banner: { blobUrl: "blob:banner" },
            gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
            permissions: {
                changeRoles: ROLE_OWNER,
                updateDetails: ROLE_ADMIN,
                inviteUsers: ROLE_MEMBER,
                removeMembers: ROLE_ADMIN,
                createPublicChannel: ROLE_ADMIN,
                createPrivateChannel: ROLE_MEMBER,
                manageUserGroups: ROLE_ADMIN,
            },
            primaryLanguage: "en",
            membership: { role: ROLE_OWNER },
            level: "community",
            ...overrides,
        } as CommunitySummary,
        rules,
    };
}

describe("community settings adapter", () => {
    // 4b invariant 6, for a community
    test("a community opened in the dialog and saved unchanged has no changes", () => {
        for (const original of [
            community(),
            community({ avatar: {}, banner: {}, public: false }),
            community({}, { enabled: true, text: "Be kind\n", version: 1, newVersion: false }),
        ]) {
            const saved = savedUnchanged(communitySettings(original, lookups));
            const candidate = candidateCommunityFromSettings(saved, original, lookups);
            expect(communityChanges(original, candidate)).toEqual({});
        }
    });

    // each of the dialog's rows is the community permission it says
    test("shows each community permission on its own row", () => {
        expect(communitySettings(community(), lookups).permissions.general).toEqual({
            roles: "owner",
            edit: "admin",
            invite: "member",
            remove: "admin",
            pubChannels: "admin",
            privChannels: "member",
            userGroups: "admin",
        });
    });

    test("an edit in the dialog is the only change sent", () => {
        const original = community();
        const saved = savedUnchanged(communitySettings(original, lookups));
        saved.info.about = "Walking, mostly";
        saved.permissions.general.invite = "admin";

        const changes = communityChanges(
            original,
            candidateCommunityFromSettings(saved, original, lookups),
        );

        expect(changes.description).toBe("Walking, mostly");
        expect(changes.permissions?.inviteUsers).toBe(ROLE_ADMIN);
        expect(Object.keys(changes).sort()).toEqual(["description", "permissions"]);
    });

    // #10819 invariant 2: the language picked is the only change sent
    test("saving a new language changes the primary language and nothing else", () => {
        const original = community();
        const saved = savedUnchanged(communitySettings(original, lookups));
        expect(saved.info.language).toBe("en");
        saved.info.language = "fr";

        const candidate = candidateCommunityFromSettings(saved, original, lookups);

        expect(communityChanges(original, candidate)).toEqual({ primaryLanguage: "fr" });
    });

    // #10819 invariant 1, for a community
    test("removing a community's photo sends a removal", () => {
        const original = community();
        const saved = savedUnchanged(communitySettings(original, lookups));
        saved.info.avatar = "";

        const changes = communityChanges(
            original,
            candidateCommunityFromSettings(saved, original, lookups),
        );

        expect(changes).toEqual({ avatar: "set_to_none" });
    });

    // #11113 invariant 1: a removed banner is sent as a removal, one picked instead (after Remove
    // too) as its bytes, and an untouched one not at all. A swatch's colour isn't saved.
    test("a banner is removed only by Remove cover, and replaced only by a picked one", () => {
        const original = community();
        const changes = (
            of: CommunityAndRules,
            info: Partial<GroupSettings["info"]>,
            images?: { banner: DataContent },
        ) => {
            const saved = savedUnchanged(communitySettings(of, lookups));
            Object.assign(saved.info, info);
            return communityChanges(of, candidateCommunityFromSettings(saved, of, lookups, images));
        };
        const data = new Uint8Array([4, 5, 6]);
        const banner = { blobUrl: "data:image/png;base64,BAUG", blobData: data };

        expect(changes(original, { about: "Untouched" })).toEqual({ description: "Untouched" });
        expect(changes(original, { coverUrl: null })).toEqual({ banner: "set_to_none" });
        expect(changes(original, { coverUrl: null }, { banner })).toEqual({
            banner: { value: data },
        });
        expect(changes(community({ banner: {} }), { coverKey: "teal" })).toEqual({});
    });

    // #10819 invariant 3, for a community: its defaults are its own (all admin), not a group's
    test("a community whose permissions are the defaults shows none as changed", () => {
        const { permissions } = communitySettings(
            community({ permissions: newCommunity().permissions }),
            lookups,
        );
        const defaults = defaultPermissionsValue("community");
        const keys = GENERAL_PERMISSIONS.filter((r) => r.only !== "group").map((r) => r.key);
        expect(changedPermissions(permissions, defaults, keys)).toEqual({
            general: 0,
            messages: 0,
            threads: 0,
        });
        // GroupPanel counts every key the defaults have
        expect(
            changedPermissions(permissions, defaults, Object.keys(defaults.general)).general,
        ).toBe(0);
    });
});

describe("a channel created from CreateGroupDialog", () => {
    const blank = group({
        id: { kind: "channel", communityId: "c", channelId: 0 },
        name: "",
        description: "",
        public: false,
        eventsTTL: undefined,
        avatar: undefined,
        permissions: defaultChatPermissions(),
        rules: { ...defaultChatRules("channel"), newVersion: false },
        level: "channel",
    } as Partial<CandidateGroupChat>);

    const result = (overrides: Partial<CreateGroupResult> = {}): CreateGroupResult => ({
        name: "Weekend walks",
        about: "Where we meet",
        color: "teal",
        coverKey: "plum",
        avatarFile: null,
        kind: "channel",
        embedded: false,
        language: null,
        coverFile: null,
        channels: [],
        url: "",
        previewForNonMembers: false,
        isPublic: true,
        visibleHistory: true,
        disappearAfter: "1 week",
        disappearAfterMs: 604_800_000,
        members: [],
        invites: [],
        gates: { count: 0 },
        rules: { enabled: true, text: "Be kind" },
        permissions: {
            ...groupSettings(blank, lookups).permissions,
            general: { ...groupSettings(blank, lookups).permissions.general, pin: "member" },
        },
        ...overrides,
    });

    // what's sent for a new channel: everything the dialog set, the name as typed
    test("sends the dialog's settings, with the name as typed", () => {
        const channel = candidateFromCreate(result(), blank, lookups);

        expect(channel).toMatchObject({
            id: blank.id,
            name: "Weekend walks",
            description: "Where we meet",
            public: true,
            historyVisible: true,
            eventsTTL: 604_800_000n,
            rules: { enabled: true, text: "Be kind" },
            gateConfig: blank.gateConfig,
        });
        expect(channel.permissions.pinMessages).toBe(ROLE_MEMBER);
        expect(channel.externalUrl).toBeUndefined();
    });

    // #11235: @everyone is kept to admins in a new group or channel (the old UIs' let every member).
    // #10819 review: Create starts a group or channel at the app's defaults (its `groupDefaults`),
    // the same ones Manage counts against and resets to, so an untouched new one shows 0 changed
    test("an untouched new group or channel starts at the defaults Manage compares against", () => {
        for (const level of ["group", "channel"] as const) {
            const defaults = defaultPermissionsValue(level);
            // what CreateGroupDialog starts with, given the app's defaults (lib/groupPermissions)
            const rows = GENERAL_PERMISSIONS.filter(
                (r) => r.only !== "community" && r.key !== "addMembers" && r.key !== "tip",
            );
            const start = startingPermissions(rows, defaults);
            const created = candidateFromCreate(
                result({
                    permissions: {
                        general: start.general,
                        messages: start.messages,
                        threads: null,
                    },
                }),
                { ...blank, level },
                lookups,
            );

            expect(created.permissions).toEqual({
                ...defaultChatPermissions(),
                mentionAllMembers: ROLE_ADMIN,
            });
            const shown = groupSettings(created, lookups).permissions;
            const keys = GENERAL_PERMISSIONS.filter((r) => r.only !== "community").map(
                (r) => r.key,
            );
            expect(changedPermissions(shown, defaults, keys)).toEqual({
                general: 0,
                messages: 0,
                threads: 0,
            });
            // "Reset to defaults" in Manage gives what Create started with
            const reset = startingPermissions(
                GENERAL_PERMISSIONS.filter((r) => r.only !== "community"),
                defaults,
            );
            for (const row of rows) expect(reset.general[row.key]).toBe(start.general[row.key]);
            expect(reset.messages).toEqual(start.messages);
            expect(Object.keys(start.messages).filter((k) => k !== "default")).toEqual(
                MESSAGE_TYPES,
            );
        }
    });

    test("an embedded channel keeps its URL", () => {
        const channel = candidateFromCreate(
            result({ kind: "embedded", embedded: true, url: "https://example.com" }),
            blank,
            lookups,
        );
        expect(channel.externalUrl).toBe("https://example.com");
    });

    // who can read the channel: a public embedded channel can show its messages to non-members
    test("lets non-members see its messages only when the dialog says so", () => {
        const preview = (on: boolean) =>
            candidateFromCreate(
                result({
                    kind: "embedded",
                    embedded: true,
                    url: "https://a.b",
                    previewForNonMembers: on,
                }),
                blank,
                lookups,
            ).messagesVisibleToNonMembers;
        expect(preview(true)).toBe(true);
        expect(preview(false)).toBe(false);
    });

    // #10817 invariant 5: a new public channel with a gate doesn't show its messages to non-members
    test("a gate turns off non-members seeing its messages", () => {
        const channel = candidateFromCreate(
            result({
                previewForNonMembers: true,
                gates: {
                    count: 1,
                    joiner: "All",
                    rules: [{ id: "n", type: "diamond", asset: "", a: "", b: "" }],
                    complete: true,
                    intervalOn: false,
                    every: "1 month",
                },
            }),
            blank,
            lookups,
        );
        expect(channel.gateConfig.gate).toEqual({ kind: "diamond_gate" });
        expect(channel.messagesVisibleToNonMembers).toBe(false);
    });
});

describe("a community created from CreateGroupDialog", () => {
    // what's sent for a new community: the dialog's settings and language, read as an edit is
    test("sends the dialog's settings and language", () => {
        const blank = community({
            name: "",
            description: "",
            public: false,
            avatar: {},
            banner: {},
        });
        const general: GroupSettings["permissions"]["general"] = {
            ...communitySettings(blank, lookups).permissions.general,
            invite: "member",
        };
        const created = candidateCommunityFromCreate(
            {
                name: "Walkers",
                about: "All the walks",
                color: "teal",
                coverKey: "plum",
                avatarFile: null,
                kind: "community",
                embedded: false,
                language: "fr",
                coverFile: null,
                channels: ["General", "Walks"],
                url: "",
                previewForNonMembers: false,
                isPublic: true,
                visibleHistory: true,
                disappearAfter: null,
                disappearAfterMs: null,
                members: [],
                invites: [],
                gates: { count: 0 },
                rules: { enabled: true, text: "Be kind" },
                permissions: { general, messages: { default: "member" }, threads: null },
            },
            blank,
            lookups,
        );

        expect(created.community).toMatchObject({
            name: "Walkers",
            description: "All the walks",
            public: true,
            primaryLanguage: "fr",
        });
        expect(created.community.permissions.inviteUsers).toBe(ROLE_MEMBER);
        expect(created.rules).toMatchObject({ enabled: true, text: "Be kind" });
    });
});

// who can run a new community: CreateGroupDialog starts from the app's community permissions, all
// admin as the backend's are (the dialog's own defaults let every member invite)
test("a new community's permissions start as the app's: all admin", () => {
    const general = communityPermissionsValue(newCommunity().permissions).general;
    expect(Object.values(general).every((role) => role === "admin")).toBe(true);
    expect(Object.keys(general).sort()).toEqual(
        ["edit", "invite", "privChannels", "pubChannels", "remove", "roles", "userGroups"].sort(),
    );
});
