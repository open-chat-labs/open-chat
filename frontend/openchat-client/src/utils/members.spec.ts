import {
    compareRoles,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_NONE,
    ROLE_OWNER,
    type AccessGateConfig,
    type CommunitySummary,
    type GroupChatSummary,
    type MemberRole,
} from "@shared";
import { describe, expect, test } from "vitest";
import { canBlockUsers, canChangeRoles, canRemoveMembers } from "./chat";
import { canChangeRoles as canChangeCommunityRoles } from "./community";
import {
    hasAccessGates,
    listedUserMenu,
    memberActions,
    memberHasMenu,
    memberMenu,
    memberRoleChoices,
    memberSections,
    memberTabs,
    roleChangeFailureMessage,
    type MemberActions,
    type MemberPermissions,
} from "./members";

const formatter = (id: string) => `<${id}>`;

describe("roleChangeFailureMessage", () => {
    // 4a invariant 6: a failed role change says promote or demote by compareRoles, with the role's name
    test("a failed role change says promote or demote by comparing roles, naming the translated new role", () => {
        expect(roleChangeFailureMessage(ROLE_ADMIN, ROLE_MEMBER, formatter)).toMatchObject({
            key: "promoteFailed",
            params: { role: "<admin>" },
        });
        expect(roleChangeFailureMessage(ROLE_MODERATOR, ROLE_OWNER, formatter)).toMatchObject({
            key: "demoteFailed",
            params: { role: "<moderator>" },
        });
    });
});

describe("memberActions", () => {
    // 4a invariant 2: the role choices offered are exactly those canPromote / canDemote allow, and
    // you can't make yourself owner or remove yourself
    test("offers exactly the role changes the permissions allow, and only stepping down for yourself", () => {
        const allowed = new Set([
            `${ROLE_MEMBER}>${ROLE_OWNER}`,
            `${ROLE_MEMBER}>${ROLE_MODERATOR}`,
            `${ROLE_OWNER}<${ROLE_ADMIN}`,
            `${ROLE_ADMIN}<${ROLE_MEMBER}`,
        ]);
        const can: MemberPermissions = {
            myRole: ROLE_OWNER,
            promote: (from, to) => allowed.has(`${from}>${to}`),
            demote: (from, to) => allowed.has(`${from}<${to}`),
            remove: true,
            block: true,
        };
        expect(memberRoleChoices(memberActions(ROLE_MEMBER, false, can))).toEqual([
            ROLE_OWNER,
            ROLE_MODERATOR,
        ]);
        expect(memberRoleChoices(memberActions(ROLE_OWNER, false, can))).toEqual([ROLE_ADMIN]);
        expect(memberActions(ROLE_MEMBER, false, can)).toMatchObject({
            canRemoveMember: true,
            canBlockUser: true,
        });

        // on your own row: no promotions (not even to moderator), no remove or block, but you can
        // still step down
        const me = memberActions(ROLE_MEMBER, true, can);
        expect(memberRoleChoices(me)).toEqual([]);
        expect(me).toMatchObject({ canRemoveMember: false, canBlockUser: false });
        expect(memberRoleChoices(memberActions(ROLE_OWNER, true, can))).toEqual([ROLE_ADMIN]);
        expect(memberRoleChoices(memberActions(ROLE_ADMIN, true, can))).toEqual([ROLE_MEMBER]);
    });
});

// A group's ⋯ as the client works it out (MemberManagement.actionsFor, with the client's canPromote /
// canDemote): role changes from canChangeRoles, removing and blocking from canRemoveMembers /
// canBlockUsers. By default changing roles is an admin's and removing and blocking a moderator's.
function group(
    myRole: MemberRole,
    changeRoles: MemberRole = ROLE_ADMIN,
    removeMembers: MemberRole = ROLE_MODERATOR,
): GroupChatSummary {
    return {
        kind: "group_chat",
        public: true,
        frozen: false,
        membership: { role: myRole },
        permissions: { changeRoles, removeMembers },
    } as unknown as GroupChatSummary;
}

