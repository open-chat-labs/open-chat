import {
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_OWNER,
    type CommunityPermissions,
    type CommunitySummary,
} from "@client";
import { MAX_DESC_LENGTH } from "@src/logic/groupOrCommunity/community.svelte";
import { createCandidateCommunity, defaultCommunityPermissions } from "@src/stores/community";
import { describe, expect, test } from "vitest";
import {
    changedCommunityPermissions,
    communityDraftSavable,
    communityNameValid,
    communityPageTitle,
    communityPermissionRows,
    communityRoleId,
    communityRoleOf,
    communityRoleOptions,
    communitySettingsReady,
    userGroupPeople,
    heldUserGroups,
    userGroupRows,
    userGroupsView,
} from "./communitySettings.adapter";

const t = (key: string, values?: Record<string, string | number>) =>
    values === undefined ? key : `${key} ${JSON.stringify(values)}`;

function community(overrides: Partial<CommunitySummary> = {}): CommunitySummary {
    return { ...createCandidateCommunity("c1", 0), name: "Book club", ...overrides };
}

describe("community settings pages", () => {
    test("each page's title", () => {
        expect(communityPageTitle("edit", t)).toBe("native.communitySettings.edit");
        expect(communityPageTitle("invite", t)).toBe("native.community.manage.invite");
        expect(communityPageTitle("user_groups", t)).toBe("native.community.manage.userGroups");
        expect(communityPageTitle("gates", t)).toBe("native.details.manage.gates");
        expect(communityPageTitle("permissions", t)).toBe("native.details.manage.permissions");
    });

    test("a page waits for the community, and Rules for its rules too", () => {
        const rules = { enabled: true, text: "Be kind", version: 1 };
        expect(communitySettingsReady("edit", undefined, rules, true, false)).toBe("waiting");
        expect(communitySettingsReady("edit", community(), undefined, true, false)).toBe("ready");
        expect(communitySettingsReady("rules", community(), undefined, true, false)).toBe(
            "waiting",
        );
        expect(communitySettingsReady("rules", community(), rules, true, false)).toBe("ready");
    });

    // #10921 invariants 1 and 3: Rules says its details failed to load, and makes no draft
    test("Rules says so when the community's details, which hold them, failed to load", () => {
        expect(communitySettingsReady("rules", community(), undefined, true, true)).toBe("failed");
        // the other pages don't need them
        expect(communitySettingsReady("edit", community(), undefined, true, true)).toBe("ready");
    });

    // #11095 invariant 1: Rules never waits for a load that isn't happening: only the selected
    // community's details, which hold them, load
    test("Rules doesn't wait for the rules of a community that isn't selected", () => {
        const rules = { enabled: true, text: "Be kind", version: 1 };
        expect(communitySettingsReady("rules", community(), undefined, false, false)).toBe(
            "not_selected",
        );
        // the selected one's failure isn't this one's
        expect(communitySettingsReady("rules", community(), undefined, false, true)).toBe(
            "not_selected",
        );
        // those held as the screen slides out still show
        expect(communitySettingsReady("rules", community(), rules, false, false)).toBe("ready");
        // the other pages don't need them
        expect(communitySettingsReady("edit", community(), undefined, false, false)).toBe("ready");
    });
});

describe("Edit community's checks", () => {
    test("the name is 3 to 25 characters, trimmed", () => {
        expect(communityNameValid("ab")).toBe(false);
        expect(communityNameValid("  ab  ")).toBe(false);
        expect(communityNameValid("abc")).toBe(true);
        expect(communityNameValid("a".repeat(25))).toBe(true);
        expect(communityNameValid("a".repeat(26))).toBe(false);
    });

    test("saving needs the editor's checks, the name trimmed and a description that fits", () => {
        expect(communityDraftSavable(community(), true)).toBe(true);
        expect(communityDraftSavable(community(), false)).toBe(false);
        expect(communityDraftSavable(community({ name: " ab " }), true)).toBe(false);
        expect(
            communityDraftSavable(
                community({ description: "a".repeat(MAX_DESC_LENGTH + 1) }),
                true,
            ),
        ).toBe(false);
    });
});