function permissions(
    myRole: MemberRole,
    changeRoles?: MemberRole,
    removeMembers?: MemberRole,
): MemberPermissions {
    const chat = group(myRole, changeRoles, removeMembers);
    return {
        myRole,
        promote: (from, to) => compareRoles(to, from) > 0 && canChangeRoles(chat, from, to),
        demote: (from, to) => compareRoles(to, from) < 0 && canChangeRoles(chat, from, to),
        remove: canRemoveMembers(chat),
        block: canBlockUsers(chat),
    };
}

function actionsOn(role: MemberRole, can: MemberPermissions, isMe = false): MemberActions {
    return memberActions(role, isMe, can);
}

// #10708 invariant 1: the actions offered on a member are exactly those the backend allows
// (group_chat_core roles.rs can_change_roles / can_remove_members_with_role, members.rs change_role,
// and community_roles.rs for a community): you act only on members of your own rank or below, and
// never give a role above your own.
describe("member actions follow the backend's rank rule", () => {
    const offered = (on: MemberRole, can: MemberPermissions) => {
        const actions = memberActions(on, false, can);
        return {
            roles: memberRoleChoices(actions),
            remove: actions.canRemoveMember,
            block: actions.canBlockUser,
        };
    };

    test("an admin can do nothing to an owner", () => {
        expect(offered(ROLE_OWNER, permissions(ROLE_ADMIN))).toEqual({
            roles: [],
            remove: false,
            block: false,
        });
    });

    test("a moderator allowed to change roles is never offered admin or owner", () => {
        expect(offered(ROLE_MEMBER, permissions(ROLE_MODERATOR, ROLE_MODERATOR)).roles).toEqual([
            ROLE_MODERATOR,
        ]);
    });

    test("an owner can give an admin any other role, and remove them", () => {
        expect(offered(ROLE_ADMIN, permissions(ROLE_OWNER))).toEqual({
            roles: [ROLE_OWNER, ROLE_MODERATOR, ROLE_MEMBER],
            remove: true,
            block: true,
        });
    });

    test("on an equal rank you can demote and remove, but not above your own role", () => {
        expect(offered(ROLE_ADMIN, permissions(ROLE_ADMIN))).toEqual({
            roles: [ROLE_MODERATOR, ROLE_MEMBER],
            remove: true,
            block: true,
        });
    });

    test("a community admin can't change an owner's role or make anyone an owner", () => {
        const community = {
            membership: { role: ROLE_ADMIN },
            permissions: { changeRoles: ROLE_ADMIN },
        } as unknown as CommunitySummary;
        expect(canChangeCommunityRoles(community, ROLE_OWNER, ROLE_MEMBER)).toBe(false);
        expect(canChangeCommunityRoles(community, ROLE_MEMBER, ROLE_OWNER)).toBe(false);
        expect(canChangeCommunityRoles(community, ROLE_MEMBER, ROLE_ADMIN)).toBe(true);
    });
});

describe("memberSections", () => {
    const m = (userId: string, role: MemberRole, name: string) => ({ userId, role, name });

    test("puts the members in role sections, highest first, without empty ones", () => {
        const sections = memberSections(
            [
                m("a", ROLE_MEMBER, "Ann"),
                m("b", ROLE_OWNER, "Bob"),
                m("c", ROLE_MODERATOR, "Cat"),
                m("d", ROLE_MEMBER, "Dan"),
            ],
            "x",
        );
        expect(sections.map((s) => s.id)).toEqual(["owners", "moderators", "members"]);
        expect(sections[2].members.map((x) => x.userId)).toEqual(["a", "d"]);
    });

    test("lists you first in your section, then the others by name, whatever its case", () => {
        const [section] = memberSections(
            [
                m("z", ROLE_MEMBER, "zoe"),
                m("me", ROLE_MEMBER, "Yan"),
                m("b", ROLE_MEMBER, "Ben"),
                m("a", ROLE_MEMBER, "adam"),
            ],
            "me",
        );
        expect(section.members.map((x) => x.userId)).toEqual(["me", "a", "b", "z"]);
    });

    test("counts a member without a role as a member", () => {
        const sections = memberSections([m("a", ROLE_NONE, "Ann")], "x");
        expect(sections.map((s) => s.id)).toEqual(["members"]);
    });
});

describe("memberMenu", () => {
    // #10708 invariant 2: v3 mobile's ⋯ shows where the shared rule allows something: at or below
    // your rank, and not for a plain member
    test("has no ⋯ on anyone above your role, or for a plain member", () => {
        const can = permissions(ROLE_ADMIN);
        expect(
            memberMenu(ROLE_ADMIN, { role: ROLE_OWNER, isMe: false }, actionsOn(ROLE_OWNER, can)),
        ).toEqual({ kind: "none" });
        const member = permissions(ROLE_MEMBER);
        expect(
            memberMenu(
                ROLE_MEMBER,
                { role: ROLE_MEMBER, isMe: false },
                actionsOn(ROLE_MEMBER, member),
            ),
        ).toEqual({ kind: "none" });
    });

    // #10842 invariant 2: your own row offers only the roles below your current one (stepping
    // down, as the backend and the old UIs allow), never a promotion, removing or blocking; the
    // last owner can't step down (the backend won't change the last owner's role)
    test("your own row offers only the roles below yours", () => {
        const own = (role: MemberRole, lastOwner = false) =>
            memberMenu(
                role,
                { role, isMe: true, lastOwner },
                actionsOn(role, permissions(role), true),
            );
        expect(own(ROLE_OWNER)).toEqual({
            kind: "actions",
            roles: [ROLE_ADMIN, ROLE_MODERATOR, ROLE_MEMBER],
            remove: false,
            block: false,
        });
        expect(own(ROLE_ADMIN)).toEqual({
            kind: "actions",
            roles: [ROLE_MODERATOR, ROLE_MEMBER],
            remove: false,
            block: false,
        });
        // a moderator can't change roles by default, so there's nothing to offer
        expect(own(ROLE_MODERATOR)).toEqual({ kind: "not_allowed" });
        expect(
            memberMenu(
                ROLE_MODERATOR,
                { role: ROLE_MODERATOR, isMe: true },
                actionsOn(ROLE_MODERATOR, permissions(ROLE_MODERATOR, ROLE_MODERATOR), true),
            ),
        ).toEqual({ kind: "actions", roles: [ROLE_MEMBER], remove: false, block: false });
        expect(own(ROLE_MEMBER)).toEqual({ kind: "none" });
        expect(own(ROLE_OWNER, true)).toEqual({ kind: "none" });
    });

    test("offers on an equal rank what the backend allows", () => {
        const can = permissions(ROLE_ADMIN);
        expect(
            memberMenu(ROLE_ADMIN, { role: ROLE_ADMIN, isMe: false }, actionsOn(ROLE_ADMIN, can)),
        ).toEqual({
            kind: "actions",
            roles: [ROLE_MODERATOR, ROLE_MEMBER],
            remove: true,
            block: true,
        });
    });

    test("offers an owner every role, owner included, and removing", () => {
        const can = permissions(ROLE_OWNER);
        expect(
            memberMenu(ROLE_OWNER, { role: ROLE_MEMBER, isMe: false }, actionsOn(ROLE_MEMBER, can)),
        ).toEqual({
            kind: "actions",
            roles: [ROLE_OWNER, ROLE_ADMIN, ROLE_MODERATOR],
            remove: true,
            block: true,
        });
        expect(
            memberMenu(ROLE_OWNER, { role: ROLE_ADMIN, isMe: false }, actionsOn(ROLE_ADMIN, can)),
        ).toEqual({
            kind: "actions",
            roles: [ROLE_OWNER, ROLE_MODERATOR, ROLE_MEMBER],
            remove: true,
            block: true,
        });
    });

    test("offers an admin roles up to admin, never owner", () => {
        const can = permissions(ROLE_ADMIN);
        expect(
            memberMenu(
                ROLE_ADMIN,
                { role: ROLE_MODERATOR, isMe: false },
                actionsOn(ROLE_MODERATOR, can),
            ),
        ).toEqual({
            kind: "actions",
            roles: [ROLE_ADMIN, ROLE_MEMBER],
            remove: true,
            block: true,
        });
    });

    test("never offers a role above your own", () => {
        const can = permissions(ROLE_MODERATOR, ROLE_MODERATOR);
        expect(
            memberMenu(
                ROLE_MODERATOR,
                { role: ROLE_MEMBER, isMe: false },
                actionsOn(ROLE_MEMBER, can),
            ),
        ).toEqual({
            kind: "actions",
            roles: [ROLE_MODERATOR],
            remove: true,
            block: true,
        });
    });

    test("offers only removing where your role can't change roles", () => {
        const can = permissions(ROLE_MODERATOR);
        expect(
            memberMenu(
                ROLE_MODERATOR,
                { role: ROLE_MEMBER, isMe: false },
                actionsOn(ROLE_MEMBER, can),
            ),
        ).toEqual({
            kind: "actions",
            roles: [],
            remove: true,
            block: true,
        });
    });

    test("says why when your role can do neither", () => {
        const can = permissions(ROLE_MODERATOR, ROLE_ADMIN, ROLE_ADMIN);
        expect(
            memberMenu(
                ROLE_MODERATOR,
                { role: ROLE_MEMBER, isMe: false },
                actionsOn(ROLE_MEMBER, can),
            ),
        ).toEqual({
            kind: "not_allowed",
        });
    });
});