describe("a community's permissions", () => {
    test("the roles are owners, admins and everyone", () => {
        expect(communityRoleOptions(t).map((o) => o.id)).toEqual(["owner", "admin", "member"]);
        expect(communityRoleId(ROLE_MEMBER)).toBe("member");
        expect(communityRoleOf("owner")).toBe(ROLE_OWNER);
        expect(communityRoleOf("moderator")).toBeUndefined();
        expect(communityRoleOf("none")).toBeUndefined();
    });

    test("each card's rows, marked where they're not the default", () => {
        const permissions: CommunityPermissions = {
            ...defaultCommunityPermissions(),
            inviteUsers: ROLE_MEMBER,
        };
        expect(communityPermissionRows(permissions, "members", t)).toEqual([
            {
                key: "changeRoles",
                label: "native.communitySettings.permissions.perm.changeRoles",
                value: "admin",
                changed: false,
            },
            {
                key: "updateDetails",
                label: "native.communitySettings.permissions.perm.updateDetails",
                value: "admin",
                changed: false,
            },
            {
                key: "inviteUsers",
                label: "native.communitySettings.permissions.perm.inviteUsers",
                value: "member",
                changed: true,
            },
            {
                key: "removeMembers",
                label: "native.communitySettings.permissions.perm.removeMembers",
                value: "admin",
                changed: false,
            },
        ]);
        expect(communityPermissionRows(permissions, "channels", t).map((r) => r.key)).toEqual([
            "createPublicChannel",
            "createPrivateChannel",
            "manageUserGroups",
        ]);
    });

    test("how many differ from the defaults", () => {
        expect(changedCommunityPermissions(defaultCommunityPermissions())).toBe(0);
        const permissions: CommunityPermissions = {
            ...defaultCommunityPermissions(),
            createPublicChannel: ROLE_MEMBER,
            manageUserGroups: ROLE_OWNER,
            changeRoles: ROLE_ADMIN,
        };
        expect(changedCommunityPermissions(permissions)).toBe(2);
    });
});

describe("user groups", () => {
    const summaries = new Map([
        [1, { kind: "user_group" as const, id: 1, name: "devs", memberCount: 4 }],
    ]);
    const groups = [{ id: 1, name: "devs", members: new Set(["a", "b", "c"]) }];
    const held = { kind: "held" as const, groups };

    test("the selected community's, once its details are in", () => {
        expect(heldUserGroups("c1", "c1", "c1", false, groups)).toEqual(held);
        expect(heldUserGroups("c1", "c1", undefined, false, groups)).toEqual({ kind: "loading" });
        expect(heldUserGroups("c1", "c1", "c2", false, groups)).toEqual({ kind: "loading" });
        expect(heldUserGroups("c1", "c2", "c2", false, groups)).toEqual({ kind: "not_selected" });
        expect(heldUserGroups("c1", undefined, undefined, false, groups)).toEqual({
            kind: "not_selected",
        });
    });

    // #10921 invariants 1 and 3: the pages say the details failed to load, with no group to open,
    // make or save
    test("failed when the selected community's details didn't load", () => {
        const failed = heldUserGroups("c1", "c1", undefined, true, []);
        expect(failed).toEqual({ kind: "failed" });
        expect(userGroupsView({ userGroups: summaries }, failed, true)).toEqual({ kind: "failed" });
        // another community's failure isn't this one's
        expect(heldUserGroups("c1", "c2", undefined, true, [])).toEqual({ kind: "not_selected" });
    });

    test("the selected community's, held in full, open, and may be made by those who may", () => {
        expect(userGroupsView({ userGroups: summaries }, held, true)).toEqual({
            kind: "groups",
            groups: [{ id: 1, name: "devs", count: 3 }],
            open: true,
            create: true,
        });
        expect(userGroupsView({ userGroups: summaries }, held, false)).toMatchObject({
            open: true,
            create: false,
        });
    });

    // Invariant: a group's page is never opened for a community that isn't selected: the client
    // holds the selected one's groups, so it would be another community's group
    test("a community not selected: its own groups, listed only", () => {
        expect(userGroupsView({ userGroups: summaries }, { kind: "not_selected" }, true)).toEqual({
            kind: "groups",
            groups: [{ id: 1, name: "devs", count: 4 }],
            open: false,
            create: false,
        });
    });

    // not "No user groups yet", nor New user group, before the groups are known
    test("loading while the selected community's details aren't in", () => {
        expect(userGroupsView({ userGroups: summaries }, { kind: "loading" }, true)).toEqual({
            kind: "loading",
        });
    });

    test("the page's rows: as they're mentioned, with their size, by name", () => {
        const rows = userGroupRows(
            [
                { id: 2, name: "mods", count: 2 },
                { id: 1, name: "devs", count: 1 },
            ],
            t,
        );
        expect(rows).toEqual([
            {
                id: 1,
                mention: "@devs",
                members: 'native.communitySettings.userGroups.members {"count":1}',
            },
            {
                id: 2,
                mention: "@mods",
                members: 'native.communitySettings.userGroups.members {"count":2}',
            },
        ]);
    });

    test("the people offered: the members matching, by name", () => {
        const members = [
            { userId: "b", username: "zed", displayName: "Bea" },
            { userId: "a", username: "amy" },
            { userId: "c", username: "cat" },
        ];
        expect(userGroupPeople(members, () => true).map((m) => m.userId)).toEqual(["a", "b", "c"]);
        expect(userGroupPeople(members, (m) => m.username !== "cat").map((m) => m.userId)).toEqual([
            "a",
            "b",
        ]);
    });
});