// Blocking in a group is a public group's: the backend refuses it in a private one (ChatNotPublic),
// so the client's canBlockUsers, which the ⋯'s `block` comes from (MemberManagement.actionsFor, as
// the web's panel), allows it only in a public group, to roles meeting "Remove / block members"
describe("Block in a group's ⋯", () => {
    const group = (role: MemberRole, isPublic: boolean, frozen = false) =>
        ({
            kind: "group_chat",
            public: isPublic,
            frozen,
            membership: { role },
            permissions: { removeMembers: ROLE_MODERATOR, changeRoles: ROLE_ADMIN },
        }) as unknown as GroupChatSummary;
    const blockers: MemberRole[] = [ROLE_OWNER, ROLE_ADMIN, ROLE_MODERATOR];
    const menuFor = (myRole: MemberRole, chat: GroupChatSummary) =>
        memberMenu(
            myRole,
            { role: ROLE_MEMBER, isMe: false },
            memberActions(ROLE_MEMBER, false, {
                myRole,
                promote: () => false,
                demote: () => false,
                remove: canRemoveMembers(chat),
                block: canBlockUsers(chat),
            }),
        );

    test("an owner, admin or moderator of a public group can block a member", () => {
        for (const role of blockers) {
            expect(menuFor(role, group(role, true))).toMatchObject({
                kind: "actions",
                remove: true,
                block: true,
            });
        }
    });

    test("no one blocks in a private group, its owner included: they can still remove", () => {
        for (const role of blockers) {
            expect(menuFor(role, group(role, false))).toMatchObject({
                kind: "actions",
                remove: true,
                block: false,
            });
        }
    });

    test("no one blocks in a frozen group, nor a role below Remove / block members", () => {
        expect(canBlockUsers(group(ROLE_OWNER, true, true))).toBe(false);
        const strict = {
            ...group(ROLE_MODERATOR, true),
            permissions: { removeMembers: ROLE_ADMIN },
        } as unknown as GroupChatSummary;
        expect(canBlockUsers(strict)).toBe(false);
    });
});

describe("memberHasMenu", () => {
    // the rows show a ⋯ from this alone, without working out the permissions: it has to agree
    // with the menu that's opened
    test("is the menu's own whether there's a ⋯ at all", () => {
        const roles: MemberRole[] = [
            ROLE_NONE,
            ROLE_MEMBER,
            ROLE_MODERATOR,
            ROLE_ADMIN,
            ROLE_OWNER,
        ];
        for (const mine of roles) {
            const can = permissions(mine);
            for (const theirs of roles) {
                for (const [isMe, lastOwner] of [
                    [false, false],
                    [true, false],
                    [true, true],
                ]) {
                    const member = { role: theirs, isMe, lastOwner };
                    expect(memberHasMenu(mine, member)).toBe(
                        memberMenu(mine, member, actionsOn(theirs, can, isMe)).kind !== "none",
                    );
                }
            }
        }
    });
});

describe("the Members screen's tabs", () => {
    const noGate: AccessGateConfig = { gate: { kind: "no_gate" }, expiry: undefined };
    const chitGate: AccessGateConfig = {
        gate: { kind: "chit_earned_gate", minEarned: 1000 },
        expiry: undefined,
    };
    const uniquePerson: AccessGateConfig = {
        gate: { kind: "unique_person_gate" },
        expiry: undefined,
    };

    test("a group or community has gates of its own, or a channel its community's", () => {
        expect(hasAccessGates(noGate)).toBe(false);
        expect(hasAccessGates(chitGate)).toBe(true);
        expect(hasAccessGates(noGate, noGate)).toBe(false);
        expect(hasAccessGates(noGate, chitGate)).toBe(true);
        expect(hasAccessGates(chitGate, noGate)).toBe(true);
    });

    test("a lone unique-person gate is no gate: it's suspended, so no one lapses from it", () => {
        expect(hasAccessGates(uniquePerson)).toBe(false);
        expect(hasAccessGates(noGate, uniquePerson)).toBe(false);
        expect(
            hasAccessGates({
                gate: {
                    kind: "composite_gate",
                    operator: "and",
                    gates: [
                        { kind: "unique_person_gate" },
                        { kind: "chit_earned_gate", minEarned: 5 },
                    ],
                },
                expiry: undefined,
            }),
        ).toBe(true);
    });

    test("regular members see no tabs, whatever the gates", () => {
        for (const role of [ROLE_NONE, ROLE_MEMBER] as MemberRole[]) {
            expect(memberTabs(role, true)).toEqual([]);
            expect(memberTabs(role, false)).toEqual([]);
        }
    });

    test("owners, admins and moderators see Lapsed only where there are gates", () => {
        for (const role of [ROLE_MODERATOR, ROLE_ADMIN, ROLE_OWNER] as MemberRole[]) {
            expect(memberTabs(role, true)).toEqual(["members", "lapsed", "blocked"]);
            expect(memberTabs(role, false)).toEqual(["members", "blocked"]);
        }
    });

    test("a lapsed member's ⋯ removes and a blocked user's unblocks, only with Remove / block members", () => {
        const can = { canRemove: true, canUnblock: true };
        const cannot = { canRemove: false, canUnblock: false };
        expect(listedUserMenu("lapsed", can)).toEqual({ kind: "action", action: "remove" });
        expect(listedUserMenu("blocked", can)).toEqual({ kind: "action", action: "unblock" });
        expect(listedUserMenu("lapsed", cannot)).toEqual({ kind: "not_allowed" });
        expect(listedUserMenu("blocked", cannot)).toEqual({ kind: "not_allowed" });
        // unblocking is for a public chat's (canUnblockUsers), which removing isn't
        expect(listedUserMenu("blocked", { canRemove: true, canUnblock: false })).toEqual({
            kind: "not_allowed",
        });
        expect(listedUserMenu("lapsed", { canRemove: true, canUnblock: false })).toEqual({
            kind: "action",
            action: "remove",
        });
    });
});
